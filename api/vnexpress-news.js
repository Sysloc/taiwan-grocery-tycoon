// api/vnexpress-news.js — Zero-dependency Vercel Serverless Proxy for VnExpress Vietnam RSS -> zh-TW

const CACHE_TTL_MS = 15 * 60 * 1000;
const BURST_GUARD_MS = 10_000;
let cachedPayload = null;
let cachedAtMs = 0;

function stripCdataAndHtml(raw) {
  return String(raw || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(re);
  return match ? stripCdataAndHtml(match[1]) : '';
}

function parseVnExpressRssXml(xml, limit = 5) {
  const items = [];
  const blocks = String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    if (items.length >= limit) break;
    const title_vi = extractTag(block, 'title');
    if (!title_vi) continue;
    const summary_vi = extractTag(block, 'description') || title_vi;
    const link = extractTag(block, 'link');
    const pubDate = extractTag(block, 'pubDate') || new Date().toUTCString();
    items.push({ title_vi, summary_vi, link, pubDate });
  }
  return items;
}

function classifyVnExpressCategory(titleVi = '', summaryVi = '', titleZh = '') {
  const text = `${titleVi} ${summaryVi} ${titleZh}`;
  if (/cà phê|trà|sữa|đồ uống|nước giải khát|bia|nước ngọt|咖啡|茶|飲料|奶茶|飲品|消暑/i.test(text)) return 'drinks';
  if (/trái cây|hoa quả|nông sản|xoài|sầu riêng|dưa|cam|táo|chuối|vải|nhãn|水果|農產|芒果|西瓜|鳳梨/i.test(text)) return 'fruits';
  if (/rau|củ|nấm|thực phẩm sạch|chợ rau|蔬菜|高麗菜|蘿蔔/i.test(text)) return 'vegetables';
  if (/học sinh|sinh viên|trường học|sách|thi cử|khai giảng|giáo dục|đại học|văn phòng phẩm|學校|學生|考試|書|文具|教育/i.test(text)) return 'stationery';
  if (/thú cưng|chó|mèo|vật nuôi|寵物/i.test(text)) return 'pets';
  if (/công nghệ|điện thoại|ai\b|số hoá|thanh toán|ví điện tử|chip|bán dẫn|科技|手機|數位|支付|3C/i.test(text)) return 'tech_3c';
  if (/bánh|kẹo|ẩm thực|ăn vặt|nhà hàng|quán ăn|đặc sản|chợ đêm|美食|點心|零食|夜市|餅|小吃/i.test(text)) return 'snacks';
  if (/du lịch|khách sạn|mưa|bão|thời tiết|y tế|sức khoẻ|đời sống|giao thông|an ninh|cảnh sát|旅遊|天氣|降雨|颱風|安全|生活|日用品/i.test(text)) return 'daily';
  return 'snacks';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function translateViToZhTw(text) {
  const clean = String(text || '').trim();
  if (!clean) return '';
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=vi&tl=zh-TW&dt=t&q=${encodeURIComponent(clean)}`;
  const resp = await fetchWithTimeout(
    url,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
      },
    },
    3000
  );
  if (!resp.ok) throw new Error(`Translate HTTP ${resp.status}`);
  const data = await resp.json();
  if (!Array.isArray(data?.[0])) return '';
  return data[0]
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('')
    .trim();
}

function stableNewsId(link, titleVi, idx) {
  const seed = `${link || ''}|${titleVi || ''}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `vne-${(hash >>> 0).toString(36)}-${idx}`;
}

export default async function handler(req, res) {
  const rawUrl = req.url || '';
  const queryStr = rawUrl.includes('?') ? rawUrl.slice(rawUrl.indexOf('?') + 1) : '';
  const params = new URLSearchParams(queryStr);
  const forceRefresh = params.get('refresh') === '1' || params.get('refresh') === 'true';
  const now = Date.now();

  const sendJson = (payload) => {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  };

  if (cachedPayload && cachedPayload.ok) {
    const ageMs = now - cachedAtMs;
    if ((forceRefresh && ageMs < BURST_GUARD_MS) || (!forceRefresh && ageMs < CACHE_TTL_MS)) {
      sendJson({ ...cachedPayload, cached: true });
      return;
    }
  }

  const feeds = [
    { name: 'VnExpress Tin mới nhất', url: 'https://vnexpress.net/rss/tin-moi-nhat.rss' },
    { name: 'VnExpress Kinh doanh', url: 'https://vnexpress.net/rss/kinh-doanh.rss' },
    { name: 'VnExpress Đời sống', url: 'https://vnexpress.net/rss/doi-song.rss' },
  ];

  const collected = [];
  const errors = [];
  for (const feed of feeds) {
    if (collected.length >= 5) break;
    try {
      const resp = await fetchWithTimeout(
        feed.url,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
            Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
            'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
          },
        },
        4000
      );
      if (!resp.ok) {
        errors.push(`${feed.name}: HTTP ${resp.status}`);
        continue;
      }
      const xml = await resp.text();
      for (const item of parseVnExpressRssXml(xml, 5 - collected.length)) {
        if (!collected.some((c) => c.title_vi === item.title_vi)) {
          collected.push(item);
        }
      }
    } catch (err) {
      errors.push(`${feed.name}: ${err.message}`);
    }
  }

  const articles = await Promise.all(
    collected.slice(0, 5).map(async (item, idx) => {
      let title_zh = '';
      let summary_zh = '';
      try {
        const [tZh, sZh] = await Promise.all([
          translateViToZhTw(item.title_vi),
          item.summary_vi && item.summary_vi !== item.title_vi
            ? translateViToZhTw(item.summary_vi.slice(0, 220))
            : Promise.resolve(''),
        ]);
        title_zh = tZh;
        summary_zh = sZh;
      } catch (err) {
        errors.push(`Translate #${idx + 1}: ${err.message}`);
      }
      return {
        id: stableNewsId(item.link, item.title_vi, idx),
        title_zh,
        summary_zh,
        title_vi: item.title_vi,
        summary_vi: item.summary_vi,
        link: item.link,
        pubDate: item.pubDate,
        demandCategoryId: classifyVnExpressCategory(item.title_vi, item.summary_vi, title_zh),
      };
    })
  );

  const updatedAt = new Date().toISOString();
  const payload = {
    ok: articles.length > 0,
    feedSource: 'VnExpress Việt Nam',
    updatedAt,
    fetchedAt: updatedAt,
    articles,
    errors,
  };

  if (payload.ok) {
    cachedPayload = payload;
    cachedAtMs = Date.now();
  }

  sendJson(payload);
}
