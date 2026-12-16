import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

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

function parseVnExpressRssXmlServer(xml, limit = 5) {
  const items = [];
  const itemMatches = String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of itemMatches) {
    if (items.length >= limit) break;
    const title_vi = extractTag(block, 'title');
    if (!title_vi) continue;
    const summary_vi = extractTag(block, 'description');
    const link = extractTag(block, 'link');
    const pubDate = extractTag(block, 'pubDate') || new Date().toUTCString();
    items.push({
      title_vi,
      summary_vi: summary_vi || title_vi,
      link,
      pubDate,
    });
  }
  return items;
}

function classifyVnExpressCategoryServer(titleVi = '', summaryVi = '', titleZh = '') {
  const text = `${titleVi} ${summaryVi} ${titleZh}`;
  if (/cà phê|trà|sữa|đồ uống|nước giải khát|bia|nước ngọt|咖啡|茶|飲料|奶茶|飲品|消暑/i.test(text)) {
    return 'drinks';
  }
  if (/trái cây|hoa quả|nông sản|xoài|sầu riêng|dưa|cam|táo|chuối|vải|nhãn|水果|農產|芒果|西瓜|鳳梨/i.test(text)) {
    return 'fruits';
  }
  if (/rau|củ|nấm|thực phẩm sạch|chợ rau|蔬菜|高麗菜|蘿蔔/i.test(text)) {
    return 'vegetables';
  }
  if (/học sinh|sinh viên|trường học|sách|thi cử|khai giảng|giáo dục|đại học|văn phòng phẩm|學校|學生|考試|書|文具|教育/i.test(text)) {
    return 'stationery';
  }
  if (/thú cưng|chó|mèo|vật nuôi|寵物/i.test(text)) {
    return 'pets';
  }
  if (/công nghệ|điện thoại|ai\b|số hoá|thanh toán|ví điện tử|chip|bán dẫn|科技|手機|數位|支付|3C/i.test(text)) {
    return 'tech_3c';
  }
  if (/bánh|kẹo|ẩm thực|ăn vặt|nhà hàng|quán ăn|đặc sản|chợ đêm|美食|點心|零食|夜市|餅|小吃/i.test(text)) {
    return 'snacks';
  }
  if (/du lịch|khách sạn|mưa|bão|thời tiết|y tế|sức khoẻ|đời sống|giao thông|an ninh|cảnh sát|旅遊|天氣|降雨|颱風|安全|生活|日用品/i.test(text)) {
    return 'daily';
  }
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

async function translateViToZhTwServer(text) {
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
  if (!resp.ok) {
    throw new Error(`Translate HTTP ${resp.status}`);
  }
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

function taiwanNewsProxyPlugin() {
  const CACHE_TTL_MS = 15 * 60 * 1000;
  const BURST_GUARD_MS = 10_000;
  let cachedPayload = null;
  let cachedAtMs = 0;

  const handler = async (req, res, next) => {
    const rawUrl = req.url || '';
    const reqPath = rawUrl.split('?')[0];
    if (reqPath !== '/api/vnexpress-news' && reqPath !== '/api/taiwan-news') {
      next();
      return;
    }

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
      // Anti-double-click burst guard (10s) even on ?refresh=1, or normal 15-min TTL when not forced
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
        for (const item of parseVnExpressRssXmlServer(xml, 5 - collected.length)) {
          if (!collected.some((c) => c.title_vi === item.title_vi)) {
            collected.push(item);
          }
        }
      } catch (err) {
        errors.push(`${feed.name}: ${err.message}`);
      }
    }

    const translatedArticles = await Promise.all(
      collected.slice(0, 5).map(async (item, idx) => {
        let title_zh = '';
        let summary_zh = '';
        try {
          const [tZh, sZh] = await Promise.all([
            translateViToZhTwServer(item.title_vi),
            item.summary_vi && item.summary_vi !== item.title_vi
              ? translateViToZhTwServer(item.summary_vi.slice(0, 220))
              : Promise.resolve(''),
          ]);
          title_zh = tZh;
          summary_zh = sZh;
        } catch (err) {
          errors.push(`Translate #${idx + 1}: ${err.message}`);
        }
        const demandCategoryId = classifyVnExpressCategoryServer(item.title_vi, item.summary_vi, title_zh);
        return {
          id: stableNewsId(item.link, item.title_vi, idx),
          title_zh,
          summary_zh,
          title_vi: item.title_vi,
          summary_vi: item.summary_vi,
          link: item.link,
          pubDate: item.pubDate,
          demandCategoryId,
        };
      })
    );

    const updatedAt = new Date().toISOString();
    const payload = {
      ok: translatedArticles.length > 0,
      feedSource: 'VnExpress Việt Nam',
      updatedAt,
      fetchedAt: updatedAt,
      articles: translatedArticles,
      errors,
    };

    if (payload.ok) {
      cachedPayload = payload;
      cachedAtMs = Date.now();
    }

    sendJson(payload);
  };
  return {
    name: 'vnexpress-news-rss-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
  };
}

