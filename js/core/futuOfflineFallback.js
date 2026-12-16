// js/core/futuOfflineFallback.js — Zero-API deterministic fallback engine for 福兔 AI Agent
import { CATEGORY_MAP } from '../data/categories.js';
import {
  checkStageEligibility,
  DAILY_EVENT_MAP,
  getStageMeta,
  getTotalTocflVocabCount,
} from '../data/narrative.js';
import { findBreakdownByHanzi, ITEM_RADICALS } from '../data/radicals.js';
import {
  DAY1_STARTER_IDS,
  getClearanceWholesalePrice,
  VOCAB_MAP,
  VOCABULARY,
} from '../data/vocabulary.js';
import { formatNTD } from './format.js';

export const FUTU_MAX_NEW_ITEMS_PER_DAY = 5;

function isClearanceForState(itemId, state) {
  return (
    (state?.day ?? 1) >= 2 &&
    Array.isArray(state?.yesterdayLeftoverIds) &&
    state.yesterdayLeftoverIds.includes(itemId)
  );
}

export function getSortedWeakWords(state, limit = 6) {
  const learned = state?.learnedWords || {};
  const list = Object.values(learned)
    .map((wm) => {
      const item = VOCAB_MAP[wm.itemId];
      if (!item) return null;
      const enc = Math.max(1, Number(wm.encounters) || 1);
      const corr = Math.max(0, Number(wm.correctCount) || 0);
      const accuracy = Math.min(1, Math.round((corr / enc) * 100) / 100);
      const isWeak = wm.tier === 'seen' || accuracy < 0.65;
      return {
        id: item.id,
        zh: item.hanzi,
        pinyin: item.pinyin,
        zhuyin: item.zhuyin,
        meaning_vi: item.meaning_vi,
        accuracy,
        tier: wm.tier || 'seen',
        isWeak,
      };
    })
    .filter(Boolean)
    .sort((a, b) => Number(b.isWeak) - Number(a.isWeak) || a.accuracy - b.accuracy || a.id.localeCompare(b.id));

  return list.slice(0, limit);
}

export function detectFutuIntent(prompt = '', explicitIntent = '') {
  const allowed = new Set([
    'propose_restock_cart',
    'explain_word_taiwan',
    'generate_weak_word_drill',
    'analyze_daily_ledger',
  ]);
  if (allowed.has(explicitIntent)) return explicitIntent;

  const text = String(prompt || '').trim().toLowerCase();
  if (!text) return 'propose_restock_cart';

  if (/giỏ|nhập hàng|chợ|bổ sung|thanh lý|清倉|進貨|批發|tối ưu lãi|restock|cart/.test(text)) {
    return 'propose_restock_cart';
  }
  if (/đố|quiz|trắc nghiệm|kiểm tra|drill|ôn nhanh|3 từ|luyện/.test(text)) {
    return 'generate_weak_word_drill';
  }
  if (/sổ|chấm điểm|lãi|lỗ|doanh thu|giá vốn|cogs|kpi|nâng cấp|帳本|利潤|ledger/.test(text)) {
    return 'analyze_daily_ledger';
  }
  if (/giải thích|bộ thủ|nghĩa|từ |chữ |phát âm|đài loan|taiwan|explain|radical|nhầm|hay sai/.test(text)) {
    return 'explain_word_taiwan';
  }

  // If prompt contains any known Hanzi word or Vietnamese item name, explain that word
  for (const item of VOCABULARY) {
    if (text.includes(item.hanzi.toLowerCase()) || text.includes(item.meaning_vi.toLowerCase())) {
      return 'explain_word_taiwan';
    }
  }

  return 'explain_word_taiwan';
}

function findTargetWordFromPrompt(prompt = '', state = {}) {
  const raw = String(prompt || '').trim();
  const lower = raw.toLowerCase();

  if (raw) {
    const exactMatch = VOCABULARY.find(
      (item) => raw.includes(item.hanzi) || (item.meaning_vi && lower.includes(item.meaning_vi.toLowerCase()))
    );
    if (exactMatch) return exactMatch;
  }

  const weak = getSortedWeakWords(state, 1);
  if (weak.length > 0 && VOCAB_MAP[weak[0].id]) {
    return VOCAB_MAP[weak[0].id];
  }

  const unlockedSet = new Set(state?.unlockedCategories || ['fruits', 'drinks']);
  const starter =
    DAY1_STARTER_IDS.map((id) => VOCAB_MAP[id]).find((it) => it && unlockedSet.has(it.category)) ||
    VOCABULARY.find((it) => unlockedSet.has(it.category)) ||
    VOCABULARY[0];

  return starter;
}

