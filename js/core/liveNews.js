import { CATEGORY_MAP } from '../data/categories.js';
import { FALLBACK_VNEXPRESS_ARTICLES } from '../data/fallback_news.js';
import { VOCABULARY } from '../data/vocabulary.js';
const CACHE_PREFIX = 'jinlu_vnexpress_news_';

let cachedPinyinFn = null;
export async function ensurePinyinLoaded() {
    if (cachedPinyinFn)
        return cachedPinyinFn;
    try {
        const mod = await import('pinyin-pro');
        cachedPinyinFn = mod.pinyin || null;
    }
    catch {
        cachedPinyinFn = null;
    }
    return cachedPinyinFn;
}
function getTodayDateKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}
// ==================== Pinyin -> Taiwanese Zhuyin (注音) Converter ====================
const TONE_MARKS = {
    ā: { base: 'a', tone: '' },
    á: { base: 'a', tone: 'ˊ' },
    ǎ: { base: 'a', tone: 'ˇ' },
    à: { base: 'a', tone: 'ˋ' },
    ē: { base: 'e', tone: '' },
    é: { base: 'e', tone: 'ˊ' },
    ě: { base: 'e', tone: 'ˇ' },
    è: { base: 'e', tone: 'ˋ' },
    ī: { base: 'i', tone: '' },
    í: { base: 'i', tone: 'ˊ' },
    ǐ: { base: 'i', tone: 'ˇ' },
    ì: { base: 'i', tone: 'ˋ' },
    ō: { base: 'o', tone: '' },
    ó: { base: 'o', tone: 'ˊ' },
    ǒ: { base: 'o', tone: 'ˇ' },
    ò: { base: 'o', tone: 'ˋ' },
    ū: { base: 'u', tone: '' },
    ú: { base: 'u', tone: 'ˊ' },
    ǔ: { base: 'u', tone: 'ˇ' },
    ù: { base: 'u', tone: 'ˋ' },
    ǖ: { base: 'ü', tone: '' },
    ǘ: { base: 'ü', tone: 'ˊ' },
    ǚ: { base: 'ü', tone: 'ˇ' },
    ǜ: { base: 'ü', tone: 'ˋ' },
};
const INITIALS_ZHUYIN = [
    ['zh', 'ㄓ'],
    ['ch', 'ㄔ'],
    ['sh', 'ㄕ'],
    ['b', 'ㄅ'],
    ['p', 'ㄆ'],
    ['m', 'ㄇ'],
    ['f', 'ㄈ'],
    ['d', 'ㄉ'],
    ['t', 'ㄊ'],
    ['n', 'ㄋ'],
    ['l', 'ㄌ'],
    ['g', 'ㄍ'],
    ['k', 'ㄎ'],
    ['h', 'ㄏ'],
    ['j', 'ㄐ'],
    ['q', 'ㄑ'],
    ['x', 'ㄒ'],
    ['r', 'ㄖ'],
    ['z', 'ㄗ'],
    ['c', 'ㄘ'],
    ['s', 'ㄙ'],
];
const FINALS_ZHUYIN = {
    a: 'ㄚ',
    o: 'ㄛ',
    e: 'ㄜ',
    er: 'ㄦ',
    ai: 'ㄞ',
    ei: 'ㄟ',
    ao: 'ㄠ',
    ou: 'ㄡ',
    an: 'ㄢ',
    en: 'ㄣ',
    ang: 'ㄤ',
    eng: 'ㄥ',
    i: 'ㄧ',
    ia: 'ㄧㄚ',
    io: 'ㄧㄛ',
    ie: 'ㄧㄝ',
    iao: 'ㄧㄠ',
    iu: 'ㄧㄡ',
    iou: 'ㄧㄡ',
    ian: 'ㄧㄢ',
    in: 'ㄧㄣ',
    iang: 'ㄧㄤ',
    ing: 'ㄧㄥ',
    u: 'ㄨ',
    ua: 'ㄨㄚ',
    uo: 'ㄨㄛ',
    uai: 'ㄨㄞ',
    ui: 'ㄨㄟ',
    uei: 'ㄨㄟ',
    uan: 'ㄨㄢ',
    un: 'ㄨㄣ',
    uen: 'ㄨㄣ',
    uang: 'ㄨㄤ',
    ong: 'ㄨㄥ',
    ueng: 'ㄨㄥ',
    ü: 'ㄩ',
    v: 'ㄩ',
    üe: 'ㄩㄝ',
    ve: 'ㄩㄝ',
    üan: 'ㄩㄢ',
    van: 'ㄩㄢ',
    ün: 'ㄩㄣ',
    vn: 'ㄩㄣ',
    iong: 'ㄩㄥ',
};
function syllableToZhuyin(rawSyllable) {
    const clean = rawSyllable.trim().toLowerCase();
    if (!clean)
        return '';
    if (!/[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/.test(clean))
        return rawSyllable;
    let tone = '';
    let plain = '';
    for (const ch of clean) {
        const mapped = TONE_MARKS[ch];
        if (mapped) {
            plain += mapped.base;
            if (mapped.tone)
                tone = mapped.tone;
        }
        else {
            plain += ch;
        }
    }
    // Handle y- / w- zero-initial orthographic forms
    if (plain === 'yi' || plain === 'y')
        plain = 'i';
    else if (plain.startsWith('yi'))
        plain = plain.slice(1);
    else if (plain === 'yu')
        plain = 'ü';
    else if (plain.startsWith('yu'))
        plain = 'ü' + plain.slice(2);
    else if (plain.startsWith('y'))
        plain = 'i' + plain.slice(1);
    else if (plain === 'wu')
        plain = 'u';
    else if (plain.startsWith('wu'))
        plain = plain.slice(1);
    else if (plain.startsWith('w'))
        plain = 'u' + plain.slice(1);
    let initial = '';
    let rest = plain;
    for (const [ini, zh] of INITIALS_ZHUYIN) {
        if (plain.startsWith(ini)) {
            initial = zh;
            rest = plain.slice(ini.length);
            break;
        }
    }
    // Empty-rhyme (zhi, chi, shi, ri, zi, ci, si) uses initial directly
    if (['ㄓ', 'ㄔ', 'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ'].includes(initial) && rest === 'i') {
        return `${initial}${tone}`;
    }
    // j/q/x + u -> ü
    if (['ㄐ', 'ㄑ', 'ㄒ'].includes(initial) && rest.startsWith('u')) {
        rest = 'ü' + rest.slice(1);
    }
    const finalZh = FINALS_ZHUYIN[rest] ?? '';
    if (!initial && !finalZh)
        return rawSyllable;
    return `${initial}${finalZh}${tone}`;
}

const TONE_DIGIT_TO_ZHUYIN = { '1': '', '2': 'ˊ', '3': 'ˇ', '4': 'ˋ', '5': '˙', '0': '˙' };

function isValidPlainPinyinSyllable(plain) {
    if (!plain || plain.length > 6) return false;
    let p = plain;
    if (p === 'yi' || p === 'y') p = 'i';
    else if (p.startsWith('yi')) p = p.slice(1);
    else if (p === 'yu') p = 'ü';
    else if (p.startsWith('yu')) p = 'ü' + p.slice(2);
    else if (p.startsWith('y')) p = 'i' + p.slice(1);
    else if (p === 'wu') p = 'u';
    else if (p.startsWith('wu')) p = p.slice(1);
    else if (p.startsWith('w')) p = 'u' + p.slice(1);

    let initial = '';
    let rest = p;
    for (const [ini, zh] of INITIALS_ZHUYIN) {
        if (p.startsWith(ini)) {
            initial = zh;
            rest = p.slice(ini.length);
            break;
        }
    }
    if (['ㄓ', 'ㄔ', 'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ'].includes(initial) && rest === 'i') {
        return true;
    }
    if (['ㄐ', 'ㄑ', 'ㄒ'].includes(initial) && rest.startsWith('u')) {
        rest = 'ü' + rest.slice(1);
    }
    return Boolean(rest && FINALS_ZHUYIN[rest]);
}

function splitJoinedPinyinToken(token) {
    const clean = token.toLowerCase();
    const chars = Array.from(clean);
    const plainChars = chars.map((ch) => (TONE_MARKS[ch] ? TONE_MARKS[ch].base : ch));
    const hasMark = chars.map((ch) => Boolean(TONE_MARKS[ch]));
    const n = chars.length;
    const memo = new Map();

    const solve = (idx) => {
        if (idx === n) return [];
        if (memo.has(idx)) return memo.get(idx);

        // Try longest valid syllable (1..6 letters + optional trailing tone digit 1-5)
        const maxLen = Math.min(6, n - idx);
        for (let len = maxLen; len >= 1; len--) {
            let toneMarksInSlice = 0;
            let allLetters = true;
            for (let k = idx; k < idx + len; k++) {
                if (hasMark[k]) toneMarksInSlice += 1;
                if (!/[a-züv]/.test(plainChars[k])) {
                    allLetters = false;
                    break;
                }
            }
            if (!allLetters || toneMarksInSlice > 1) continue;

            const plainSlice = plainChars.slice(idx, idx + len).join('');
            if (!isValidPlainPinyinSyllable(plainSlice)) continue;

            const nextPos = idx + len;
            const hasDigit = nextPos < n && /[0-5]/.test(chars[nextPos]);
            const endPos = hasDigit ? nextPos + 1 : nextPos;
            const restResult = solve(endPos);
            if (restResult !== null) {
                const seg = chars.slice(idx, endPos).join('');
                const out = [seg, ...restResult];
                memo.set(idx, out);
                return out;
            }
        }

        memo.set(idx, null);
        return null;
    };

    return solve(0);
}

function singlePinyinSyllableToZhuyin(rawSyllable) {
    let clean = String(rawSyllable || '').trim().toLowerCase();
    if (!clean) return '';

    let digitTone = null;
    if (/[0-5]$/.test(clean)) {
        digitTone = clean.slice(-1);
        clean = clean.slice(0, -1);
    }

    let hasToneMark = false;
    for (const ch of clean) {
        if (TONE_MARKS[ch]) {
            hasToneMark = true;
            break;
        }
    }

    const base = syllableToZhuyin(clean);
    if (!/[\u3105-\u3129]/.test(base)) return '';

    if (digitTone !== null) {
        return `${base}${TONE_DIGIT_TO_ZHUYIN[digitTone] ?? ''}`;
    }
    // Neutral tone when neither diacritic nor tone digit is present
    if (!hasToneMark && !/[ˊˇˋ˙]$/.test(base)) {
        return `${base}˙`;
    }
    return base;
}

/**
 * Converts spaced or joined Mandarin Pinyin (tone marks or tone numbers) into Taiwanese Bopomofo (注音符號).
 * Examples: "bōluó" -> "ㄅㄛ ㄌㄨㄛˊ", "zhēnzhū nǎichá" -> "ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ".
 */
export function convertPinyinToZhuyin(pinyinStr) {
    const raw = String(pinyinStr || '').trim();
    if (!raw) return '';
    const tokens = raw.split(/[\s'’\-/.,!?，。！？；：()（）]+/).filter(Boolean);
    const out = [];
    for (const tok of tokens) {
        const direct = singlePinyinSyllableToZhuyin(tok);
        if (direct && isValidPlainPinyinSyllable(Array.from(tok.toLowerCase().replace(/[0-5]$/, '')).map((c) => TONE_MARKS[c]?.base || c).join(''))) {
            out.push(direct);
            continue;
        }
        const parts = splitJoinedPinyinToken(tok);
        if (parts && parts.length > 0) {
            for (const p of parts) {
                const zy = singlePinyinSyllableToZhuyin(p);
                if (zy) out.push(zy);
            }
        }
    }
    return out.join(' ');
}
export function textToPinyinAndZhuyin(hanziText) {
    const clean = String(hanziText || '');
    if (!cachedPinyinFn) {
        return { pinyinStr: clean, zhuyinStr: '' };
    }
    const arr = cachedPinyinFn(clean, { toneType: 'symbol', type: 'array' });
    const pinyinStr = arr.join(' ');
    const zhuyinStr = arr.map((syll) => syllableToZhuyin(syll)).join(' ');
    return { pinyinStr, zhuyinStr };
}
// ==================== Keyword Classification & Glossary ====================
const NEWS_GLOSSARY = {
    台灣: 'Đài Loan',
    台北: 'Đài Bắc',
    高雄: 'Cao Hùng',
    台中: 'Đài Trung',
    新聞: 'tin tức',
    高溫: 'nắng nóng',
    天氣: 'thời tiết',
    降雨: 'mưa rào',
    颱風: 'bão',
    冷氣: 'máy lạnh',
    飲料: 'đồ uống',
    咖啡: 'cà phê',
    水果: 'trái cây',
    農產品: 'nông sản',
    蔬菜: 'rau củ',
    美食: 'ẩm thực',
    夜市: 'chợ đêm',
    價格: 'giá cả',
    學校: 'trường học',
    學生: 'học sinh',
    考試: 'thi cử',
    健康: 'sức khoẻ',
    安全: 'an toàn',
    警方: 'cảnh sát',
    詐騙: 'lừa đảo',
    小偷: 'kẻ trộm',
    週末: 'cuối tuần',
    民眾: 'người dân',
    市場: 'chợ / thị trường',
    便利: 'tiện lợi',
    商店: 'cửa hàng',
    旅遊: 'du lịch',
    經濟: 'kinh tế',
    文化: 'văn hoá',
};
export function stripRssHtmlAndCdata(raw) {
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
function extractRssTag(block, tag) {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const match = block.match(re);
    return match ? stripRssHtmlAndCdata(match[1]) : '';
}
export function parseVnExpressRssXml(xml, limit = 5) {
    const items = [];
    const blocks = String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
    for (const block of blocks) {
        if (items.length >= limit)
            break;
        const title_vi = extractRssTag(block, 'title');
        if (!title_vi)
            continue;
        const summary_vi = extractRssTag(block, 'description') || title_vi;
        const link = extractRssTag(block, 'link');
        const pubDate = extractRssTag(block, 'pubDate') || new Date().toUTCString();
        items.push({ title_vi, summary_vi, link, pubDate });
    }
    return items;
}
export function classifyNewsDemandCategory(titleVi = '', summaryVi = '', titleZh = '') {
    const combined = `${titleVi} ${summaryVi} ${titleZh}`;
    const thiefAlert = /cảnh sát|trộm|cướp|lừa đảo|an ninh|警|詐騙|偷|盜|安全|治安|搶|警戒|防範|suspect|police|scam|theft/i.test(combined);
    if (/cà phê|trà|sữa|đồ uống|nước giải khát|bia|nước ngọt|nắng nóng|茶|咖啡|飲料|熱|高溫|酷暑|礦泉水|汽水|冰飲|消暑|飲品|手搖|tea|coffee|drink|heat/i.test(combined)) {
        return { demandCategoryId: 'drinks', boostedCategory: 'drinks', thiefAlert };
    }
    if (/trái cây|hoa quả|nông sản|xoài|sầu riêng|dưa|cam|táo|chuối|vải|nhãn|水果|農|芒果|鳳梨|芭樂|香蕉|西瓜|fruit|farm|mango/i.test(combined)) {
        return { demandCategoryId: 'fruits', boostedCategory: 'fruits', thiefAlert };
    }
    if (/rau|củ|nấm|thực phẩm sạch|菜|蔬|火鍋|高麗|蘿蔔|veggie|vegetable/i.test(combined)) {
        return { demandCategoryId: 'vegetables', boostedCategory: 'vegetables', thiefAlert };
    }
    if (/học sinh|sinh viên|trường học|sách|thi cử|khai giảng|giáo dục|đại học|văn phòng phẩm|學|校|考|書|教育|筆|文具|大學|開學|school|exam|student/i.test(combined)) {
        return { demandCategoryId: 'stationery', boostedCategory: 'stationery', thiefAlert };
    }
    if (/thú cưng|chó|mèo|vật nuôi|寵物/i.test(combined)) {
        return { demandCategoryId: 'pets', boostedCategory: 'pets', thiefAlert };
    }
    if (/công nghệ|điện thoại|số hoá|thanh toán|ví điện tử|chip|bán dẫn|3c|科技|手機|數位|支付|行動電源/i.test(combined)) {
        return { demandCategoryId: 'tech_3c', boostedCategory: 'tech_3c', thiefAlert };
    }
    if (/bánh|kẹo|ẩm thực|ăn vặt|đặc sản|chợ đêm|nhà hàng|quán ăn|美食|夜市|點心|小吃|餅|餐|吃|麵包|零食|food|night market|snack/i.test(combined)) {
        return { demandCategoryId: 'snacks', boostedCategory: 'snacks', thiefAlert };
    }
    if (/du lịch|mưa|bão|thời tiết|y tế|sức khoẻ|đời sống|giao thông|an ninh|cảnh sát|雨|颱風|防|衛生|生活|旅遊|日常|警|安全|typhoon|rain|travel/i.test(combined)) {
        return { demandCategoryId: 'daily', boostedCategory: 'daily', thiefAlert };
    }
    return { demandCategoryId: 'snacks', boostedCategory: 'snacks', thiefAlert };
}
export function classifyHeadlineMarketEffect(headline) {
    const res = classifyNewsDemandCategory(headline, '', headline);
    return { boostedCategory: res.boostedCategory, thiefAlert: res.thiefAlert };
}
function extractKeyVocab(text) {
    const found = [];
    const used = new Set();
    for (const item of VOCABULARY) {
        if (found.length >= 3)
            break;
        if (text.includes(item.hanzi) && !used.has(item.hanzi)) {
            used.add(item.hanzi);
            found.push({
                hanzi: item.hanzi,
                pinyin: item.pinyin,
                zhuyin: item.zhuyin,
                meaning_vi: item.meaning_vi,
            });
        }
    }
    for (const [word, meaning] of Object.entries(NEWS_GLOSSARY)) {
        if (found.length >= 3)
            break;
        if (text.includes(word) && !used.has(word)) {
            used.add(word);
            const { pinyinStr, zhuyinStr } = textToPinyinAndZhuyin(word);
            found.push({
                hanzi: word,
                pinyin: pinyinStr,
                zhuyin: zhuyinStr,
                meaning_vi: meaning,
            });
        }
    }
    // Fallback: extract distinct 2-character Traditional Chinese chunks from text
    const hanziChunks = text.match(/[\u4e00-\u9fff]{2,4}/g) ?? [];
    for (const chunk of hanziChunks) {
        if (found.length >= 3)
            break;
        const word = chunk.slice(0, 2);
        if (!used.has(word)) {
            used.add(word);
            const { pinyinStr, zhuyinStr } = textToPinyinAndZhuyin(word);
            found.push({
                hanzi: word,
                pinyin: pinyinStr,
                zhuyin: zhuyinStr,
                meaning_vi: 'Từ khoá bản tin Đài Loan',
            });
        }
    }
    return found.slice(0, 3);
}
const DISTRACTOR_CATEGORIES = [
    { cat: 'drinks', hanzi: '飲料與消暑飲品', pinyin: 'yǐnliào yǔ xiāoshǔ yǐnpǐn', zhuyin: 'ㄧㄣˇ ㄌㄧㄠˋ ㄩˇ ㄒㄧㄠ ㄕㄨˇ ㄧㄣˇ ㄆㄧㄣˇ' },
    { cat: 'fruits', hanzi: '新鮮水果與農產品', pinyin: 'xīnxiān shuǐguǒ yǔ nóngchǎnpǐn', zhuyin: 'ㄒㄧㄣ ㄒㄧㄢ ㄕㄨㄟˇ ㄍㄨㄛˇ ㄩˇ ㄋㄨㄥˊ ㄔㄢˇ ㄆㄧㄣˇ' },
    { cat: 'vegetables', hanzi: '新鮮蔬菜與食材', pinyin: 'xīnxiān shūcài yǔ shícái', zhuyin: 'ㄒㄧㄣ ㄒㄧㄢ ㄕㄨ ㄘㄞˋ ㄩˇ ㄕˊ ㄘㄞˊ' },
    { cat: 'snacks', hanzi: '夜市美食與點心', pinyin: 'yèshì měishí yǔ diǎnxīn', zhuyin: 'ㄧㄝˋ ㄕˋ ㄇㄟˇ ㄕˊ ㄩˇ ㄉㄧㄢˇ ㄒㄧㄣ' },
    { cat: 'stationery', hanzi: '學校文具與考試用品', pinyin: 'xuéxiào wénjù yǔ kǎoshì yòngpǐn', zhuyin: 'ㄒㄩㄝˊ ㄒㄧㄠˋ ㄨㄣˊ ㄐㄩˋ ㄩˇ ㄎㄠˇ ㄕˋ ㄩㄥˋ ㄆㄧㄣˇ' },
    { cat: 'daily', hanzi: '居家日用品與安全防護', pinyin: 'jūjiā rìyòngpǐn yǔ ānquán fánghù', zhuyin: 'ㄐㄩ ㄐㄧㄚ ㄖˋ ㄩㄥˋ ㄆㄧㄣˇ ㄩˇ ㄢ ㄑㄩㄢˊ ㄈㄤˊ ㄏㄨˋ' },
    { cat: 'tech_3c', hanzi: '3C與智能家電配件', pinyin: '3C yǔ zhìnéng jiādiàn pèijiàn', zhuyin: '3C ㄩˇ ㄓˋ ㄋㄥˊ ㄐㄧㄚ ㄉㄧㄢˋ ㄆㄟˋ ㄐㄧㄢˋ' },
    { cat: 'pets', hanzi: '寵物用品與點心', pinyin: 'chǒngwù yòngpǐn yǔ diǎnxīn', zhuyin: 'ㄔㄨㄥˇ ㄨˋ ㄩㄥˋ ㄆㄧㄣˇ ㄩˇ ㄉㄧㄢˇ ㄒㄧㄣ' },
];
const QUIZ_QUESTION_ZH = '根據這則新聞，今天店裡哪一類商品最值得關注？';
const QUIZ_QUESTION_PY = 'gēnjù zhè zé xīnwén, jīntiān diànlǐ nǎ yī lèi shāngpǐn zuì zhídé guānzhù?';
const QUIZ_QUESTION_ZY = 'ㄍㄣ ㄐㄩˋ ㄓㄜˋ ㄗㄜˊ ㄒㄧㄣ ㄨㄣˊ，ㄐㄧㄣ ㄊㄧㄢ ㄉㄧㄢˋ ㄌㄧˇ ㄋㄚˇ ㄧ ㄌㄟˋ ㄕㄤ ㄆㄧㄣˇ ㄗㄨㄟˋ ㄓˊ ㄉㄜˊ ㄍㄨㄢ ㄓㄨˋ？';
function normalizeSingleArticle(raw, idx, dateKey) {
    const titleVi = String(raw.title_vi || raw.title || '').trim();
    const summaryVi = String(raw.summary_vi || titleVi).trim();
    const rawZhTitle = String(raw.title_zh || (/[\u4e00-\u9fff]/.test(raw.title || '') ? raw.title : '')).trim();
    const rawZhSummary = String(raw.summary_zh || '').trim();

    const classified = classifyNewsDemandCategory(titleVi, summaryVi, rawZhTitle);
    const demandCategoryId =
        raw.demandCategoryId && CATEGORY_MAP[raw.demandCategoryId]
            ? raw.demandCategoryId
            : classified.demandCategoryId;
    const catInfo = CATEGORY_MAP[demandCategoryId] || CATEGORY_MAP.snacks;
    const thiefAlert = Boolean(raw.thiefAlert ?? classified.thiefAlert);

    const hasChineseTitle = /[\u4e00-\u9fff]/.test(rawZhTitle);
    const headlineHanzi = hasChineseTitle
        ? rawZhTitle
        : `越南即時快訊：${catInfo.hanzi}市場需求升溫`;
    const bodyHanzi = /[\u4e00-\u9fff]/.test(rawZhSummary)
        ? rawZhSummary
        : `根據越南快訊（VnExpress）最新報導，今日顧客特別留意${catInfo.hanzi}，${thiefAlert ? '同時也要小心店內防盜喔！' : '老闆記得提前補貨！'}`;

    const hPhon = raw.pinyin && raw.zhuyin
        ? { pinyinStr: raw.pinyin, zhuyinStr: raw.zhuyin }
        : textToPinyinAndZhuyin(headlineHanzi);
    const bPhon = textToPinyinAndZhuyin(bodyHanzi);
    const headlinePinyin = raw.pinyin || hPhon.pinyinStr;
    const headlineZhuyin = raw.zhuyin || hPhon.zhuyinStr;
    const vocabList = extractKeyVocab(`${headlineHanzi} ${bodyHanzi}`);

    const correctChoice =
        DISTRACTOR_CATEGORIES.find((d) => d.cat === demandCategoryId) ?? DISTRACTOR_CATEGORIES[0];
    const wrongChoices = DISTRACTOR_CATEGORIES.filter((d) => d.cat !== correctChoice.cat).slice(0, 2);
    const rawOpts = [
        { id: 'opt_correct', ...correctChoice },
        { id: 'opt_w1', ...wrongChoices[0] },
        { id: 'opt_w2', ...wrongChoices[1] },
    ].sort((a, b) => a.hanzi.localeCompare(b.hanzi));

    const displayViTitle = titleVi || headlineHanzi;

    return {
        id: raw.id || `vne-${dateKey}-${idx}`,
        title_zh: headlineHanzi,
        summary_zh: bodyHanzi,
        title_vi: displayViTitle,
        summary_vi: summaryVi,
        demandCategoryId,
        headlineHanzi,
        headlinePinyin,
        headlineZhuyin,
        bodyHanzi,
        bodyPinyin: bPhon.pinyinStr,
        bodyZhuyin: bPhon.zhuyinStr,
        meaning_vi: `[VnExpress] ${displayViTitle} — Gợi ý nhập thêm nhóm ${catInfo.meaning_vi}.`,
        pubDate: raw.pubDate || new Date().toUTCString(),
        source: 'VnExpress Việt Nam',
        link: raw.link || 'https://vnexpress.net',
        boostedCategory: demandCategoryId,
        thiefAlert,
        vocabList,
        comprehensionQuestion: {
            questionHanzi: QUIZ_QUESTION_ZH,
            questionPinyin: QUIZ_QUESTION_PY,
            questionZhuyin: QUIZ_QUESTION_ZY,
            options: rawOpts.map((o) => ({
                id: o.id,
                hanzi: o.hanzi,
                pinyin: o.pinyin,
                zhuyin: o.zhuyin,
            })),
            correctOptionId: 'opt_correct',
            explanationVi: `Bản tin liên quan đến nhóm ${catInfo.hanzi} (${catInfo.meaning_vi})!`,
        },
    };
}
export function buildAutoParsedArticles(rawItems) {
    const dateKey = getTodayDateKey();
    return (rawItems || []).slice(0, 5).map((raw, idx) => normalizeSingleArticle(raw, idx, dateKey));
}
// ==================== Mode 1: Gemini 2.5 Flash AI Auto-Editor ====================
function mapChineseCategoryLabel(label) {
    if (label.includes('飲'))
        return 'drinks';
    if (label.includes('水'))
        return 'fruits';
    if (label.includes('蔬') || label.includes('菜'))
        return 'vegetables';
    if (label.includes('零'))
        return 'snacks';
    if (label.includes('文'))
        return 'stationery';
    if (label.includes('日'))
        return 'daily';
    if (label.includes('調'))
        return 'condiments';
    if (label.includes('乾'))
        return 'drygoods';
    return 'snacks';
}
async function adaptWithGeminiAI(rawItems, apiKey) {
    const top3 = rawItems.slice(0, 3);
    const prompt = `You are an EdTech Taiwanese Mandarin editor for a retro grocery game.
Adapt these 3 live Taiwan news headlines into concise 2-3 sentence Traditional Chinese (繁體中文) TOCFL Level 1-2 street newspaper snippets for Vietnamese learners.
Headlines:
${top3.map((r, i) => `${i + 1}. "${r.title}" (Source: ${r.source})`).join('\n')}

Return ONLY valid JSON matching this exact structure:
{
  "articles": [
    {
      "headlineHanzi": "short Traditional Chinese headline",
      "bodyHanzi": "2-3 sentence TOCFL 1-2 Traditional Chinese news snippet connecting to daily shop life",
      "pinyin": "full pinyin of bodyHanzi",
      "zhuyin": "full Taiwanese Bopomofo of bodyHanzi",
      "meaning_vi": "natural Vietnamese summary/translation",
      "boostedCategory": "one of: 飲料 | 水果 | 零食 | 文具 | 蔬菜 | 日用品",
      "thiefAlert": false,
      "vocabList": [
        { "hanzi": "word1", "pinyin": "...", "zhuyin": "...", "meaning_vi": "..." },
        { "hanzi": "word2", "pinyin": "...", "zhuyin": "...", "meaning_vi": "..." },
        { "hanzi": "word3", "pinyin": "...", "zhuyin": "...", "meaning_vi": "..." }
      ],
      "comprehensionQuestion": {
        "questionHanzi": "1 multiple-choice question in Traditional Chinese about the snippet",
        "options": ["option A in Traditional Chinese", "option B", "option C"],
        "correctIndex": 0,
        "explanationVi": "short Vietnamese explanation"
      }
    }
  ]
}`;
    try {
        const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    responseMimeType: 'application/json',
                    maxOutputTokens: 1024,
                },
            }),
            signal: AbortSignal.timeout(12000),
        });
        if (!resp.ok)
            return null;
        const payload = (await resp.json());
        const rawJson = payload.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawJson)
            return null;
        const parsed = JSON.parse(rawJson);
        if (!parsed.articles || parsed.articles.length === 0)
            return null;
        return parsed.articles.slice(0, 3).map((art, idx) => {
            const src = top3[idx] ?? top3[0];
            const hPhon = textToPinyinAndZhuyin(art.headlineHanzi);
            const qPhon = textToPinyinAndZhuyin(art.comprehensionQuestion.questionHanzi);
            const correctIdx = Math.max(0, Math.min(art.comprehensionQuestion.options.length - 1, art.comprehensionQuestion.correctIndex ?? 0));
            return {
                id: `gemini-${getTodayDateKey()}-${idx}`,
                headlineHanzi: art.headlineHanzi,
                headlinePinyin: hPhon.pinyinStr,
                headlineZhuyin: hPhon.zhuyinStr,
                bodyHanzi: art.bodyHanzi,
                bodyPinyin: art.pinyin || textToPinyinAndZhuyin(art.bodyHanzi).pinyinStr,
                bodyZhuyin: art.zhuyin || textToPinyinAndZhuyin(art.bodyHanzi).zhuyinStr,
                meaning_vi: art.meaning_vi,
                pubDate: src.pubDate,
                source: src.source,
                link: src.link,
                boostedCategory: mapChineseCategoryLabel(art.boostedCategory || ''),
                thiefAlert: Boolean(art.thiefAlert),
                vocabList: (art.vocabList ?? []).slice(0, 3),
                comprehensionQuestion: {
                    questionHanzi: art.comprehensionQuestion.questionHanzi,
                    questionPinyin: qPhon.pinyinStr,
                    questionZhuyin: qPhon.zhuyinStr,
                    options: (art.comprehensionQuestion.options ?? []).slice(0, 3).map((opt, oIdx) => {
                        const p = textToPinyinAndZhuyin(opt);
                        return {
                            id: `gopt_${oIdx}`,
                            hanzi: opt,
                            pinyin: p.pinyinStr,
                            zhuyin: p.zhuyinStr,
                        };
                    }),
                    correctOptionId: `gopt_${correctIdx}`,
                    explanationVi: art.comprehensionQuestion.explanationVi,
                },
            };
        });
    }
    catch {
        return null;
    }
}
// ==================== Offline Fallback Builder (VnExpress Curated Bilingual Bundle) ====================
export function buildOfflineFallbackBundle(dateKey = getTodayDateKey()) {
    const articles = FALLBACK_VNEXPRESS_ARTICLES.map((raw, idx) => normalizeSingleArticle(raw, idx, dateKey));
    const primaryCat = articles[0]?.demandCategoryId ?? 'drinks';
    return {
        dateKey,
        updatedAt: new Date().toISOString(),
        fetchedAt: new Date().toISOString(),
        mode: 'offline-fallback',
        feedSource: 'VnExpress Việt Nam',
        sourceLabel: 'VnExpress Việt Nam',
        articles,
        primaryBoostedCategory: primaryCat,
        thiefAlert: articles.some((a) => a.thiefAlert),
    };
}
// ==================== Main Public Pipeline ====================
export async function refreshLiveNews({ forceRefresh = false } = {}) {
    const dateKey = getTodayDateKey();
    const cacheKey = `${CACHE_PREFIX}${dateKey}`;
    if (!forceRefresh && typeof window !== 'undefined') {
        try {
            const cached = window.localStorage.getItem(cacheKey);
            if (cached) {
                const parsed = JSON.parse(cached);
                if (parsed && Array.isArray(parsed.articles) && parsed.articles.length > 0) {
                    return parsed;
                }
            }
        }
        catch {
            // Ignore cache read error
        }
    }
    let bundle = null;
    try {
        const endpoint = forceRefresh ? '/api/vnexpress-news?refresh=1' : '/api/vnexpress-news';
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 7500) : null;
        let resp;
        try {
            resp = await fetch(endpoint, {
                cache: 'no-store',
                ...(controller ? { signal: controller.signal } : {}),
            });
        }
        finally {
            if (timer) clearTimeout(timer);
        }
        if (resp && resp.ok) {
            const data = await resp.json();
            if (data.ok && Array.isArray(data.articles) && data.articles.length > 0) {
                // Lazy-load pinyin-pro only when live RSS articles require runtime Pinyin/Zhuyin conversion
                await ensurePinyinLoaded();
                const adapted = buildAutoParsedArticles(data.articles);
                const primaryBoostedCategory = adapted[0]?.boostedCategory ?? 'drinks';
                const thiefAlert = adapted.some((a) => a.thiefAlert);
                const updatedAt = data.updatedAt || data.fetchedAt || new Date().toISOString();
                bundle = {
                    dateKey,
                    updatedAt,
                    fetchedAt: updatedAt,
                    mode: 'live-vnexpress',
                    feedSource: data.feedSource || 'VnExpress Việt Nam',
                    sourceLabel: data.feedSource || 'VnExpress Việt Nam',
                    articles: adapted,
                    primaryBoostedCategory,
                    thiefAlert,
                };
            }
        }
    }
    catch {
        // Graceful offline/static-cloud fallback below
    }
    if (!bundle) {
        bundle = buildOfflineFallbackBundle(dateKey);
    }
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(cacheKey, JSON.stringify(bundle));
        }
        catch {
            // Ignore storage quota errors
        }
    }
    return bundle;
}
export async function fetchAndPrepareDailyNews(forceRefresh = false) {
    return refreshLiveNews({ forceRefresh });
}
