import { MEASURE_WORDS } from '../data/categories.js';
import { formatQuantityWord } from './numbers.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatNTD(amount) {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded).toLocaleString('en-US');
  return rounded < 0 ? `-NT$${abs}` : `NT$${abs}`;
}

export function formatClock(minutesFromEight) {
  const clamped = Math.max(0, Math.min(840, Math.floor(minutesFromEight)));
  const totalMinutes = 8 * 60 + clamped;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

export function buildCustomerOrderSentence(item, qty, variant) {
  const q = formatQuantityWord(qty);
  const mw = MEASURE_WORDS[item.measure_word];
  const pick = variant !== undefined ? variant % 3 : Math.floor(Math.random() * 3);

  if (pick === 0) {
    return {
      hanzi: `請給我${q.hanzi}${mw.hanzi}${item.hanzi}。`,
      pinyin: `Qǐng gěi wǒ ${q.pinyin} ${mw.pinyin} ${item.pinyin}.`,
      zhuyin: `ㄑㄧㄥˇ ㄍㄟˇ ㄨㄛˇ ${q.zhuyin} ${mw.zhuyin} ${item.zhuyin}。`,
      vi: `Làm ơn cho tôi ${qty} ${mw.vi} ${item.meaning_vi.toLowerCase()}.`,
    };
  }
  if (pick === 1) {
    return {
      hanzi: `老闆，我要買${q.hanzi}${mw.hanzi}${item.hanzi}。`,
      pinyin: `Lǎobǎn, wǒ yào mǎi ${q.pinyin} ${mw.pinyin} ${item.pinyin}.`,
      zhuyin: `ㄌㄠˇ ㄅㄢˇ，ㄨㄛˇ ㄧㄠˋ ㄇㄞˇ ${q.zhuyin} ${mw.zhuyin} ${item.zhuyin}。`,
      vi: `Ông chủ ơi, tôi muốn mua ${qty} ${mw.vi} ${item.meaning_vi.toLowerCase()}.`,
    };
  }
  return {
    hanzi: `麻煩來${q.hanzi}${mw.hanzi}${item.hanzi}，謝謝！`,
    pinyin: `Máfán lái ${q.pinyin} ${mw.pinyin} ${item.pinyin}, xièxie!`,
    zhuyin: `ㄇㄚˊ ㄈㄢˊ ㄌㄞˊ ${q.zhuyin} ${mw.zhuyin} ${item.zhuyin}，ㄒㄧㄝˋ ㄒㄧㄝ˙！`,
    vi: `Phiền lấy giúp ${qty} ${mw.vi} ${item.meaning_vi.toLowerCase()}, cảm ơn!`,
  };
}
