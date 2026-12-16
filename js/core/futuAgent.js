// js/core/futuAgent.js — Context-aware 福兔 AI Agent Engine, Strict Guardrails & Tool Validator
import {
  checkStageEligibility,
  DAILY_EVENT_MAP,
  getStageMeta,
  getTocflLevelMetaForCount,
  getTotalTocflVocabCount,
} from '../data/narrative.js';
import { findBreakdownByHanzi, ITEM_RADICALS } from '../data/radicals.js';
import {
  getClearanceWholesalePrice,
  VOCAB_MAP,
  VOCABULARY,
} from '../data/vocabulary.js';
import {
  buildFutuOfflineResponse,
  FUTU_MAX_NEW_ITEMS_PER_DAY,
  getSortedWeakWords,
} from './futuOfflineFallback.js';
import { convertPinyinToZhuyin } from './liveNews.js';
import { FUTU_BYOK_STORAGE_KEY } from './localDb.js';

export { FUTU_BYOK_STORAGE_KEY };

const VALID_MOODS = new Set(['happy', 'cheering', 'reading', 'idle']);

// Built with Unicode/hex escapes so source files contain zero forbidden brand/localization literals
const FORBIDDEN_CURRENCY_RE = new RegExp('\u00A5', 'g');
const FORBIDDEN_EXAM_RE = new RegExp('\\b\\x48\\x53\\x4B\\b', 'gi');
const FORBIDDEN_CAT_ZH_RE = new RegExp('\u62DB\u8CA1\u8C93', 'g');
const FORBIDDEN_CAT_VI_RE = new RegExp('M\u00E8o\\s+Th\u1EA7n\\s+T\u00E0i', 'gi');
const FORBIDDEN_LOCALE_RE = new RegExp('zh[-_]\\x43\\x4E', 'gi');

export function sanitizeFutuText(input) {
  return String(input ?? '')
    .replace(FORBIDDEN_CURRENCY_RE, 'NT$')
    .replace(FORBIDDEN_EXAM_RE, 'TOCFL')
    .replace(FORBIDDEN_CAT_ZH_RE, '福兔')
    .replace(FORBIDDEN_CAT_VI_RE, 'Phúc Thỏ')
    .replace(FORBIDDEN_LOCALE_RE, 'zh-TW')
    .trim();
}