function buildOfflineRestockProposal(state) {
  const money = Math.max(0, Math.floor(Number(state?.money) || 0));
  if (state?.hasRestockedToday) {
    return {
      mood: 'happy',
      reply_vi:
        'Hôm nay bạn đã hoàn tất nhập hàng tại 批發市場 rồi! Hãy mở tiệm bán hết hàng trên kệ để tối ưu dòng tiền NT$ nhé.',
      study_cards: [],
      tool_proposal: {
        type: 'propose_restock_cart',
        blocked: true,
        reason_vi: 'Mỗi ngày chỉ nhập hàng tại 批發市場 1 lần (已進貨).',
        items: [],
        totalCost: 0,
      },
      quick_replies: ['Chấm điểm sổ hôm nay', 'Đố nhanh 3 từ hay nhầm'],
    };
  }

  const unlockedSet = new Set(state?.unlockedCategories || ['fruits', 'drinks']);
  const learnedMap = state?.learnedWords || {};
  const inventory = state?.inventory || {};
  const pangVip = (state?.npcAffinities?.pang_laoban ?? 0) >= 60;
  const vipMult = pangVip ? 0.9 : 1;
  const boostedCategory =
    state?.liveNews?.articles?.[0]?.demandCategoryId ||
    DAILY_EVENT_MAP[state?.activeDailyEventId]?.boostedCategory ||
    '';

  let budget = money;
  const proposedItems = [];
  const pickedIds = new Set();

  const effectiveUnitCost = (item) => {
    const base = getClearanceWholesalePrice(item.buy_price, isClearanceForState(item.id, state));
    return Math.max(1, Math.round(base * vipMult));
  };

  // Priority 1: Yesterday leftover -30% 清倉 clearance items (unlocked)
  const clearanceCandidates = VOCABULARY.filter(
    (it) => unlockedSet.has(it.category) && isClearanceForState(it.id, state)
  ).sort((a, b) => (b.sell_price - effectiveUnitCost(b)) - (a.sell_price - effectiveUnitCost(a)));

  for (const item of clearanceCandidates) {
    if (proposedItems.length >= 8) break;
    const unitCost = effectiveUnitCost(item);
    const curStock = inventory[item.id] ?? 0;
    const targetAdd = Math.max(1, Math.min(3, 5 - curStock));
    const qty = Math.min(targetAdd, Math.floor(budget / unitCost));
    if (qty > 0) {
      proposedItems.push({ id: item.id, qty });
      pickedIds.add(item.id);
      budget -= qty * unitCost;
    }
  }

  // Priority 2: Out-of-stock or low-stock learned items sorted by boosted category & margin
  const learnedCandidates = Object.keys(learnedMap)
    .map((id) => VOCAB_MAP[id])
    .filter((it) => it && unlockedSet.has(it.category) && !pickedIds.has(it.id))
    .sort((a, b) => {
      const sa = inventory[a.id] ?? 0;
      const sb = inventory[b.id] ?? 0;
      if ((sa === 0) !== (sb === 0)) return sa === 0 ? -1 : 1;
      const ba = a.category === boostedCategory ? 1 : 0;
      const bb = b.category === boostedCategory ? 1 : 0;
      if (ba !== bb) return bb - ba;
      return (b.sell_price - b.buy_price) / b.buy_price - (a.sell_price - a.buy_price) / a.buy_price;
    });

  for (const item of learnedCandidates) {
    if (proposedItems.length >= 8) break;
    const curStock = inventory[item.id] ?? 0;
    if (curStock >= 4) continue;
    const unitCost = effectiveUnitCost(item);
    const targetAdd = curStock === 0 ? 3 : 2;
    const qty = Math.min(targetAdd, Math.floor(budget / unitCost));
    if (qty > 0) {
      proposedItems.push({ id: item.id, qty });
      pickedIds.add(item.id);
      budget -= qty * unitCost;
    }
  }

  // Priority 3: Up to 5 new unlearned unlocked items (prioritizing boosted category & healthy margin)
  const newCandidates = VOCABULARY.filter(
    (it) => unlockedSet.has(it.category) && !learnedMap[it.id] && !pickedIds.has(it.id)
  ).sort((a, b) => {
    const ba = a.category === boostedCategory ? 1 : 0;
    const bb = b.category === boostedCategory ? 1 : 0;
    if (ba !== bb) return bb - ba;
    const ma = (a.sell_price - a.buy_price) / Math.max(1, a.buy_price);
    const mb = (b.sell_price - b.buy_price) / Math.max(1, b.buy_price);
    if (Math.abs(mb - ma) > 0.02) return mb - ma;
    return a.buy_price - b.buy_price;
  });

  let newAdded = 0;
  for (const item of newCandidates) {
    if (newAdded >= FUTU_MAX_NEW_ITEMS_PER_DAY) break;
    const unitCost = effectiveUnitCost(item);
    const desiredQty = money >= 600 ? 2 : 1;
    const qty = Math.min(desiredQty, Math.floor(budget / unitCost));
    if (qty > 0) {
      proposedItems.push({ id: item.id, qty });
      pickedIds.add(item.id);
      budget -= qty * unitCost;
      newAdded += 1;
    }
  }

  const totalCost = money - budget;
  const clearancePicked = proposedItems.filter((p) => isClearanceForState(p.id, state)).length;
  const boostedName = CATEGORY_MAP[boostedCategory]?.hanzi;

  const replyVi =
    proposedItems.length === 0
      ? `Hiện vốn đang là ${formatNTD(money)}, chưa đủ nhập thêm hàng mới. Hãy nhận lì xì khởi nghiệp hoặc bán hàng có sẵn trên kệ để xoay vòng vốn nhé!`
      : `Phúc Thỏ đã lọc giỏ tối ưu theo vốn ${formatNTD(money)}: ${
          clearancePicked > 0 ? `ưu tiên ${clearancePicked} món -30% 清倉, ` : ''
        }${newAdded > 0 ? `thêm ${newAdded} món mới (≤5/ngày)` : 'tập trung bổ sung hàng bán chạy'}${
          boostedName ? ` và đón sóng nhu cầu ${boostedName}` : ''
        }. Tổng dự kiến ${formatNTD(totalCost)} — bấm "Điền sẵn vào giỏ" để kiểm tra trước khi thanh toán!`;

  const cards = proposedItems.slice(0, 2).map((p) => {
    const it = VOCAB_MAP[p.id];
    return {
      id: it.id,
      zh: it.hanzi,
      pinyin: it.pinyin,
      zhuyin: it.zhuyin,
      meaning_vi: it.meaning_vi,
      taiwan_note: isClearanceForState(it.id, state)
        ? 'Đang xả kho -30% 清倉 từ hôm qua — biên lợi nhuận cực tốt!'
        : `Giá nhập ${formatNTD(it.buy_price)} → Bán ${formatNTD(it.sell_price)} (lãi ${formatNTD(it.sell_price - it.buy_price)}/món).`,
    };
  });

  return {
    mood: proposedItems.length > 0 ? 'cheering' : 'reading',
    reply_vi: replyVi,
    study_cards: cards,
    tool_proposal: {
      type: 'propose_restock_cart',
      items: proposedItems,
      totalCost,
    },
    quick_replies: ['Giải thích từ hay sai nhất', 'Chấm điểm sổ hôm nay'],
  };
}