function localDiskDbPlugin() {
  const dbDir = path.resolve(process.cwd(), 'local_db');
  const dbFile = path.join(dbDir, 'jinlu_database.json');
  const tmpFile = path.join(dbDir, 'jinlu_database.tmp.json');

  const ensureDir = () => {
    if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
  };
  ensureDir();

  const handler = async (req, res, next) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/api/local-db') {
      next();
      return;
    }
    const sendJson = (status, data) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(data));
    };
    try {
      ensureDir();
      const method = (req.method || 'GET').toUpperCase();
      if (method === 'GET') {
        if (!fs.existsSync(dbFile)) {
          sendJson(200, { exists: false });
          return;
        }
        const parsed = JSON.parse(fs.readFileSync(dbFile, 'utf-8'));
        sendJson(200, { exists: true, database: parsed });
        return;
      }
      if (method === 'POST') {
        const bodyText = await new Promise((resolve, reject) => {
          const chunks = [];
          req.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
          req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
          req.on('error', reject);
        });
        const payload = JSON.parse(bodyText);
        if (!payload || typeof payload !== 'object') {
          sendJson(400, { ok: false, error: 'Invalid database payload' });
          return;
        }
        fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf-8');
        fs.renameSync(tmpFile, dbFile);
        sendJson(200, { ok: true, savedAt: payload.meta?.lastSavedAt || new Date().toISOString() });
        return;
      }
      if (method === 'DELETE') {
        fs.rmSync(tmpFile, { force: true });
        fs.rmSync(dbFile, { force: true });
        sendJson(200, { ok: true, deleted: true });
        return;
      }
      sendJson(405, { ok: false, error: 'Method not allowed' });
    } catch (err) {
      sendJson(500, { ok: false, error: err.message });
    }
  };
  return {
    name: 'jinlu-local-disk-db',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
  };
}

function copySeasonalThemesPlugin() {
  return {
    name: 'copy-seasonal-themes-css',
    closeBundle() {
      const srcDir = path.resolve(process.cwd(), 'css/themes');
      const destDir = path.resolve(process.cwd(), 'dist/css/themes');
      if (!fs.existsSync(srcDir)) return;
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of fs.readdirSync(srcDir)) {
        if (file.endsWith('.css')) {
          fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
        }
      }
    },
  };
}

function internetTimeProxyPlugin() {
  const handler = async (req, res, next) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/api/time') {
      next();
      return;
    }
    const endpoints = [
      {
        name: 'timeapi.io',
        url: 'https://timeapi.io/api/time/current/zone?timeZone=Asia/Ho_Chi_Minh',
        extractEpoch: (data) => {
          if (data?.dateTime) {
            const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(data.dateTime);
            const ms = Date.parse(hasTz ? data.dateTime : `${data.dateTime}+07:00`);
            if (Number.isFinite(ms)) return ms;
          }
          return null;
        },
      },
      {
        name: 'worldtimeapi.org',
        url: 'https://worldtimeapi.org/api/ip',
        extractEpoch: (data) =>
          Number.isFinite(Number(data?.unixtime)) ? Number(data.unixtime) * 1000 : null,
      },
    ];

    let epochMs = null;
    let source = 'server-clock';
    for (const ep of endpoints) {
      try {
        const resp = await fetch(ep.url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(1800),
        });
        if (!resp.ok) continue;
        const json = await resp.json();
        const parsed = ep.extractEpoch(json);
        if (Number.isFinite(parsed)) {
          epochMs = parsed;
          source = ep.name;
          break;
        }
      } catch {
        // Silently try next endpoint or fall back to server clock
      }
    }

    if (!Number.isFinite(epochMs)) {
      epochMs = Date.now();
      source = 'server-clock';
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        ok: true,
        epochMs,
        iso: new Date(epochMs).toISOString(),
        source,
      })
    );
  };
  return {
    name: 'internet-time-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
  };
}