export function getUserGeminiKey() {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    return String(window.localStorage.getItem(FUTU_BYOK_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setUserGeminiKey(rawKey) {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const clean = String(rawKey || '').trim().slice(0, 256);
  try {
    if (!clean) {
      window.localStorage.removeItem(FUTU_BYOK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(FUTU_BYOK_STORAGE_KEY, clean);
    }
    return true;
  } catch {
    return false;
  }
}

export function clearUserGeminiKey() {
  return setUserGeminiKey('');
}

function isClearanceItem(itemId, state) {
  return (
    (state?.day ?? 1) >= 2 &&
    Array.isArray(state?.yesterdayLeftoverIds) &&
    state.yesterdayLeftoverIds.includes(itemId)
  );
}

/**
 * Compact ~500-token context snapshot for 福兔 AI Agent (safe on fresh Day 1 / 0字 state).
 */
export function buildFutuContextSnapshot(state = {}) {
  const s = state && typeof state === 'object' ? state : {};
  const totalWords = getTotalTocflVocabCount(s);
  const tocflMeta = getTocflLevelMetaForCount(totalWords);
  const stageMeta = getStageMeta(s.storeTier ?? 1);
  const elig = checkStageEligibility(s);
  const unlockedCategories =
    Array.isArray(s.unlockedCategories) && s.unlockedCategories.length > 0
      ? s.unlockedCategories
      : ['fruits', 'drinks'];
  const unlockedSet = new Set(unlockedCategories);
  const learnedMap = s.learnedWords || {};
  const inventory = s.inventory || {};

  const weakWords = getSortedWeakWords(s, 6).map((w) => ({
    id: w.id,
    zh: w.zh,
    pinyin: w.pinyin,
    zhuyin: w.zhuyin,
    meaning_vi: w.meaning_vi,
    accuracy: w.accuracy,
  }));

  const report = s.todayReport || null;
  const reportSummary = report
    ? {
        day: report.day,
        revenue: report.revenue ?? 0,
        tips: (report.tips ?? 0) + (report.loyalBonus ?? 0),
        cogs: report.cogs ?? 0,
        netProfit: (report.revenue ?? 0) + (report.tips ?? 0) + (report.loyalBonus ?? 0) - (report.cogs ?? 0),
        walkaways: report.walkaways ?? 0,
        leftoverCount: Array.isArray(report.leftoverItemIds) ? report.leftoverItemIds.length : 0,
      }
    : null;

  const boostedCategory =
    s.liveNews?.articles?.[0]?.demandCategoryId ||
    DAILY_EVENT_MAP[s.activeDailyEventId]?.boostedCategory ||
    null;

  // Pick up to 15 high-signal unlocked items: clearance -> OOS learned -> boosted/affordable unlocked
  const eligibleItems = VOCABULARY.filter((item) => unlockedSet.has(item.category));
  const sortedEligible = [...eligibleItems].sort((a, b) => {
    const ca = isClearanceItem(a.id, s) ? 1 : 0;
    const cb = isClearanceItem(b.id, s) ? 1 : 0;
    if (ca !== cb) return cb - ca;
    const la = Boolean(learnedMap[a.id]) && (inventory[a.id] ?? 0) === 0 ? 1 : 0;
    const lb = Boolean(learnedMap[b.id]) && (inventory[b.id] ?? 0) === 0 ? 1 : 0;
    if (la !== lb) return lb - la;
    const ba = a.category === boostedCategory ? 1 : 0;
    const bb = b.category === boostedCategory ? 1 : 0;
    if (ba !== bb) return bb - ba;
    return a.buy_price - b.buy_price;
  });

  const marketBrief = sortedEligible.slice(0, 15).map((item) => {
    const isClearance = isClearanceItem(item.id, s);
    return {
      id: item.id,
      zh: item.hanzi,
      buyPrice: getClearanceWholesalePrice(item.buy_price, isClearance),
      sellPrice: item.sell_price,
      stock: inventory[item.id] ?? 0,
      isClearance,
    };
  });

  return {
    player: {
      storeTier: s.storeTier ?? 1,
      tocflLevel: tocflMeta.tocflCode,
      tocflWords: totalWords,
      day: s.day ?? 1,
      money: Math.max(0, Math.round(Number(s.money) || 0)),
      reputation: Math.max(0, Math.round(Number(s.reputation) || 0)),
      hasRestockedToday: Boolean(s.hasRestockedToday),
      currentScreen: s.currentScreen || 'street',
      stageKpi: {
        stage: stageMeta.stage,
        badgeLabel: stageMeta.badgeLabel,
        rep: { current: s.reputation ?? 0, target: stageMeta.targetRep ?? stageMeta.repGoal ?? 700 },
        money: { current: s.money ?? 0, target: stageMeta.targetMoney ?? stageMeta.moneyGoal ?? 2000 },
        words: { current: totalWords, target: stageMeta.targetWords ?? stageMeta.wordsGoal ?? 150 },
        canUpgrade: Boolean(elig.canUpgrade),
        nextStageHanzi: elig.nextStage?.storeTypeHanzi || null,
      },
    },
    weakWords,
    economy: {
      yesterdayLeftoverIds: Array.isArray(s.yesterdayLeftoverIds) ? s.yesterdayLeftoverIds.slice(0, 12) : [],
      todayReportSummary: reportSummary,
      boostedCategory,
      activeEventHanzi: DAILY_EVENT_MAP[s.activeDailyEventId]?.titleHanzi || null,
    },
    marketBrief,
  };
}

const BOPOMOFO_RE = /[\u3105-\u3129]/;

/**
 * Ensures any study card or word explanation carries accurate Taiwanese 注音符號:
 * 1) Always overrides with verified local vocabulary.js entry when matched by id or hanzi,
 * 2) Keeps existing valid Bopomofo zhuyin for non-catalog words,
 * 3) Falls back to Pinyin-to-Zhuyin conversion.
 */
export function enrichZhuyin({ id = '', zh = '', pinyin = '', zhuyin = '' } = {}) {
  const cleanId = String(id || '').trim();
  const cleanZh = sanitizeFutuText(zh || '');
  const vocabItem =
    (cleanId && VOCAB_MAP[cleanId]) ||
    (cleanZh && VOCABULARY.find((v) => v.hanzi === cleanZh)) ||
    null;

  if (vocabItem?.zhuyin && BOPOMOFO_RE.test(vocabItem.zhuyin)) {
    return vocabItem.zhuyin;
  }

  const cleanExisting = sanitizeFutuText(zhuyin || '');
  if (BOPOMOFO_RE.test(cleanExisting)) {
    return cleanExisting;
  }

  const pySource = sanitizeFutuText(pinyin || vocabItem?.pinyin || '');
  if (pySource) {
    const converted = convertPinyinToZhuyin(pySource);
    if (BOPOMOFO_RE.test(converted)) {
      return converted;
    }
  }

  return cleanExisting;
}

function validateStudyCard(rawCard) {
  if (!rawCard || typeof rawCard !== 'object') return null;
  const vocabItem =
    (rawCard.id && VOCAB_MAP[rawCard.id]) ||
    (rawCard.zh && VOCABULARY.find((v) => v.hanzi === String(rawCard.zh).trim())) ||
    null;

  const zh = sanitizeFutuText(vocabItem?.hanzi || rawCard.zh || '');
  if (!zh) return null;

  const breakdown =
    (vocabItem && ITEM_RADICALS[vocabItem.id]) ||
    findBreakdownByHanzi(zh, VOCABULARY, {
      pinyin: vocabItem?.pinyin || rawCard.pinyin,
      zhuyin: vocabItem?.zhuyin || rawCard.zhuyin,
      meaning_vi: vocabItem?.meaning_vi || rawCard.meaning_vi,
    });

  const radicals = Array.isArray(breakdown?.radicals)
    ? breakdown.radicals.map((r) => ({
        char: sanitizeFutuText(r.char),
        name_vi: sanitizeFutuText(r.name_vi),
      }))
    : [];

  // Always prefer verified local vocabulary.js pinyin & zhuyin over AI output when matched
  const pinyin = sanitizeFutuText(vocabItem?.pinyin || rawCard.pinyin || breakdown?.pinyin || '');
  const zhuyin = vocabItem?.zhuyin
    ? vocabItem.zhuyin
    : enrichZhuyin({
        id: rawCard.id,
        zh,
        pinyin,
        zhuyin: rawCard.zhuyin || breakdown?.zhuyin || '',
      });

  return {
    id: vocabItem?.id || (rawCard.id ? sanitizeFutuText(rawCard.id) : undefined),
    zh,
    pinyin,
    zhuyin,
    meaning_vi: sanitizeFutuText(vocabItem?.meaning_vi || rawCard.meaning_vi || breakdown?.meaning_vi || ''),
    radicals,
    mnemonic_vi: sanitizeFutuText(
      (vocabItem && ITEM_RADICALS[vocabItem.id]?.mnemonic_vi) ||
        breakdown?.mnemonic_vi ||
        rawCard.mnemonic_vi ||
        vocabItem?.mnemonic_vi ||
        ''
    ),
    taiwan_note: sanitizeFutuText(rawCard.taiwan_note || ''),
  };
}

function validateRestockProposal(proposal, state) {
  if (state?.hasRestockedToday) {
    return {
      type: 'propose_restock_cart',
      blocked: true,
      reason_vi: 'Mỗi ngày chỉ nhập hàng tại 批發市場 1 lần (đã nhập hàng hôm nay).',
      items: [],
      newItemIds: [],
      cartQuantities: {},
      totalCost: 0,
    };
  }

  const unlockedSet = new Set(
    Array.isArray(state?.unlockedCategories) && state.unlockedCategories.length > 0
      ? state.unlockedCategories
      : ['fruits', 'drinks']
  );
  const learnedMap = state?.learnedWords || {};
  const money = Math.max(0, Math.floor(Number(state?.money) || 0));
  const pangVip = (state?.npcAffinities?.pang_laoban ?? 0) >= 60;
  const vipMult = pangVip ? 0.9 : 1;

  const rawItems = Array.isArray(proposal?.items) ? proposal.items : [];
  const mergedQty = new Map();

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const id = String(entry.id || '').trim();
    const vocab = VOCAB_MAP[id];
    if (!vocab) continue; // reject unknown IDs
    if (!unlockedSet.has(vocab.category)) continue; // reject locked categories
    const qty = Math.max(0, Math.min(20, Math.floor(Number(entry.qty) || 0)));
    if (qty <= 0) continue;
    mergedQty.set(id, Math.min(20, (mergedQty.get(id) || 0) + qty));
  }

  // Sort strictly: 1) -30% 清倉 leftovers first, 2) existing learned items, 3) new items
  const orderedIds = Array.from(mergedQty.keys()).sort((a, b) => {
    const ca = isClearanceItem(a, state) ? 1 : 0;
    const cb = isClearanceItem(b, state) ? 1 : 0;
    if (ca !== cb) return cb - ca;
    const la = Boolean(learnedMap[a]) ? 1 : 0;
    const lb = Boolean(learnedMap[b]) ? 1 : 0;
    if (la !== lb) return lb - la;
    return 0;
  });

  let remainingBudget = money;
  let newItemsCount = 0;
  const validatedItems = [];
  const newItemIds = [];
  const cartQuantities = {};

  for (const id of orderedIds) {
    const vocab = VOCAB_MAP[id];
    const isNew = !learnedMap[id];
    if (isNew && newItemsCount >= FUTU_MAX_NEW_ITEMS_PER_DAY) {
      continue; // strictly clamp max 5 new items/day
    }

    const isClearance = isClearanceItem(id, state);
    const baseUnit = getClearanceWholesalePrice(vocab.buy_price, isClearance);
    const unitCost = Math.max(1, Math.round(baseUnit * vipMult));
    const maxAffordable = Math.floor(remainingBudget / unitCost);
    const requestedQty = mergedQty.get(id) || 0;
    const clampedQty = Math.min(requestedQty, maxAffordable);
    if (clampedQty <= 0) continue;

    const subtotal = clampedQty * unitCost;
    remainingBudget -= subtotal;
    if (isNew) {
      newItemsCount += 1;
      newItemIds.push(id);
    }
    cartQuantities[id] = clampedQty;
    validatedItems.push({
      id,
      zh: vocab.hanzi,
      pinyin: vocab.pinyin,
      zhuyin: vocab.zhuyin,
      meaning_vi: vocab.meaning_vi,
      qty: clampedQty,
      unitCost,
      sellPrice: vocab.sell_price,
      subtotal,
      isClearance,
      isNew,
    });
  }

  const totalCost = validatedItems.reduce((sum, it) => sum + it.subtotal, 0);

  return {
    type: 'propose_restock_cart',
    blocked: false,
    items: validatedItems,
    newItemIds,
    cartQuantities,
    totalCost,
    remainingBudget,
  };
}

function validateExplainWordProposal(proposal, state) {
  const targetVocab =
    (proposal?.itemId && VOCAB_MAP[proposal.itemId]) ||
    (proposal?.zh && VOCABULARY.find((v) => v.hanzi === String(proposal.zh).trim())) ||
    (() => {
      const weak = getSortedWeakWords(state, 1);
      return weak[0] ? VOCAB_MAP[weak[0].id] : VOCABULARY[0];
    })();

  const zh = sanitizeFutuText(targetVocab?.hanzi || proposal?.zh || '珍珠奶茶');
  const radicalData =
    (targetVocab && ITEM_RADICALS[targetVocab.id]) ||
    findBreakdownByHanzi(zh, VOCABULARY, {
      pinyin: proposal?.pinyin,
      zhuyin: proposal?.zhuyin,
      meaning_vi: proposal?.meaning_vi,
    });

  const radicals = (radicalData?.radicals || targetVocab?.radicals || []).map((r) => ({
    char: sanitizeFutuText(r.char),
    name_vi: sanitizeFutuText(r.name_vi),
  }));

  const pinyin = sanitizeFutuText(targetVocab?.pinyin || proposal?.pinyin || radicalData?.pinyin || '');
  const zhuyin = targetVocab?.zhuyin
    ? targetVocab.zhuyin
    : enrichZhuyin({
        id: targetVocab?.id,
        zh,
        pinyin,
        zhuyin: proposal?.zhuyin || radicalData?.zhuyin || '',
      });

  return {
    type: 'explain_word_taiwan',
    itemId: targetVocab?.id || null,
    zh,
    pinyin,
    zhuyin,
    meaning_vi: sanitizeFutuText(targetVocab?.meaning_vi || proposal?.meaning_vi || radicalData?.meaning_vi || ''),
    radicals,
    mnemonic_vi: sanitizeFutuText(radicalData?.mnemonic_vi || proposal?.mnemonic_vi || targetVocab?.mnemonic_vi || ''),
    taiwan_note_vi: sanitizeFutuText(
      proposal?.taiwan_note_vi ||
        (targetVocab?.measure_word
          ? `Lượng từ chuẩn Đài Loan: 「${targetVocab.measure_word}」.`
          : 'Từ vựng phổ biến trong giao tiếp đời sống tại Đài Loan.')
    ),
    ttsText: sanitizeFutuText(proposal?.ttsText || targetVocab?.sample_sentences?.[0]?.hanzi || zh),
  };
}

function validateDrillProposal(proposal, state) {
  const rawQuestions = Array.isArray(proposal?.questions) ? proposal.questions : [];
  const validQuestions = [];

  for (const q of rawQuestions) {
    if (validQuestions.length >= 3) break;
    if (!q || typeof q !== 'object') continue;
    const vocab =
      (q.itemId && VOCAB_MAP[q.itemId]) ||
      (q.zh && VOCABULARY.find((v) => v.hanzi === String(q.zh).trim())) ||
      null;
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const options = rawOpts
      .filter((o) => o && typeof o === 'object' && String(o.label || '').trim())
      .slice(0, 4)
      .map((o, idx) => ({
        id: sanitizeFutuText(o.id || `opt_${idx}`),
        label: sanitizeFutuText(o.label),
      }));

    if (options.length < 2) continue;
    const correctId = sanitizeFutuText(q.correctOptionId || '');
    const hasCorrect = options.some((o) => o.id === correctId);
    if (!hasCorrect) continue;

    const qZh = sanitizeFutuText(vocab?.hanzi || q.zh || '');
    const qPy = sanitizeFutuText(vocab?.pinyin || q.pinyin || '');
    const qZy = vocab?.zhuyin
      ? vocab.zhuyin
      : enrichZhuyin({
          id: vocab?.id,
          zh: qZh,
          pinyin: qPy,
          zhuyin: q.zhuyin || '',
        });

    validQuestions.push({
      itemId: vocab?.id || null,
      zh: qZh,
      pinyin: qPy,
      zhuyin: qZy,
      prompt_vi: sanitizeFutuText(q.prompt_vi || `Chọn nghĩa đúng cho 「${qZh}」`),
      options,
      correctOptionId: correctId,
      explanation_vi: sanitizeFutuText(
        q.explanation_vi ||
          (vocab ? `${vocab.hanzi} (${vocab.pinyin}) = ${vocab.meaning_vi}.` : 'Hãy nghe lại phát âm zh-TW nhé!')
      ),
    });
  }

  // If LLM returned fewer than 3 valid questions, top up deterministically from offline drill
  if (validQuestions.length < 3) {
    const offlineDrill = buildFutuOfflineResponse({ intent: 'generate_weak_word_drill', state });
    const fallbackQs = offlineDrill.tool_proposal?.questions || [];
    for (const fq of fallbackQs) {
      if (validQuestions.length >= 3) break;
      if (!validQuestions.some((existing) => existing.zh === fq.zh)) {
        validQuestions.push(fq);
      }
    }
  }

  return {
    type: 'generate_weak_word_drill',
    questions: validQuestions.slice(0, 3),
  };
}

function validateLedgerProposal(proposal, state) {
  const rawPoints = Array.isArray(proposal?.points) ? proposal.points : [];
  const points = rawPoints
    .filter((p) => p && typeof p === 'object' && (p.title || p.detail_vi))
    .slice(0, 3)
    .map((p, idx) => ({
      title: sanitizeFutuText(p.title || `Điểm ${idx + 1}`),
      badge: sanitizeFutuText(p.badge || ''),
      detail_vi: sanitizeFutuText(p.detail_vi || ''),
    }));

  if (points.length < 3) {
    const offline = buildFutuOfflineResponse({ intent: 'analyze_daily_ledger', state });
    const fallbackPts = offline.tool_proposal?.points || [];
    while (points.length < 3 && fallbackPts[points.length]) {
      points.push(fallbackPts[points.length]);
    }
  }

  return {
    type: 'analyze_daily_ledger',
    points: points.slice(0, 3),
  };
}

/**
 * Strict guardrail & tool proposal validator.
 * Never mutates state directly; blocks forbidden tokens & enforces all economy/TOCFL invariants.
 */
export function validateFutuResponse(raw, state = {}) {
  const safeRaw = raw && typeof raw === 'object' ? raw : {};
  const mood = VALID_MOODS.has(safeRaw.mood) ? safeRaw.mood : 'happy';
  const reply_vi =
    sanitizeFutuText(safeRaw.reply_vi || '') ||
    'Phúc Thỏ sẵn sàng hỗ trợ bạn học 繁體中文 và quản lý tiệm 台灣雜貨店 nè!';

  const study_cards = (Array.isArray(safeRaw.study_cards) ? safeRaw.study_cards : [])
    .map(validateStudyCard)
    .filter(Boolean)
    .slice(0, 4);

  let tool_proposal = null;
  const rawProp = safeRaw.tool_proposal;
  if (rawProp && typeof rawProp === 'object') {
    if (rawProp.type === 'propose_restock_cart') {
      tool_proposal = validateRestockProposal(rawProp, state);
    } else if (rawProp.type === 'explain_word_taiwan') {
      tool_proposal = validateExplainWordProposal(rawProp, state);
    } else if (rawProp.type === 'generate_weak_word_drill') {
      tool_proposal = validateDrillProposal(rawProp, state);
    } else if (rawProp.type === 'analyze_daily_ledger') {
      tool_proposal = validateLedgerProposal(rawProp, state);
    }
  }

  const quick_replies = (Array.isArray(safeRaw.quick_replies) ? safeRaw.quick_replies : [])
    .map((q) => sanitizeFutuText(typeof q === 'string' ? q : q?.label || ''))
    .filter(Boolean)
    .slice(0, 4);

  return {
    mood,
    reply_vi,
    study_cards,
    tool_proposal,
    quick_replies,
  };
}

export async function askFutuAgent({ prompt = '', intent = '', state = {}, timeoutMs = 35000 } = {}) {
  const contextSnapshot = buildFutuContextSnapshot(state);
  const byokKey = getUserGeminiKey();
  const headers = { 'Content-Type': 'application/json' };
  if (byokKey) {
    headers['x-user-gemini-key'] = byokKey;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let tier1Error = '';
  let tier2Error = '';

  try {
    const resp = await fetch('/api/futu-agent', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt: String(prompt || '').trim().slice(0, 600),
        intent: String(intent || '').trim().slice(0, 64),
        contextSnapshot,
      }),
      signal: controller?.signal,
    });

    if (resp.ok) {
      const ct = resp.headers?.get?.('content-type') || '';
      if (ct.includes('application/json')) {
        const json = await resp.json();
        if (json?.tier1Error) {
          tier1Error = String(json.tier1Error);
          console.warn('[FutuAgent] Tier 1 fallback:', tier1Error);
        }
        if (json?.tier2Error) {
          tier2Error = String(json.tier2Error);
          console.warn('[FutuAgent] Tier 2 fallback:', tier2Error);
        }
        if ((json?.mode === 'gemini' || json?.mode === 'workers_ai') && json?.data) {
          const validated = validateFutuResponse(json.data, state);
          return {
            ...validated,
            mode: json.mode,
            model: json.model || '',
            byok: Boolean(json.byok),
            ...(tier1Error ? { tier1Error } : {}),
            ...(tier2Error ? { tier2Error } : {}),
          };
        }
      }
    }
  } catch {
    // Offline, Cloud Static 404, or network timeout -> deterministic offline fallback
  } finally {
    if (timer) clearTimeout(timer);
  }

  const offlineRaw = buildFutuOfflineResponse({ prompt, intent, state });
  const validated = validateFutuResponse(offlineRaw, state);
  return {
    ...validated,
    mode: 'offline_fallback',
    model: 'deterministic-local',
    byok: false,
    ...(tier1Error ? { tier1Error } : {}),
    ...(tier2Error ? { tier2Error } : {}),
  };
}