function buildOfflineExplainWord(prompt, state) {
  const target = findTargetWordFromPrompt(prompt, state);
  const radicalInfo = ITEM_RADICALS[target.id] || findBreakdownByHanzi(target.hanzi, VOCABULARY);
  const radicals = radicalInfo?.radicals || target.radicals || [];
  const mnemonic = radicalInfo?.mnemonic_vi || target.mnemonic_vi || target.meaning_vi;
  const sample = target.sample_sentences?.[0];
  const mw = target.measure_word || '個';

  const taiwanNote = sample
    ? `Ở Đài Loan hay dùng lượng từ 「${mw}」. Ví dụ: 「${sample.hanzi}」 (${sample.vi}).`
    : `Ở Đài Loan thường gọi bằng lượng từ 「${mw}」 khi mua tại 雜貨店 và báo giá theo đơn vị 塊 (NT$).`;

  const weakInfo = state?.learnedWords?.[target.id];
  const accSuffix = weakInfo
    ? ` Độ chính xác hiện tại: ${Math.round(((weakInfo.correctCount || 0) / Math.max(1, weakInfo.encounters || 1)) * 100)}%.`
    : ' Đây là từ Phồn thể thiết yếu ở Đài Loan!';

  return {
    mood: 'reading',
    reply_vi: `Cùng Phúc Thỏ mổ xẻ từ 「${target.hanzi}」 (${target.meaning_vi}) nhé! Mẹo nhớ bộ thủ: ${mnemonic}${accSuffix}`,
    study_cards: [
      {
        id: target.id,
        zh: target.hanzi,
        pinyin: target.pinyin,
        zhuyin: target.zhuyin,
        meaning_vi: target.meaning_vi,
        radicals,
        mnemonic_vi: mnemonic,
        taiwan_note: taiwanNote,
      },
    ],
    tool_proposal: {
      type: 'explain_word_taiwan',
      itemId: target.id,
      zh: target.hanzi,
      pinyin: target.pinyin,
      zhuyin: target.zhuyin,
      meaning_vi: target.meaning_vi,
      radicals,
      mnemonic_vi: mnemonic,
      taiwan_note_vi: taiwanNote,
      ttsText: sample?.hanzi || target.hanzi,
    },
    quick_replies: ['Đố nhanh 3 từ hay nhầm', 'Gợi ý giỏ hàng tối ưu lãi'],
  };
}