function futuAgentProxyPlugin() {
  const MAX_PAYLOAD_BYTES = 16 * 1024;
  const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
  const SYSTEM_PROMPT = `You are 福兔 (Phúc Thỏ), a warm, accurate Taiwanese Mandarin (TOCFL) tutor and Taiwanese grocery shop (台灣雜貨店) business advisor for Vietnamese learners. Use 100% Traditional Chinese (繁體中文), NT$ currency, accurate Taiwan meanings (never fabricate radicals or definitions; never confuse 菠蘿 with papaya). Return study_cards: [] on casual greetings ("福兔", "你好"), and include accurate 注音符號 on every study_cards item when teaching a word. Reply in friendly Vietnamese and return ONLY valid JSON with keys: mood, reply_vi, study_cards, tool_proposal, quick_replies.`;

  const sanitizeErr = (err, key) => {
    let msg = String(err?.message || err || 'Tier 1 error');
    if (key) msg = msg.split(key).join('[REDACTED]');
    return msg
      .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
      .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220);
  };

  const extractJson = (rawText) => {
    let text = String(rawText || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fence ? fence[1].trim() : text;
    try {
      return JSON.parse(candidate);
    } catch {
      const start = candidate.indexOf('{');
      const end = candidate.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try {
          return JSON.parse(candidate.slice(start, end + 1));
        } catch {
          return null;
        }
      }
      return null;
    }
  };

  const handler = async (req, res, next) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/api/futu-agent') {
      next();
      return;
    }

    const sendJson = (status, payload) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(payload));
    };

    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'POST') {
      sendJson(405, { ok: false, error: 'Method not allowed' });
      return;
    }

    try {
      const contentLen = Number(req.headers['content-length'] || 0);
      if (Number.isFinite(contentLen) && contentLen > MAX_PAYLOAD_BYTES) {
        sendJson(413, { ok: false, error: 'Payload exceeds 16 KB limit' });
        return;
      }

      const bodyBuffer = await new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        let exceeded = false;
        req.on('data', (c) => {
          const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
          total += buf.length;
          if (total > MAX_PAYLOAD_BYTES) {
            exceeded = true;
            return;
          }
          chunks.push(buf);
        });
        req.on('end', () => {
          if (exceeded) reject(Object.assign(new Error('Payload too large'), { code: 413 }));
          else resolve(Buffer.concat(chunks));
        });
        req.on('error', reject);
      });

      if (bodyBuffer.length > MAX_PAYLOAD_BYTES) {
        sendJson(413, { ok: false, error: 'Payload exceeds 16 KB limit' });
        return;
      }

      let parsedBody;
      try {
        parsedBody = bodyBuffer.length > 0 ? JSON.parse(bodyBuffer.toString('utf-8')) : {};
      } catch {
        sendJson(400, { ok: false, error: 'Invalid JSON body' });
        return;
      }

      const headerKey = String(req.headers['x-user-gemini-key'] || '').trim();
      const envKey = String(process.env.GEMINI_API_KEY || '').trim();
      const geminiKey = headerKey || envKey;
      const model = String(process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;

      let tier1Error = '';
      let tier1Ms = null;
      if (geminiKey) {
        const fallbackModel = String(process.env.GEMINI_FALLBACK_MODEL || '').trim();
        const attemptGemini = async (targetModel) => {
          const start = Date.now();
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`;
          const resp = await fetchWithTimeout(
            endpoint,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': geminiKey,
              },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: JSON.stringify({
                          prompt: String(parsedBody?.prompt || '').trim().slice(0, 600),
                          intent: String(parsedBody?.intent || 'general').trim().slice(0, 64),
                          contextSnapshot: parsedBody?.contextSnapshot || {},
                        }),
                      },
                    ],
                  },
                ],
                generationConfig: {
                  responseMimeType: 'application/json',
                  maxOutputTokens: 1024,
                },
              }),
            },
            15000
          );
          const elapsed = Date.now() - start;
          if (resp.ok) {
            const rawJson = await resp.json();
            const parts = Array.isArray(rawJson?.candidates?.[0]?.content?.parts)
              ? rawJson.candidates[0].content.parts
              : [];
            const nonThought = parts.filter((p) => !p?.thought && typeof p?.text === 'string').map((p) => p.text);
            const text = (nonThought.length > 0 ? nonThought : parts.map((p) => p?.text || '')).join('');
            const data = extractJson(text);
            if (data && typeof data === 'object') {
              return { ok: true, model: targetModel, data };
            }
            return { ok: false, status: 200, elapsed, message: `Invalid JSON from Gemini (${targetModel}, ${elapsed}ms)` };
          }
          const errTxt = await resp.text().catch(() => resp.statusText);
          const parsedErr = extractJson(errTxt);
          const msg = parsedErr?.error?.message || errTxt.slice(0, 140) || resp.statusText;
          return {
            ok: false,
            status: resp.status,
            elapsed,
            message: sanitizeErr(`HTTP ${resp.status} (${targetModel}, ${elapsed}ms): ${msg}`, geminiKey),
          };
        };

        const t1Start = Date.now();
        try {
          let result = await attemptGemini(model);
          if (!result.ok && (result.status === 503 || result.status === 429 || (fallbackModel && fallbackModel !== model))) {
            if (result.status === 503 || result.status === 429) {
              await new Promise((r) => setTimeout(r, 600));
            }
            const retryModel = fallbackModel && fallbackModel !== model ? fallbackModel : model;
            result = await attemptGemini(retryModel);
          }
          if (result.ok) {
            sendJson(200, { ok: true, mode: 'gemini', model: result.model, byok: Boolean(headerKey), data: result.data });
            return;
          }
          tier1Ms = result.elapsed ?? Date.now() - t1Start;
          tier1Error = result.message;
        } catch (err) {
          tier1Ms = Date.now() - t1Start;
          const isAbort = err?.name === 'AbortError' || /aborted/i.test(String(err?.message || ''));
          tier1Error = sanitizeErr(
            isAbort ? `Timeout after ${tier1Ms}ms (limit 15000ms, ${model})` : err,
            geminiKey
          );
        }
      }

      const fallback = { ok: true, mode: 'offline_fallback' };
      if (tier1Error) fallback.tier1Error = tier1Error;
      if (tier1Ms !== null) fallback.tier1Ms = tier1Ms;
      sendJson(200, fallback);
    } catch (err) {
      if (err?.code === 413) {
        sendJson(413, { ok: false, error: 'Payload exceeds 16 KB limit' });
        return;
      }
      sendJson(200, { ok: true, mode: 'offline_fallback' });
    }
  };

  return {
    name: 'futu-agent-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
  };
}

function cloudSyncDevProxyPlugin() {
  const SYNC_CODE_RE = /^FT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
  const MAX_BYTES = 64 * 1024;
  const FORBIDDEN_KEY_RE = /byok|gemini[_-]?api[_-]?key|futu_user_gemini|api[_-]?key|x-user-gemini-key|sync[_-]?code/i;
  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const memKv = new Map();

  const stripSecrets = (val, depth = 0) => {
    if (depth > 12 || val === null || val === undefined) return val;
    if (Array.isArray(val)) return val.map((x) => stripSecrets(x, depth + 1));
    if (typeof val === 'object') {
      const out = {};
      for (const k of Object.keys(val)) {
        if (DANGEROUS_KEYS.has(k) || FORBIDDEN_KEY_RE.test(k)) continue;
        out[k] = stripSecrets(val[k], depth + 1);
      }
      return out;
    }
    return val;
  };

  const hashCode = (code) => `save:${crypto.createHash('sha256').update(code).digest('hex')}`;

  const handler = async (req, res, next) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath !== '/api/cloud-sync') {
      next();
      return;
    }

    const sendJson = (status, payload) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(payload));
    };

    const method = (req.method || 'GET').toUpperCase();
    const rawCode = String(req.headers['x-sync-code'] || '').trim().toUpperCase();
    if (!SYNC_CODE_RE.test(rawCode)) {
      sendJson(400, { ok: false, error: 'Invalid sync code format (expected FT-XXXX-XXXX-XXXX)' });
      return;
    }
    const kvKey = hashCode(rawCode);

    if (method === 'GET') {
      const rec = memKv.get(kvKey);
      if (!rec) {
        sendJson(200, { ok: true, exists: false });
        return;
      }
      sendJson(200, { ok: true, exists: true, updatedAt: rec.updatedAt, summary: rec.summary, payload: rec.payload });
      return;
    }

    if (method === 'PUT') {
      try {
        const contentLen = Number(req.headers['content-length'] || 0);
        if (Number.isFinite(contentLen) && contentLen > MAX_BYTES) {
          sendJson(413, { ok: false, error: 'Payload exceeds 64 KB limit' });
          return;
        }
        const buf = await new Promise((resolve, reject) => {
          const chunks = [];
          let total = 0;
          let exceeded = false;
          req.on('data', (c) => {
            const b = Buffer.isBuffer(c) ? c : Buffer.from(c);
            total += b.length;
            if (total > MAX_BYTES) {
              exceeded = true;
              return;
            }
            chunks.push(b);
          });
          req.on('end', () => {
            if (exceeded) reject(Object.assign(new Error('Too large'), { code: 413 }));
            else resolve(Buffer.concat(chunks));
          });
          req.on('error', reject);
        });
        if (buf.length > MAX_BYTES) {
          sendJson(413, { ok: false, error: 'Payload exceeds 64 KB limit' });
          return;
        }
        let parsed;
        try {
          parsed = buf.length > 0 ? JSON.parse(buf.toString('utf-8')) : null;
        } catch {
          sendJson(400, { ok: false, error: 'Invalid JSON body' });
          return;
        }
        if (!parsed || parsed.meta?.version !== 2 || !parsed.player || !Number.isFinite(Number(parsed.player.day))) {
          sendJson(400, { ok: false, error: 'Invalid game save object' });
          return;
        }
        const cleanPayload = stripSecrets(parsed);
        const updatedAt = new Date().toISOString();
        const summary = {
          day: Math.max(1, Math.floor(Number(parsed.player.day))),
          money: Math.max(0, Math.round(Number(parsed.player.money) || 0)),
          learnedCount:
            parsed.vocabulary_mastery && typeof parsed.vocabulary_mastery === 'object'
              ? Object.keys(parsed.vocabulary_mastery).length
              : 0,
          storeTier: Math.max(1, Math.min(9, Math.floor(Number(parsed.player.storeStage) || 1))),
        };
        memKv.set(kvKey, { updatedAt, summary, payload: cleanPayload });
        sendJson(200, { ok: true, updatedAt, summary });
      } catch (err) {
        if (err?.code === 413) {
          sendJson(413, { ok: false, error: 'Payload exceeds 64 KB limit' });
          return;
        }
        sendJson(500, { ok: false, error: 'Dev cloud-sync write failed' });
      }
      return;
    }

    sendJson(405, { ok: false, error: 'Method not allowed' });
  };

  return {
    name: 'cloud-sync-dev-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handler(req, res, next));
    },
  };
}

export default defineConfig({
  plugins: [
    taiwanNewsProxyPlugin(),
    internetTimeProxyPlugin(),
    futuAgentProxyPlugin(),
    cloudSyncDevProxyPlugin(),
    localDiskDbPlugin(),
    copySeasonalThemesPlugin(),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('node_modules/pinyin-pro')) return 'vendor-pinyin';
          if (
            normalized.includes('/js/data/vocabulary.js') ||
            normalized.includes('/js/data/extraVocabulary.js') ||
            normalized.includes('/js/data/radicals.js') ||
            normalized.includes('/js/data/categories.js')
          ) {
            return 'data-vocab';
          }
          if (
            normalized.includes('/js/data/narrative.js') ||
            normalized.includes('/js/data/compoundWeb.js') ||
            normalized.includes('/js/data/quests.js')
          ) {
            return 'data-narrative';
          }
          if (
            normalized.includes('/js/ui/itemIcons.js') ||
            normalized.includes('/js/ui/svgArt.js') ||
            normalized.includes('/js/ui/buildingFacades.js')
          ) {
            return 'ui-svg-art';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'jsdom',
  },
});