function buildOfflineWeakWordDrill(state) {
  const weakWords = getSortedWeakWords(state, 6);
  const unlockedSet = new Set(state?.unlockedCategories || ['fruits', 'drinks']);

  let pool = weakWords.map((w) => VOCAB_MAP[w.id]).filter(Boolean);
  if (pool.length < 3) {
    const starterPool = DAY1_STARTER_IDS.map((id) => VOCAB_MAP[id]).filter(Boolean);
    const unlockedPool = VOCABULARY.filter((v) => unlockedSet.has(v.category));
    for (const candidate of [...starterPool, ...unlockedPool]) {
      if (pool.length >= 3) break;
      if (!pool.some((p) => p.id === candidate.id)) {
        pool.push(candidate);
      }
    }
  }

  const picked = pool.slice(0, 3);
  const questions = picked.map((target, idx) => {
    const distractors = VOCABULARY.filter((v) => v.id !== target.id && v.meaning_vi !== target.meaning_vi)
      .sort((a, b) => {
        const sameCatA = a.category === target.category ? 0 : 1;
        const sameCatB = b.category === target.category ? 0 : 1;
        return sameCatA - sameCatB || a.id.localeCompare(b.id);
      })
      .slice(0, 3);

    // Deterministic rotation so correct answer isn't always option A
    const combined = [target, ...distractors];
    const shift = idx % combined.length;
    const rotated = [...combined.slice(shift), ...combined.slice(0, shift)];

    return {
      itemId: target.id,
      zh: target.hanzi,
      pinyin: target.pinyin,
      zhuyin: target.zhuyin,
      prompt_vi: `Chữ Phồn thể 「${target.hanzi}」 có nghĩa là gì?`,
      options: rotated.map((opt) => ({
        id: opt.id,
        label: opt.meaning_vi,
      })),
      correctOptionId: target.id,
      explanation_vi: `${target.hanzi} (${target.pinyin} · ${target.zhuyin}) = ${target.meaning_vi}.`,
    };
  });

  const hasWeak = weakWords.length > 0;
  return {
    mood: 'cheering',
    reply_vi: hasWeak
      ? `Phúc Thỏ đã soạn nhanh 3 câu trắc nghiệm từ nhóm SRS hay nhầm nhất của bạn! Làm ngay để củng cố độ chính xác nhé (không ảnh hưởng tiền hay chỉ số gian lận).`
      : `Bạn chưa nhập hàng ngày đầu nên Phúc Thỏ tặng 3 câu khởi động làm quen chữ Phồn thể Đài Loan (Pre-A1) nè!`,
    study_cards: [],
    tool_proposal: {
      type: 'generate_weak_word_drill',
      questions,
    },
    quick_replies: ['Giải thích từ hay sai nhất', 'Gợi ý giỏ hàng tối ưu lãi'],
  };
}

function buildOfflineDailyLedgerAnalysis(state) {
  const report = state?.todayReport || null;
  const stageMeta = getStageMeta(state?.storeTier ?? 1);
  const elig = checkStageEligibility(state || {});
  const totalWords = getTotalTocflVocabCount(state || {});
  const repTarget = stageMeta.targetRep ?? stageMeta.repGoal ?? 700;
  const moneyTarget = stageMeta.targetMoney ?? stageMeta.moneyGoal ?? 2000;
  const wordsTarget = stageMeta.targetWords ?? stageMeta.wordsGoal ?? 150;

  const leftoverIds =
    report?.leftoverItemIds ||
    (Array.isArray(state?.yesterdayLeftoverIds) && state.yesterdayLeftoverIds.length > 0
      ? state.yesterdayLeftoverIds
      : Object.entries(state?.inventory || {})
          .filter(([, qty]) => qty > 0)
          .map(([id]) => id));

  let point1;
  if (report) {
    const tips = (report.tips || 0) + (report.loyalBonus || 0);
    const revenue = report.revenue || 0;
    const cogs = report.cogs || 0;
    const netProfit = revenue + tips - cogs;
    const marginPct = revenue > 0 ? Math.round(((revenue - cogs) / revenue) * 100) : 0;
    point1 = {
      title: '1. Doanh thu & Giá vốn (COGS)',
      badge: `${netProfit >= 0 ? '+' : '-'}${formatNTD(Math.abs(netProfit))} · Biên ${marginPct}%`,
      detail_vi: `Bán thu ${formatNTD(revenue)} + Tip ${formatNTD(tips)}, giá vốn hàng đã bán ${formatNTD(cogs)}. ${
        (report.walkaways || 0) > 0
          ? `Có ${report.walkaways} khách bỏ đi — nhớ bấm 「賣完了」 kịp khi hết kệ nhé.`
          : 'Phục vụ mượt mà, không để khách bỏ đi!'
      }`,
    };
  } else {
    point1 = {
      title: '1. Tình hình dòng tiền hiện tại',
      badge: formatNTD(state?.money ?? 0),
      detail_vi: `Hôm nay (第${state?.day ?? 1}天) chưa chốt 今日帳本. Nhớ giữ biên lợi nhuận 45%–70% và tận dụng Tip tại 收銀台 khi trả lời đúng giá 塊!`,
    };
  }

  const sampleLeftovers = leftoverIds
    .slice(0, 3)
    .map((id) => VOCAB_MAP[id]?.hanzi)
    .filter(Boolean)
    .join('、');

  const point2 = {
    title: '2. Tồn kho & Chiến lược -30% 清倉',
    badge: `${leftoverIds.length} món còn kệ`,
    detail_vi:
      leftoverIds.length > 0
        ? `Còn ${leftoverIds.length} mặt hàng trên kệ${sampleLeftovers ? ` (${sampleLeftovers}...)` : ''} — hàng tồn giữ nguyên sang ngày mai không bị lỗ và sẽ có ưu đãi nhập bù -30% 清倉!`
        : 'Kệ hàng đang trống — sang 批發市場 nhập 3–5 món bán chạy để sẵn sàng đón khách nhé.',
  };

  const missingRep = Math.max(0, repTarget - (state?.reputation ?? 0));
  const missingMoney = Math.max(0, moneyTarget - (state?.money ?? 0));
  const missingWords = Math.max(0, wordsTarget - totalWords);
  const nextLabel = elig.nextStage ? `${elig.nextStage.badgeLabel} ${elig.nextStage.storeTypeHanzi}` : 'GĐ9 Đỉnh cao';

  const point3 = {
    title: `3. Tiến độ KPI lên ${nextLabel}`,
    badge: elig.canUpgrade ? 'Đủ điều kiện!' : `${stageMeta.badgeLabel} → ${elig.nextStage?.badgeLabel || 'MAX'}`,
    detail_vi: elig.isMaxStage
      ? 'Chúc mừng bạn đã chạm đỉnh GĐ9 九五至尊 · 文化帝國!'
      : elig.canUpgrade
        ? `Tuyệt vời! Bạn đã đạt 100% chỉ tiêu ${stageMeta.badgeLabel} — sẵn sàng khai trương ${nextLabel}!`
        : `Còn thiếu: ${missingRep} Uy tín, ${formatNTD(missingMoney)} vốn, và ${missingWords} từ TOCFL (3 tầng) để mở ${nextLabel}.`,
  };

  return {
    mood: elig.canUpgrade ? 'cheering' : 'reading',
    reply_vi: report
      ? `Phúc Thỏ đã chấm xong sổ Ngày ${report.day}! Xem nhanh 3 điểm trọng tâm về COGS, tồn kho và KPI lên ${nextLabel} bên dưới nhé.`
      : `Phúc Thỏ tóm tắt nhanh tình hình tài chính Ngày ${state?.day ?? 1} và lộ trình lên ${nextLabel} cho bạn nè!`,
    study_cards: [],
    tool_proposal: {
      type: 'analyze_daily_ledger',
      points: [point1, point2, point3],
    },
    quick_replies: ['Gợi ý giỏ hàng tối ưu lãi', 'Đố nhanh 3 từ hay nhầm'],
  };
}

export function buildFutuOfflineResponse({ prompt = '', intent = '', state = {} } = {}) {
  const resolvedIntent = detectFutuIntent(prompt, intent);
  if (resolvedIntent === 'propose_restock_cart') {
    return buildOfflineRestockProposal(state);
  }
  if (resolvedIntent === 'generate_weak_word_drill') {
    return buildOfflineWeakWordDrill(state);
  }
  if (resolvedIntent === 'analyze_daily_ledger') {
    return buildOfflineDailyLedgerAnalysis(state);
  }
  return buildOfflineExplainWord(prompt, state);
}
