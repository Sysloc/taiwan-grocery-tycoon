import { MEASURE_WORDS } from '../data/categories.js';
import { CUSTOMERS } from '../data/customers.js';
import { DAILY_EVENT_MAP, DAILY_EVENTS } from '../data/narrative.js';
import { VOCAB_MAP } from '../data/vocabulary.js';
import { buildCustomerOrderSentence, escapeHtml, formatClock, formatNTD } from '../core/format.js';
import { generatePriceChoices } from '../core/numbers.js';
import { soundEngine } from '../core/soundEngine.js';
import {
  deductInventory,
  finishShopDay,
  getState,
  markGrammarTipSeen,
  recordDialoguePhrase,
  recordQuestEvent,
  recordWordPractice,
  restoreInventory,
  setDayPhase,
  setGameSpeed,
  setState,
} from '../core/state.js';
import { getDayPhaseForClockMinutes } from '../themes/themeRegistry.js';
import { renderItemIconSvg } from './itemIcons.js';
import {
  renderFullBodyPersonSvg,
  renderLuckyRabbitSvg,
  renderPlayerAvatarSvg,
} from './svgArt.js';

export const SHIFT_TOTAL_MINUTES = 840; // 08:00 -> 22:00 (14 in-game hours)
export const IN_GAME_MINUTES_PER_REAL_SECOND = 4; // 1 real sec = 4 in-game mins -> 210s (3.5 min) at 1x
export const MAX_DELTA_MS = 100;
export const QUOTA_CUSTOMERS = 18; // Balanced 15–20 customers/day
export const MAX_CONCURRENT = 3; // Strict total in-store cap across shelf + cashier zones
export const INITIAL_WAVE_STAGGER_MS = 1800; // Stagger initial 3 shoppers ~1.8s apart so chimes/greetings don't overlap
export const REPLACEMENT_DOORWAY_BEAT_MS = 900; // 0.9s doorway beat after 1 checkout finishes -> 1 replacement enters
export const CUSTOMER_PATIENCE_SECONDS = 32;
export const SPAWN_INTERVAL_MIN_MS = 10500;
export const SPAWN_INTERVAL_MAX_MS = 12500;
const SHELF_SLOT_X = [24, 41, 56];
const CASHIER_SLOT_X = 68;
const EXIT_DESPAWN_X = 106;

export function computeClampedDeltaMs(nowMs, lastTickMs) {
  const diff = Number(nowMs) - Number(lastTickMs);
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.min(diff, MAX_DELTA_MS);
}

export function isShiftAutoPaused({
  isModalOpen = false,
  isTtsSpeaking = false,
  isDocumentHidden = false,
  isUserPaused = false,
} = {}) {
  return Boolean(isModalOpen || isTtsSpeaking || isDocumentHidden || isUserPaused);
}

export function stepShiftClockAndPatience(
  shiftState,
  rawDtMs,
  { speedMultiplier = 1, isPaused = false } = {}
) {
  const dtMs = Math.max(0, Math.min(Number(rawDtMs) || 0, MAX_DELTA_MS));
  if (!shiftState || isPaused || speedMultiplier <= 0 || dtMs <= 0) {
    return {
      advanced: false,
      enteredClosingGrace: false,
      readyForLedger: false,
      patienceChanged: false,
    };
  }

  const scaledSec = (dtMs / 1000) * speedMultiplier;
  let enteredClosingGrace = false;
  if (!shiftState.doorsClosed) {
    shiftState.minutesElapsed = Math.min(
      SHIFT_TOTAL_MINUTES,
      (shiftState.minutesElapsed || 0) + scaledSec * IN_GAME_MINUTES_PER_REAL_SECOND
    );
    if (shiftState.minutesElapsed >= SHIFT_TOTAL_MINUTES) {
      shiftState.doorsClosed = true;
      enteredClosingGrace = true;
    }
  }

  let patienceChanged = false;
  // Keep cashier queue & shelf shoppers generous while player is actively checking out a customer
  if (!shiftState.activeCashier) {
    for (const entry of shiftState.agents || []) {
      if (entry.state !== DIALOGUE_STATES.ORDERING) continue;
      entry.waitedSeconds = (entry.waitedSeconds || 0) + scaledSec;
      if (!entry.patienceExpired && entry.waitedSeconds >= CUSTOMER_PATIENCE_SECONDS) {
        entry.patienceExpired = true;
        patienceChanged = true;
      }
    }
  }

  const readyForLedger = Boolean(
    shiftState.doorsClosed &&
      (shiftState.agents || []).length === 0 &&
      !shiftState.activeCashier &&
      !shiftState.activeThief
  );

  return {
    advanced: true,
    enteredClosingGrace,
    readyForLedger,
    patienceChanged,
  };
}

export const DIALOGUE_STATES = {
  ENTERING: 'entering',
  GREETING: 'greeting',
  ORDERING: 'ordering',
  TO_CASHIER: 'to_cashier',
  LEAVING: 'leaving',
};

export const ACTIVE_IN_STORE_STATES = new Set([
  DIALOGUE_STATES.ENTERING,
  DIALOGUE_STATES.GREETING,
  DIALOGUE_STATES.ORDERING,
  DIALOGUE_STATES.TO_CASHIER,
]);

/**
 * Counts every shopper currently inside the store across BOTH shelf and cashier zones
 * (all active pre-exit states until payment finishes and they begin exiting toward 出口).
 */
export function getTotalCustomersInStore(agents = [], activeCashier = null) {
  const countedOrderIds = new Set();
  let count = 0;
  for (const a of agents || []) {
    if (!a || a.state === DIALOGUE_STATES.LEAVING) continue;
    if (ACTIVE_IN_STORE_STATES.has(a.state)) {
      count += 1;
      if (a.order?.orderId) countedOrderIds.add(a.order.orderId);
    }
  }
  if (activeCashier && !activeCashier.resolved) {
    const cid = activeCashier.order?.orderId;
    if (!cid || !countedOrderIds.has(cid)) {
      count += 1;
    }
  }
  return count;
}

export function canSpawnCustomer(shiftState) {
  if (!shiftState) return false;
  if (shiftState.doorsClosed) return false;
  if ((shiftState.minutesElapsed || 0) >= SHIFT_TOTAL_MINUTES) return false;
  if ((shiftState.spawnedCount || 0) >= QUOTA_CUSTOMERS) return false;
  const totalInStore = getTotalCustomersInStore(shiftState.agents, shiftState.activeCashier);
  return totalInStore < MAX_CONCURRENT;
}

export function scheduleReplacementAfterCheckout(shiftState) {
  if (!shiftState) return false;
  if (shiftState.doorsClosed || (shiftState.minutesElapsed || 0) >= SHIFT_TOTAL_MINUTES) return false;
  if ((shiftState.spawnedCount || 0) >= QUOTA_CUSTOMERS) return false;
  const totalInStore = getTotalCustomersInStore(shiftState.agents, shiftState.activeCashier);
  const openSlots = Math.max(0, MAX_CONCURRENT - totalInStore);
  if (openSlots <= 0) return false;
  const queued = (shiftState.initialWaveRemaining || 0) + (shiftState.pendingReplacements || 0);
  if (queued < openSlots) {
    shiftState.pendingReplacements = (shiftState.pendingReplacements || 0) + 1;
  }
  shiftState.spawnCooldownMs =
    typeof shiftState.spawnCooldownMs === 'number' && shiftState.spawnCooldownMs > 0
      ? Math.min(shiftState.spawnCooldownMs, REPLACEMENT_DOORWAY_BEAT_MS)
      : REPLACEMENT_DOORWAY_BEAT_MS;
  return true;
}

export function stepStoreSpawnWave(shiftState, rawDtMs, speedMultiplier = 1, createNextAgent = null) {
  if (!shiftState || shiftState.doorsClosed) return null;
  if ((shiftState.minutesElapsed || 0) >= SHIFT_TOTAL_MINUTES) return null;
  if ((shiftState.spawnedCount || 0) >= QUOTA_CUSTOMERS) return null;

  const hasInitial = (shiftState.initialWaveRemaining || 0) > 0;
  const hasReplacement = (shiftState.pendingReplacements || 0) > 0;
  if (!hasInitial && !hasReplacement) return null;

  // Hard Cap = 3 across both shelf and cashier zones: do not even decrement past 0 while full
  if (!canSpawnCustomer(shiftState)) return null;

  const dtMs = Math.max(0, Math.min(Number(rawDtMs) || 0, MAX_DELTA_MS));
  shiftState.spawnCooldownMs = (shiftState.spawnCooldownMs ?? 0) - dtMs * Math.max(0.5, speedMultiplier || 1);
  if (shiftState.spawnCooldownMs > 0) return null;

  const nextAgent = typeof createNextAgent === 'function' ? createNextAgent() : null;
  if (!nextAgent) return null;

  shiftState.agents.push(nextAgent);
  shiftState.spawnedCount = (shiftState.spawnedCount || 0) + 1;

  if (hasInitial) {
    shiftState.initialWaveRemaining = Math.max(0, shiftState.initialWaveRemaining - 1);
    shiftState.spawnCooldownMs =
      shiftState.initialWaveRemaining > 0 ? INITIAL_WAVE_STAGGER_MS : REPLACEMENT_DOORWAY_BEAT_MS;
  } else {
    shiftState.pendingReplacements = Math.max(0, shiftState.pendingReplacements - 1);
    shiftState.spawnCooldownMs = REPLACEMENT_DOORWAY_BEAT_MS;
  }

  if (shiftState.spawnedCount >= QUOTA_CUSTOMERS) {
    shiftState.doorsClosed = true;
  }
  return nextAgent;
}

export function advanceCustomerDialogueState(agent, event) {
  if (!agent) return agent;
  if (agent.state === DIALOGUE_STATES.ENTERING && event === 'ARRIVED_AT_SHELF') {
    agent.state = DIALOGUE_STATES.GREETING;
    return agent;
  }
  if (agent.state === DIALOGUE_STATES.GREETING && event === 'GREETING_FINISHED') {
    agent.state = DIALOGUE_STATES.ORDERING;
    return agent;
  }
  if (agent.state === DIALOGUE_STATES.ORDERING && event === 'DELIVERED') {
    agent.state = DIALOGUE_STATES.TO_CASHIER;
    return agent;
  }
  if (agent.state === DIALOGUE_STATES.TO_CASHIER && event === 'CHECKOUT_DONE') {
    agent.state = DIALOGUE_STATES.LEAVING;
    return agent;
  }
  return agent;
}

const GRAMMAR_TIPS = {
  mai_buy: {
    id: 'mai_buy',
    titleHanzi: '買 (mǎi) vs 賣 (mài)',
    titleVi: 'Phân biệt “Mua” và “Bán” khi tiếp khách!',
    bodyVi: 'Khách nói 「我要買…」 nghĩa là “Tôi muốn MUA…”. Chữ 買 (mǎi) là mua, còn 賣 (mài) là bán!',
    exampleHanzi: '我要買一顆蘋果。',
    examplePinyin: 'Wǒ yào mǎi yī kē píngguǒ.',
    exampleZhuyin: 'ㄨㄛˇ ㄧㄠˋ ㄇㄞˇ ㄧ ㄎㄜ ㄆㄧㄥˊ ㄍㄨㄛˇ。',
    exampleVi: 'Tôi muốn mua một quả táo.',
  },
  liang_vs_er: {
    id: 'liang_vs_er',
    titleHanzi: '兩 (liǎng) vs 二 (èr)',
    titleVi: 'Khi nào dùng 兩 (liǎng) thay cho 二 (èr)?',
    bodyVi: 'Khi đứng trước lượng từ (杯, 瓶, 顆, 塊), tiếng Đài Loan nói 兩 chứ không nói 二! Ví dụ: 兩杯, 兩瓶, 兩塊.',
    exampleHanzi: '我要兩杯珍珠奶茶。',
    examplePinyin: 'Wǒ yào liǎng bēi zhēnzhū nǎichá.',
    exampleZhuyin: 'ㄨㄛˇ ㄧㄠˋ ㄌㄧㄤˇ ㄅㄟ ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ。',
    exampleVi: 'Tôi muốn hai ly trà sữa trân châu.',
  },
  maiwanle: {
    id: 'maiwanle',
    titleHanzi: '賣完了 · mài wán le',
    titleVi: 'Cách báo “Bán hết rồi!” khi kệ trống ×0',
    bodyVi: 'Khi món khách gọi đã hết hàng (×0), hãy bấm nút 「賣完了 · Hết hàng」. Khách sẽ đổi sang món khác còn hàng!',
    exampleHanzi: '賣完了，對不起！',
    examplePinyin: 'Mài wán le, duìbùqǐ!',
    exampleZhuyin: 'ㄇㄞˋ ㄨㄢˊ ㄌㄜ˙，ㄉㄨㄟˋ ㄅㄨˋ ㄑㄧˇ！',
    exampleVi: 'Bán hết rồi, xin lỗi ạ!',
  },
};

let sh = null;
let shopRafId = null;

export function stopShopTimers() {
  if (shopRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(shopRafId);
    shopRafId = null;
  }
  soundEngine.clearSpeechQueue();
}

function createInitialShiftStats() {
  return {
    revenue: 0,
    tips: 0,
    loyalBonus: 0,
    loyalSatisfied: 0,
    loyalTotal: 0,
    cogs: 0,
    walkaways: 0,
    customersServed: 0,
    customersTotal: 0,
    outOfStockCount: 0,
    cashierCorrect: 0,
    cashierTotal: 0,
    reputationEarned: 0,
    salesByItem: {},
    thievesStopped: 0,
    stolenItems: [],
  };
}

function findOpenSlot(agents) {
  const used = new Set(
    agents
      .filter((a) => a.state === 'entering' || a.state === 'greeting' || a.state === 'ordering')
      .map((a) => a.slotIdx)
  );
  for (let i = 0; i < SHELF_SLOT_X.length; i++) {
    if (!used.has(i)) return i;
  }
  return 0;
}

const SHOPKEEPER_GREETINGS_MORNING = ['歡迎光臨！請問需要什麼？', '早安！歡迎光臨，請問需要什麼？', '早安！歡迎光臨！'];
const SHOPKEEPER_GREETINGS_AFTERNOON = ['歡迎光臨！請問需要什麼？', '午安！歡迎光臨，請隨便看看！', '您好，請問要買什麼？'];
const SHOPKEEPER_GREETINGS_EVENING = ['歡迎光臨！請問需要什麼？', '晚安！歡迎光臨老街雜貨店！', '您好，歡迎進來逛逛！'];

function pickShopkeeperGreeting(minutesElapsed) {
  const pool =
    minutesElapsed < 240
      ? SHOPKEEPER_GREETINGS_MORNING
      : minutesElapsed < 600
        ? SHOPKEEPER_GREETINGS_AFTERNOON
        : SHOPKEEPER_GREETINGS_EVENING;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function computeSrsOrderWeight(wordMeta) {
  if (!wordMeta || typeof wordMeta !== 'object') return 1.0;
  const encounters = Math.max(0, Number(wordMeta.encounters) || 0);
  const correct = Math.max(0, Number(wordMeta.correctCount) || 0);
  const accuracy = encounters > 0 ? correct / encounters : 0;
  if (wordMeta.tier === 'seen' || (encounters > 0 && accuracy < 0.65)) {
    return 2.0;
  }
  if (wordMeta.tier === 'mastered') {
    return 0.7;
  }
  return 1.0;
}

function spawnOrder(s, existingAgents = []) {
  const allLearnedIds = Object.keys(s.learnedWords || {}).filter((id) => Boolean(VOCAB_MAP[id]));
  if (allLearnedIds.length === 0) return null;

  const activeEvent = DAILY_EVENT_MAP[s.activeDailyEventId] || DAILY_EVENTS[0];
  const boosted = new Set(activeEvent.boostedCategories || []);
  if (s.liveNews?.primaryBoostedCategory) boosted.add(s.liveNews.primaryBoostedCategory);

  // Customer behavior analysis: track items already requested & quantities reserved by shoppers inside the store
  const activeShoppers = existingAgents.filter(
    (a) => a.state === 'entering' || a.state === 'greeting' || a.state === 'ordering'
  );
  const activeItemIds = new Set(activeShoppers.map((a) => a.order.itemId));
  const activeCustomerNames = new Set(activeShoppers.map((a) => a.order.customer?.nameHanzi));
  const reservedByItem = {};
  let hasOosShopper = false;
  for (const a of activeShoppers) {
    const rem = Math.max(0, a.order.quantity - a.deliveredUnits);
    reservedByItem[a.order.itemId] = (reservedByItem[a.order.itemId] ?? 0) + rem;
    if ((s.inventory[a.order.itemId] ?? 0) <= 0) hasOosShopper = true;
  }

  const getAvailable = (id) => Math.max(0, (s.inventory[id] ?? 0) - (reservedByItem[id] ?? 0));

  // Priority 1: Distinct item (no other shopper inside is buying it) with real available stock >= 1
  const distinctInStock = allLearnedIds.filter((id) => !activeItemIds.has(id) && getAvailable(id) >= 1);
  // Priority 2: Any item with real available stock >= 1 (if store has very few distinct items left)
  const anyInStock = allLearnedIds.filter((id) => getAvailable(id) >= 1);
  // Occasional 6% out-of-stock practice item (only if distinct & no other OOS shopper currently waiting)
  const distinctOos = allLearnedIds.filter((id) => !activeItemIds.has(id) && (s.inventory[id] ?? 0) === 0);

  let basePool = distinctInStock;
  let isIntentionalOos = false;
  if (distinctOos.length > 0 && !hasOosShopper && distinctInStock.length > 0 && Math.random() < 0.06) {
    basePool = distinctOos;
    isIntentionalOos = true;
  } else if (basePool.length === 0) {
    basePool = anyInStock.length > 0 ? anyInStock : allLearnedIds.filter((id) => !activeItemIds.has(id));
  }
  if (basePool.length === 0) basePool = allLearnedIds;

  let totalWeight = 0;
  const weightedEntries = basePool.map((id) => {
    const it = VOCAB_MAP[id];
    const catMult = it && boosted.has(it.category) ? 2 : 1;
    const srsMult = computeSrsOrderWeight(s.learnedWords?.[id]);
    const w = catMult * srsMult;
    totalWeight += w;
    return { id, w };
  });
  let pickRoll = Math.random() * totalWeight;
  let pickedId = weightedEntries[0]?.id;
  for (const entry of weightedEntries) {
    pickRoll -= entry.w;
    if (pickRoll <= 0) {
      pickedId = entry.id;
      break;
    }
  }
  const item = VOCAB_MAP[pickedId];
  if (!item) return null;

  const availStock = getAvailable(pickedId);
  const maxQ = isIntentionalOos ? 1 : availStock >= 3 ? 3 : availStock >= 2 ? 2 : 1;
  const qtyPool = maxQ === 3 ? [1, 1, 2, 3] : maxQ === 2 ? [1, 1, 2] : [1];
  const quantity = qtyPool[Math.floor(Math.random() * qtyPool.length)];

  const distinctCustomers = CUSTOMERS.filter((c) => !activeCustomerNames.has(c.nameHanzi));
  const custPool = distinctCustomers.length > 0 ? distinctCustomers : CUSTOMERS;
  const customer = custPool[Math.floor(Math.random() * custPool.length)];
  const sentence = buildCustomerOrderSentence(item, quantity);

  return {
    orderId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    customer,
    itemId: pickedId,
    quantity,
    sentenceHanzi: sentence.hanzi,
    sentencePinyin: sentence.pinyin,
    sentenceZhuyin: sentence.zhuyin,
    sentenceVi: sentence.vi,
    isLoyal: Boolean(customer.isRegular),
  };
}

function createAgentFromOrder(order, slotIdx) {
  return {
    order,
    slotIdx,
    state: 'entering', // ALWAYS walk in smoothly from left doorway (入口) -> ordering -> to_cashier -> leaving
    xPct: -8,
    deliveredUnits: 0,
    waitedSeconds: 0,
    patienceExpired: false,
    wrongReaction: false,
    switchedNotice: false,
    leaveBadge: '',
  };
}

function nextSpawnIntervalMs() {
  return (
    SPAWN_INTERVAL_MIN_MS +
    Math.random() * (SPAWN_INTERVAL_MAX_MS - SPAWN_INTERVAL_MIN_MS)
  );
}

function initShift() {
  soundEngine.clearSpeechQueue();
  const s = getState();
  const thiefBoost = Boolean(
    (DAILY_EVENT_MAP[s.activeDailyEventId] || DAILY_EVENTS[0]).thiefBoost || s.liveNews?.thiefAlert
  );
  sh = {
    day: s.day,
    minutesElapsed: 0,
    speedMultiplier: 1, // Default comfortable learning pace: 1x = 210s (3.5 min) for 08:00 -> 22:00
    spawnedCount: 0,
    initialWaveRemaining: MAX_CONCURRENT, // Stagger up to 3 initial shoppers ~1.8s apart
    pendingReplacements: 0, // 1-Out -> 1-In replacement queue after each checkout
    spawnCooldownMs: 750, // First customer strolls in smoothly ~0.75s after opening
    doorsClosed: false,
    confirmEarlyClose: false,
    agents: [],
    selectedOrderId: null,
    customerPopupOpen: false,
    activeCashier: null,
    showMeaningVi: false,
    shopkeeperSpeech: '歡迎光臨！',
    lastRegisterAmount: null,
    toast: { text: '🚪 Cửa tiệm vừa mở (08:00) — Đang đón vị khách đầu tiên bước vào!', tone: 'good' },
    shakeShelfId: null,
    activeGrammarTip: null,
    inspectItem: null,
    activeThief: null,
    thiefSchedule: thiefBoost ? [220, 480, 680] : [260, 580],
    guardBanner: null,
    ended: false,
    stats: createInitialShiftStats(),
  };
}

export function resetShopSession() {
  stopShopTimers();
  sh = null;
}

function getOrderingAgents() {
  return (sh?.agents || []).filter((a) => a.state === 'ordering');
}

function getFloorShoppers() {
  return (sh?.agents || []).filter(
    (a) => a.state === 'entering' || a.state === 'greeting' || a.state === 'ordering'
  );
}

function getCashierAgents() {
  return (sh?.agents || []).filter((a) => a.state === 'to_cashier');
}

function checkGrammarTrigger() {
  if (!sh || sh.activeGrammarTip || sh.activeCashier) return;
  const s = getState();
  const ordering = getOrderingAgents();
  const activeEntry =
    ordering.find((c) => c.order.orderId === sh.selectedOrderId) || ordering[0];
  if (!activeEntry) return;

  if (!s.seenGrammarTips.includes('mai_buy')) {
    sh.activeGrammarTip = 'mai_buy';
  } else if (activeEntry.order.quantity === 2 && !s.seenGrammarTips.includes('liang_vs_er')) {
    sh.activeGrammarTip = 'liang_vs_er';
  } else if (
    (s.inventory[activeEntry.order.itemId] ?? 0) === 0 &&
    !s.seenGrammarTips.includes('maiwanle')
  ) {
    sh.activeGrammarTip = 'maiwanle';
  }
}

function endShiftNow() {
  if (!sh || sh.ended) return;
  sh.ended = true;
  stopShopTimers();
  const finalStats = sh.stats;
  sh = null;
  finishShopDay(finalStats);
}

export function renderShopScreen(container, callbacks) {
  const s = getState();
  if (!sh || sh.day !== s.day) {
    initShift();
  }
  checkGrammarTrigger();

  // Delta-time locked RAF loop (independent of 60Hz vs 120Hz/144Hz, zero-jitter clock & progress bar)
  if (shopRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(shopRafId);
    shopRafId = null;
  }
  let lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let lastRenderedClockStr = formatClock(sh.minutesElapsed);
  let lastPauseIndicatorText = '';

  const loop = (nowMs) => {
    if (!sh || sh.ended || getState().currentScreen !== 'shop') {
      shopRafId = null;
      return;
    }

    const rawDt = computeClampedDeltaMs(nowMs, lastTickMs);
    lastTickMs = nowMs;

    const curS = getState();
    const isTtsSpeaking =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      Boolean(window.speechSynthesis.speaking);
    const isModalOpen =
      callbacks.isModalPaused() ||
      Boolean(sh.activeGrammarTip) ||
      Boolean(sh.inspectItem);
    const isDocHidden = typeof document !== 'undefined' && Boolean(document.hidden);
    const isUserPaused = sh.speedMultiplier === 0;
    const hardPaused = isShiftAutoPaused({
      isModalOpen,
      isTtsSpeaking: false,
      isDocumentHidden: isDocHidden,
      isUserPaused,
    });
    const clockAndPatiencePaused = isShiftAutoPaused({
      isModalOpen,
      isTtsSpeaking,
      isDocumentHidden: isDocHidden,
      isUserPaused,
    });

    // Lightweight pause indicator update (zero full re-render)
    const nextPauseText = isUserPaused
      ? '⏸ Đã tạm dừng'
      : isTtsSpeaking
        ? '🔊 Đang nghe zh-TW...'
        : '';
    if (nextPauseText !== lastPauseIndicatorText) {
      lastPauseIndicatorText = nextPauseText;
      const pEl = container.querySelector('#shop-pause-indicator');
      if (pEl) {
        pEl.textContent = nextPauseText;
        pEl.style.display = nextPauseText ? 'inline-flex' : 'none';
      }
    }

    if (hardPaused) {
      shopRafId = requestAnimationFrame(loop);
      return;
    }

    const dtSec = rawDt / 1000;
    const spd = sh.speedMultiplier || 1;

    // 1. Active Cashier countdown (uses real elapsed dtSec)
    if (sh.activeCashier && !sh.activeCashier.resolved) {
      sh.activeCashier.timeLeft = Math.max(0, sh.activeCashier.timeLeft - dtSec);
      if (sh.activeCashier.timeLeft <= 0) {
        resolveCashier(null, true, container, callbacks);
        return;
      }
      const bar = container.querySelector('#cashier-timer-bar');
      const lbl = container.querySelector('#cashier-timer-sec');
      if (bar) {
        bar.style.width = `${Math.max(0, Math.min(100, (sh.activeCashier.timeLeft / sh.activeCashier.maxSeconds) * 100))}%`;
      }
      if (lbl) lbl.textContent = `${Math.ceil(sh.activeCashier.timeLeft)}s`;
      shopRafId = requestAnimationFrame(loop);
      return;
    }

    // 2. Smooth Left-to-Right Customer Movement (framerate-independent)
    let needsDomRefresh = false;
    for (let i = sh.agents.length - 1; i >= 0; i--) {
      const a = sh.agents[i];
      if (a.state === 'entering') {
        const targetX = SHELF_SLOT_X[a.slotIdx] ?? 24;
        a.xPct = Math.min(targetX, a.xPct + 18 * dtSec * spd);
        if (a.xPct >= targetX) {
          // Step 1: Shopkeeper greets FIRST; hold customer order bubble until greeting finishes!
          advanceCustomerDialogueState(a, 'ARRIVED_AT_SHELF');
          const greeting = pickShopkeeperGreeting(sh.minutesElapsed);
          sh.shopkeeperSpeech = greeting;
          recordDialoguePhrase(greeting);
          sh.greetingPulseId = (sh.greetingPulseId || 0) + 1;
          const shiftRef = sh;
          const orderIdRef = a.order.orderId;
          void soundEngine
            .enqueueSpeech(greeting, { rate: 0.84, fallbackDurationMs: 1650 })
            .then(() => {
              if (!sh || sh !== shiftRef || sh.ended) return;
              const targetAgent = sh.agents.find((ag) => ag.order.orderId === orderIdRef);
              if (!targetAgent || targetAgent.state !== DIALOGUE_STATES.GREETING) return;
              // Step 2: Reveal customer order bubble and speak customer request AFTER greeting finishes!
              advanceCustomerDialogueState(targetAgent, 'GREETING_FINISHED');
              if (!sh.selectedOrderId) {
                sh.selectedOrderId = targetAgent.order.orderId;
              }
              void soundEngine.enqueueSpeech(targetAgent.order.sentenceHanzi, {
                rate: 0.78,
                fallbackDurationMs: 1500,
              });
              if (getState().currentScreen === 'shop') {
                renderShopScreen(container, callbacks);
              }
            });
          needsDomRefresh = true;
        }
      } else if (a.state === 'to_cashier') {
        if (a.xPct < CASHIER_SLOT_X) {
          a.xPct = Math.min(CASHIER_SLOT_X, a.xPct + 24 * dtSec * spd);
          if (a.xPct >= CASHIER_SLOT_X) needsDomRefresh = true;
        }
      } else if (a.state === 'leaving') {
        a.xPct += 28 * dtSec * spd;
        if (a.xPct >= EXIT_DESPAWN_X) {
          sh.agents.splice(i, 1);
          needsDomRefresh = true;
          continue;
        }
      }

      const actorEl = container.querySelector(`[data-shop-agent="${a.order.orderId}"]`);
      if (actorEl) {
        actorEl.style.left = `${a.xPct.toFixed(1)}%`;
      }
    }

    // 3. Delta-time locked shift clock (08:00 -> 22:00 = 210s at 1x) & 32s customer patience (auto-paused while TTS speaks)
    const stepRes = stepShiftClockAndPatience(sh, rawDt, {
      speedMultiplier: spd,
      isPaused: clockAndPatiencePaused,
    });

    // Lightweight DOM-only update for clock label & progress bar scaleX (ZERO full re-render on tick!)
    const nextClockStr = formatClock(sh.minutesElapsed);
    if (nextClockStr !== lastRenderedClockStr) {
      lastRenderedClockStr = nextClockStr;
      const clkEl = container.querySelector('#shop-clock-label');
      if (clkEl) clkEl.textContent = nextClockStr;
    }
    const progEl = container.querySelector('#shop-clock-progress-fill');
    if (progEl) {
      const ratio = Math.max(0, Math.min(1, sh.minutesElapsed / SHIFT_TOTAL_MINUTES));
      progEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    // In manual lighting mode, sync sky to shift progress; in auto mode, preserve real-world Internet clock
    if (curS.timeMode === 'manual') {
      const targetPhase = getDayPhaseForClockMinutes(Math.max(0, sh.minutesElapsed - 60));
      if (curS.dayPhase !== targetPhase) {
        setDayPhase(targetPhase, { manual: false, skipAutoSave: true, timePhaseTickOnly: true });
      }
    }

    // At 22:00: enter Closing Grace Period — stop spawning, let all in-store customers finish checkout!
    if (stepRes.enteredClosingGrace) {
      if (stepRes.readyForLedger) {
        endShiftNow();
        return;
      }
      sh.toast = {
        text: '🌙 即將打烊 · Đã 22:00 — Chờ khách cuối thanh toán xong sẽ mở 今日帳本!',
        tone: 'warn',
      };
      renderShopScreen(container, callbacks);
      return;
    }

    // End shift ONLY when doors are closed AND ALL in-store customers have finished & walked out!
    if (stepRes.readyForLedger) {
      endShiftNow();
      return;
    }

    // 4. Strict 3-Customer Total Store Cap (Initial 3-Wave staggered 1.8s + 1-Out -> 1-In Replacement after 0.9s)
    const spawnedAgent = stepStoreSpawnWave(sh, rawDt, spd, () => {
      const ord = spawnOrder(curS, sh.agents);
      if (!ord) return null;
      const slot = findOpenSlot(sh.agents);
      return createAgentFromOrder(ord, slot);
    });
    if (spawnedAgent) {
      // Warm two-tone convenience store door chime (E5 -> C5) right as shopper steps across 入口
      soundEngine.playDoorChime();
      renderShopScreen(container, callbacks);
      return;
    }

    // 5. Active Thief countdown & thief schedule
    if (sh.activeThief) {
      sh.activeThief.timeLeft = Math.max(0, sh.activeThief.timeLeft - dtSec);
      if (sh.activeThief.timeLeft <= 0) {
        const stolen = VOCAB_MAP[sh.activeThief.itemId];
        sh.activeThief = null;
        if (stolen) {
          deductInventory(stolen.id, 1);
          soundEngine.playSfx('error');
          sh.stats.stolenItems.push({ itemId: stolen.id, loss: stolen.buy_price });
          sh.toast = {
            text: `⚠️ 小偷跑掉了！Bị trộm mất 1 ${stolen.hanzi} (-${formatNTD(stolen.buy_price)}).`,
            tone: 'bad',
          };
        }
        renderShopScreen(container, callbacks);
        return;
      }
      const tBar = container.querySelector('#thief-timer-bar');
      const tSec = container.querySelector('#thief-timer-sec');
      if (tBar) tBar.style.width = `${(sh.activeThief.timeLeft / 6) * 100}%`;
      if (tSec) tSec.textContent = `${sh.activeThief.timeLeft.toFixed(1)}s`;
    } else if (!sh.doorsClosed) {
      const dueIdx = sh.thiefSchedule.findIndex((m) => sh.minutesElapsed >= m);
      if (dueIdx !== -1) {
        sh.thiefSchedule.splice(dueIdx, 1);
        const stockedIds = Object.keys(curS.inventory).filter((id) => (curS.inventory[id] ?? 0) > 0);
        if (stockedIds.length > 0) {
          const targetId = stockedIds[Math.floor(Math.random() * stockedIds.length)];
          if (curS.securityHired && curS.storeTier >= 2) {
            soundEngine.playSfx('coin');
            sh.stats.thievesStopped += 1;
            sh.guardBanner = `🛡️ 虎哥 đã chặn tên trộm định lấy ${VOCAB_MAP[targetId]?.hanzi || 'hàng'}!`;
            window.setTimeout(() => {
              if (sh) sh.guardBanner = null;
            }, 3200);
          } else {
            soundEngine.playSfx('alert');
            sh.activeThief = { itemId: targetId, timeLeft: 6.0 };
          }
          renderShopScreen(container, callbacks);
          return;
        }
      }
    }

    if (stepRes.patienceChanged || needsDomRefresh) {
      renderShopScreen(container, callbacks);
      return;
    }

    shopRafId = requestAnimationFrame(loop);
  };

  if (typeof requestAnimationFrame === 'function') {
    shopRafId = requestAnimationFrame(loop);
  }

  // Organize 3 merchandise zones (Strict Traditional Hanzi ONLY on shelves, balanced so shelves never scroll!)
  const allLearned = Object.keys(s.learnedWords || {})
    .map((id) => VOCAB_MAP[id])
    .filter(Boolean);
  const fridgeDrinks = allLearned.filter((i) => i.category === 'drinks');
  const nonDrinks = allLearned.filter((i) => i.category !== 'drinks');
  let shelfNew = nonDrinks.filter((i) => (s.todayNewItems || []).includes(i.id));
  let shelfHot = nonDrinks
    .filter((i) => !(s.todayNewItems || []).includes(i.id))
    .sort((a, b) => (s.yesterdaySales?.[b.id] ?? 0) - (s.yesterdaySales?.[a.id] ?? 0));

  // Balance across Kệ 1 (熱賣) & Kệ 2 (新貨) on Day 1 or when one shelf grows large
  if (shelfHot.length === 0 && shelfNew.length >= 2) {
    const splitAt = Math.ceil(shelfNew.length / 2);
    shelfHot = shelfNew.slice(0, splitAt);
    shelfNew = shelfNew.slice(splitAt);
  } else if (shelfHot.length > 9 && shelfNew.length < 6) {
    const moveCount = Math.min(shelfHot.length - 9, 6 - shelfNew.length);
    shelfNew = [...shelfNew, ...shelfHot.slice(shelfHot.length - moveCount)];
    shelfHot = shelfHot.slice(0, shelfHot.length - moveCount);
  }

  const orderingList = getOrderingAgents();
  const cashierList = getCashierAgents();
  const activeEntry =
    orderingList.find((c) => c.order.orderId === sh.selectedOrderId) || orderingList[0] || null;
  const showViNow = s.showTranslation !== false || sh.showMeaningVi;

  const renderCabinetTiers = (items, { isFridge = false } = {}) => {
    const tierCount = items.length > 15 ? 4 : 3;
    const colsPerTier = Math.max(3, Math.ceil(items.length / tierCount));
    const iconSize =
      colsPerTier <= 3
        ? isFridge
          ? 52
          : 58
        : colsPerTier === 4
          ? 46
          : 38;
    const barClass = isFridge ? 'shelf-glass-bar' : 'shelf-wood-bar';

    const rowsHtml = Array.from({ length: tierCount })
      .map((_, rowIdx) => {
        const slice = items.slice(rowIdx * colsPerTier, (rowIdx + 1) * colsPerTier);
        const slotsHtml = slice
          .map((item) => {
            const stock = s.inventory[item.id] ?? 0;
            const shaking = sh.shakeShelfId === item.id;
            const hzLen = (item.hanzi || '').length;
            const tagFontSize = isFridge
              ? colsPerTier <= 3
                ? hzLen >= 4
                  ? 13
                  : 14.5
                : 12
              : colsPerTier <= 3
                ? hzLen >= 4
                  ? 16
                  : 18
                : colsPerTier === 4
                  ? 15
                  : 13.5;
            return `
              <button type="button" data-shelf="${item.id}" class="shelf-product-slot ${stock === 0 ? 'oos' : ''} ${shaking ? 'animate-shake' : ''}" title="${escapeHtml(item.hanzi)} (Tồn: ${stock})">
                <span class="shelf-stock-circle ${stock === 0 ? 'oos' : ''}">${stock}</span>
                ${s.day <= 2 ? `<span data-inspect="${item.id}" class="shelf-inspect-mini" title="Xem bộ thủ">🔍</span>` : ''}
                <div class="shelf-product-icons">${renderItemIconSvg(item.id, iconSize)}</div>
                <span class="shelf-hanzi-tag font-hanzi" style="font-size:${tagFontSize}px;">${item.hanzi}</span>
              </button>
            `;
          })
          .join('');
        return `
          <div class="shelf-tier-row">
            <div class="shelf-tier-items" style="grid-template-columns:repeat(${colsPerTier}, minmax(0, 1fr));">
              ${slotsHtml}
            </div>
            <div class="${barClass}"></div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="${isFridge ? 'fridge-cabinet-inner' : 'wood-cabinet-inner'}" style="grid-template-rows:repeat(${tierCount}, minmax(0, 1fr));">
        ${rowsHtml}
      </div>
    `;
  };

  // Cashier Modal HTML
  const hasCashierModal = Boolean(container.querySelector('#shop-cashier-modal'));
  let cashierModalHtml = '';
  if (sh.activeCashier) {
    const c = sh.activeCashier;
    const total = c.item.sell_price * c.order.quantity;
    const pct = Math.max(0, Math.min(100, (c.timeLeft / c.maxSeconds) * 100));
    cashierModalHtml = `
      <div class="modal-backdrop">
        <div id="shop-cashier-modal" class="retro-card modal-card ${hasCashierModal ? '' : 'animate-pop-in'}">
          <div class="modal-header" style="background:var(--wood-dark);">
            <span class="font-signboard" style="font-size:19px;font-weight:900;color:var(--accent-gold);">🧾 收銀台 · Tính Tiền Nhanh</span>
            <span style="font-weight:900;font-size:16px;">⏱ <span id="cashier-timer-sec">${Math.ceil(c.timeLeft)}s</span></span>
          </div>
          <div style="height:8px;background:var(--panel-bg-alt);">
            <div id="cashier-timer-bar" style="height:100%;width:${pct}%;background:var(--accent-jade);transition:width 0.1s linear;"></div>
          </div>
          <div class="modal-body-scroll stack-md">
            <div class="retro-card-sm flex-row-between" style="padding:12px;">
              <div style="display:flex;align-items:center;gap:10px;">
                ${renderItemIconSvg(c.item.id, 48)}
                <div>
                  <div class="font-hanzi" style="font-weight:900;font-size:18px;">${c.item.hanzi} × ${c.order.quantity} ${c.item.measure_word}</div>
                  <div style="font-size:13px;opacity:0.85;">${formatNTD(c.item.sell_price)} / ${c.item.measure_word}</div>
                </div>
              </div>
              <div class="font-signboard" style="font-size:28px;font-weight:900;color:var(--accent-main);">${formatNTD(total)}</div>
            </div>

            <div style="text-align:center;font-size:14px;font-weight:800;">
              Chọn cách đọc giá tiền đúng (<span class="font-hanzi" style="color:var(--accent-main);">塊 kuài · ㄎㄨㄞˋ</span>) để thu tiền &amp; nhận Tip!
              ${c.patienceExpired ? `<div style="color:var(--accent-main);margin-top:2px;">⚠️ Khách chờ lâu nên không có Tip thêm.</div>` : ''}
            </div>

            <div class="stack-sm">
              ${c.choices
                .map((opt) => {
                  const isTarget = opt.amount === total;
                  const isPicked = c.pickedAmount === opt.amount;
                  let st = 'background:#FFFDF7;';
                  if (c.resolved) {
                    if (isTarget) st = 'background:#E6F4EE;border-color:var(--accent-jade);color:var(--accent-jade);';
                    else if (isPicked) st = 'background:#FCECEB;border-color:var(--accent-main);color:var(--accent-main);';
                  }
                  return `
                    <button type="button" data-cashier-pick="${opt.amount}" ${c.resolved ? 'disabled' : ''} class="btn-3d" style="${st}width:100%;justify-content:space-between;padding:12px 16px;text-align:left;">
                      <div>
                        <div class="font-hanzi" style="font-size:22px;font-weight:900;">${opt.hanzi}</div>
                        <div style="font-size:13px;font-weight:700;opacity:0.9;">${opt.pinyin} ${s.showZhuyin ? `· ${opt.zhuyin}` : ''}</div>
                      </div>
                      ${c.resolved && isTarget ? '<span>✓</span>' : ''}
                    </button>
                  `;
                })
                .join('')}
            </div>

            ${
              c.resolved
                ? `<div class="badge-pill" style="width:100%;justify-content:center;padding:9px;background:${c.wasCorrect ? '#E6F4EE' : '#FCECEB'};color:${c.wasCorrect ? 'var(--accent-jade)' : 'var(--accent-main)'};font-size:14px;">
                    ${c.wasCorrect ? `Chuẩn xác! +${formatNTD(total)} (謝謝光臨！)` : c.timedOut ? 'Hết giờ đọc giá, khách bỏ đi...' : 'Đọc sai giá, khách bỏ đi...'}
                  </div>`
                : ''
            }

            <div class="retro-card-sm" style="padding:8px 10px;text-align:center;font-size:12px;background:var(--panel-bg-alt);">
              <div class="font-hanzi" style="font-weight:900;">一 1 · 二 2 · 三 3 · 四 4 · 五 5 · 六 6 · 七 7 · 八 8 · 九 9 · 十 10</div>
              <div class="font-hanzi" style="font-weight:800;color:var(--accent-jade);margin-top:2px;">十三 = 10 + 3 = 13 · 三十 = 3 × 10 = 30 · 兩塊 = NT$2</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // Grammar Tip Modal
  const hasGrammarModal = Boolean(container.querySelector('#shop-grammar-modal'));
  const tipObj = sh.activeGrammarTip ? GRAMMAR_TIPS[sh.activeGrammarTip] : null;
  const grammarModalHtml = tipObj
    ? `
      <div class="modal-backdrop">
        <div id="shop-grammar-modal" class="retro-card modal-card ${hasGrammarModal ? '' : 'animate-pop-in'}">
          <div class="modal-header" style="background:var(--accent-gold);color:#3B2313;">
            <span class="font-signboard" style="font-size:18px;font-weight:900;">🐰 福兔小教室 · Mẹo tiếng Hoa thực chiến</span>
          </div>
          <div class="modal-body-scroll stack-md">
            <div style="display:flex;align-items:center;gap:12px;">
              ${renderLuckyRabbitSvg({ mood: 'cheering', size: 'sm', showBubble: true, bubbleText: '小教室！' })}
              <div>
                <div class="font-hanzi" style="font-size:19px;font-weight:900;color:var(--accent-main);">${tipObj.titleHanzi}</div>
                <div style="font-size:14px;font-weight:800;">${tipObj.titleVi}</div>
              </div>
            </div>
            <div class="retro-card-sm" style="padding:12px;font-size:14px;line-height:1.55;">${escapeHtml(tipObj.bodyVi)}</div>
            <div class="retro-card-sm flex-row-between" style="padding:12px;background:#E6F4EE;border-color:var(--accent-jade);">
              <div>
                <div class="font-hanzi" style="font-size:18px;font-weight:900;">${tipObj.exampleHanzi}</div>
                <div style="font-size:13px;font-weight:800;color:var(--accent-jade);">${tipObj.examplePinyin}</div>
                ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:12px;">${tipObj.exampleZhuyin}</div>` : ''}
                <div style="font-size:13px;">${tipObj.exampleVi}</div>
              </div>
              <button type="button" data-speak-text="${escapeHtml(tipObj.exampleHanzi)}" class="btn-3d btn-gold">🔊</button>
            </div>
            <button type="button" data-close-grammar="${tipObj.id}" class="btn-3d btn-jade" style="width:100%;">Đã hiểu! · 懂了！</button>
          </div>
        </div>
      </div>
    `
    : '';

  // Radical Inspector Modal
  const hasInspectModal = Boolean(container.querySelector('#shop-inspect-modal'));
  const inspectModalHtml = sh.inspectItem
    ? `
      <div class="modal-backdrop">
        <div id="shop-inspect-modal" class="retro-card modal-card ${hasInspectModal ? '' : 'animate-pop-in'}">
          <div class="modal-header" style="background:var(--accent-jade);">
            <span class="font-hanzi" style="font-weight:900;">🔍 拆字 · Phân tích Bộ thủ (${sh.inspectItem.hanzi})</span>
            <button type="button" data-action="close-inspect" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
          </div>
          <div class="modal-body-scroll stack-md" style="text-align:center;">
            <div class="font-hanzi" style="font-size:38px;font-weight:900;">${sh.inspectItem.hanzi}</div>
            <div style="font-weight:800;color:var(--accent-jade);">${sh.inspectItem.pinyin} ${s.showZhuyin ? `· ${sh.inspectItem.zhuyin}` : ''}</div>
            <div style="font-weight:800;">${escapeHtml(sh.inspectItem.meaning_vi)}</div>
            <div class="hud-group" style="justify-content:center;">
              ${(sh.inspectItem.radicals || [])
                .map((r) => `<span class="badge-pill" style="background:#FFFDF7;"><strong class="font-hanzi">${r.char}</strong>: ${escapeHtml(r.name_vi)}</span>`)
                .join('')}
            </div>
            <div style="font-size:14px;">💡 ${escapeHtml(sh.inspectItem.mnemonic_vi)}</div>
            <button type="button" data-speak-text="${escapeHtml(sh.inspectItem.hanzi)}" class="btn-3d btn-gold">🔊 Nghe phát âm</button>
          </div>
        </div>
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="interior-scroll-page">
      <div class="interior-room-frame">
        ${cashierModalHtml}
        ${grammarModalHtml}
        ${inspectModalHtml}

        <!-- Compact Single-Row Shift Status, Speed Control Pill & Closing Grace Alert Bar -->
        <div class="retro-card-sm flex-row-between shop-shift-bar" style="padding:6px 14px;flex-shrink:0;gap:8px;flex-wrap:nowrap;">
          <div class="hud-group" style="gap:6px;flex-wrap:nowrap;min-width:0;overflow:hidden;">
            <div style="display:flex;flex-direction:column;gap:2px;flex-shrink:0;">
              <span class="badge-pill" style="background:#1F2937;color:#F2B749;font-family:monospace;font-size:15px;padding:3px 12px;white-space:nowrap;">
                🕒 <span id="shop-clock-label">${formatClock(sh.minutesElapsed)}</span> / 22:00
              </span>
              <div style="height:4px;border-radius:99px;background:#E5D4B3;overflow:hidden;border:1px solid #4A3525;">
                <div id="shop-clock-progress-fill" style="width:100%;height:100%;background:var(--accent-jade);transform-origin:left center;transform:scaleX(${Math.max(0, Math.min(1, sh.minutesElapsed / SHIFT_TOTAL_MINUTES)).toFixed(4)});will-change:transform;"></div>
              </div>
            </div>

            <!-- Compact 3-State Shift Speed Control Pill (⏸ | 1× | 1.5×) -->
            <div id="shop-speed-pill" style="display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;border:2px solid #4A3525;background:#FFFDF7;flex-shrink:0;touch-action:manipulation;">
              ${[
                { val: 0, label: '⏸', title: 'Tạm dừng ca bán hàng' },
                { val: 1, label: '1×', title: 'Nhịp học chuẩn (3.5 phút/ngày)' },
                { val: 1.5, label: '1.5×', title: 'Nhịp nhanh hơn cho từ quen' },
              ]
                .map((opt) => {
                  const active = sh.speedMultiplier === opt.val;
                  return `<button type="button" data-shop-speed="${opt.val}" title="${opt.title}" style="border:none;border-radius:999px;padding:3px 9px;font-size:13px;line-height:1.1;touch-action:manipulation;white-space:nowrap;background:${active ? (opt.val === 0 ? '#D97706' : '#1B7A56') : 'transparent'};color:${active ? '#FFFDF7' : '#3B2313'};">${opt.label}</button>`;
                })
                .join('')}
            </div>

            <span id="shop-pause-indicator" class="badge-pill" style="display:${sh.speedMultiplier === 0 ? 'inline-flex' : 'none'};background:#FEF3C7;color:#B45309;font-size:12.5px;padding:3px 9px;white-space:nowrap;flex-shrink:0;">
              ${sh.speedMultiplier === 0 ? '⏸ Đã tạm dừng' : ''}
            </span>

            <span class="badge-pill" style="background:var(--panel-bg-alt);font-size:14px;padding:4px 10px;white-space:nowrap;flex-shrink:0;">Khách: ${sh.stats.customersTotal}/${QUOTA_CUSTOMERS}</span>
            <span class="badge-pill" style="background:#E6F4EE;color:var(--accent-jade);font-size:14px;padding:4px 10px;white-space:nowrap;flex-shrink:0;">Ca: ${formatNTD(sh.stats.revenue + sh.stats.tips + sh.stats.loyalBonus)}</span>
            ${
              sh.activeThief
                ? `<button type="button" data-action="stop-thief" class="btn-3d btn-red thief-alert-pulse font-hanzi" style="padding:4px 12px;font-size:14px;white-space:nowrap;">⚠️ 有小偷 (<span id="thief-timer-sec">${sh.activeThief.timeLeft.toFixed(1)}s</span>) — 大喊「站住！」</button>`
                : sh.doorsClosed && sh.agents.length > 0
                  ? `<span class="badge-pill font-hanzi" style="background:#FEF3C7;color:#B45309;font-size:13.5px;padding:4px 10px;white-space:nowrap;">🌙 即將打烊 · Chờ khách cuối thanh toán</span>`
                  : sh.guardBanner
                    ? `<span class="badge-pill" style="background:#E6F4EE;color:var(--accent-jade);font-size:13.5px;padding:4px 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(sh.guardBanner)}</span>`
                    : sh.toast
                      ? `<span class="badge-pill" style="background:${sh.toast.tone === 'good' ? '#E6F4EE' : sh.toast.tone === 'bad' ? '#FCECEB' : '#FEF3C7'};color:${sh.toast.tone === 'bad' ? 'var(--accent-main)' : 'var(--accent-jade)'};font-size:13.5px;padding:4px 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(sh.toast.text)}</span>`
                      : ''
            }
          </div>
          <button type="button" data-action="close-shop" class="btn-3d btn-red font-hanzi" style="padding:6px 13px;font-size:14.5px;white-space:nowrap;flex-shrink:0;">🏮 提前打烊 · Đóng cửa sớm</button>
        </div>

        <!-- 4-Zone Horizontal Storefront (Large Zero-Scroll 3-Tier Wooden Shelves + Mint Glass Fridge + Cashier) -->
        <div class="shop-four-zone-grid">
          <!-- Zone 1 (Left 26.5%): 熱賣 · Bán chạy -->
          <div class="cabinet-zone-wrap">
            <div class="cabinet-top-sign font-signboard" style="background:#C83E37;">熱賣 · Bán chạy</div>
            <div class="wood-cabinet-frame">
              ${renderCabinetTiers(shelfHot, { isFridge: false })}
            </div>
          </div>

          <!-- Zone 2 (Center-Left 26.5%): 新貨 · Hàng mới -->
          <div class="cabinet-zone-wrap">
            <div class="cabinet-top-sign font-signboard" style="background:#1B7A56;">新貨 · Hàng mới</div>
            <div class="wood-cabinet-frame">
              ${renderCabinetTiers(shelfNew, { isFridge: false })}
            </div>
          </div>

          <!-- Zone 3 (Center-Right 21.5%): 冷飲 · Đồ lạnh (Mint Glass Fridge) -->
          <div class="cabinet-zone-wrap">
            <div class="cabinet-top-sign font-signboard" style="background:#1B7A56;">冷飲 · Đồ lạnh</div>
            <div class="fridge-cabinet-frame">
              ${renderCabinetTiers(fridgeDrinks, { isFridge: true })}
            </div>
          </div>

          <!-- Zone 4 (Far Right 24.5%): 收銀台 Cashier Counter -->
          <div class="retro-card shop-zone-col" style="background:#FAF3E0;">
            <div class="modal-header" style="padding:6px 10px;gap:6px;flex-wrap:nowrap;background:#4A3525;">
              <span class="font-signboard" style="font-size:clamp(14px, 1.15vw, 17px);font-weight:900;color:#F2B749;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🧾 收銀台 · Thu ngân</span>
              <button type="button" data-action="open-news" class="btn-3d btn-gold font-hanzi" style="padding:3px 8px;font-size:12.5px;white-space:nowrap;flex-shrink:0;">📰 日報</button>
            </div>
            <div class="shop-cashier-body" style="padding:8px 10px;flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-between;gap:6px;overflow:hidden;">
              <div class="speech-bubble-puffy font-hanzi shop-cashier-speech" style="background:#FEF3C7;color:#14532D;border-color:#1B7A56;font-size:12.5px;line-height:1.25;padding:4px 8px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex-shrink:0;">「${escapeHtml(sh.shopkeeperSpeech)}」</div>
              <div class="shop-cashier-counter-row" style="display:flex;align-items:flex-end;justify-content:space-between;gap:6px;min-width:0;flex-shrink:0;">
                <div class="shop-cashier-avatar" style="display:flex;flex-direction:column;align-items:center;flex-shrink:0;min-width:0;">
                  ${renderPlayerAvatarSvg(s.playerAvatar, { size: 78, facing: 'left', showShadow: false })}
                </div>
                <div class="retro-card-sm shop-cashier-register" style="flex:1;min-width:0;padding:8px 8px;background:#1F2937;color:#86EFAC;text-align:right;font-family:monospace;overflow:hidden;">
                  <div style="font-size:10.5px;color:#FDE68A;white-space:nowrap;">CASH REGISTER</div>
                  <div style="font-size:clamp(15px, 1.3vw, 20px);font-weight:900;white-space:nowrap;">${sh.lastRegisterAmount ? formatNTD(sh.lastRegisterAmount) : 'NT$ ---'}</div>
                </div>
              </div>

              <div class="shop-cashier-queue-wrap" style="flex:1;min-height:0;overflow-y:${cashierList.length > 2 ? 'auto' : 'hidden'};display:flex;flex-direction:column;justify-content:center;gap:6px;">
                ${
                  cashierList.length === 0
                    ? `<div class="retro-card-sm" style="padding:8px 10px;text-align:center;font-size:13px;line-height:1.35;opacity:0.9;background:#FFFDF7;">Khách nhận đủ hàng sẽ sang đây hỏi <strong class="font-hanzi">「多少錢？」</strong></div>`
                    : cashierList
                        .map((entry) => {
                          const item = VOCAB_MAP[entry.order.itemId];
                          return `
                          <button type="button" data-open-cashier="${entry.order.orderId}" class="btn-3d btn-gold" style="width:100%;justify-content:space-between;padding:7px 10px;font-size:14.5px;">
                            <span class="font-hanzi">${entry.order.customer.nameHanzi} · ${item?.hanzi || ''}×${entry.order.quantity}</span>
                            <span class="badge-pill font-hanzi" style="background:#1B7A56;color:#FFFDF7;font-size:13px;white-space:nowrap;">多少錢？ →</span>
                          </button>
                        `;
                        })
                        .join('')
                }
              </div>
            </div>
          </div>
        </div>

        <!-- One-Way Left-to-Right Customer Walkway (Responsive height so 1280x720 fits with zero internal scrollbars or bubble clipping) -->
        <div class="shop-floor-walkway" style="height:clamp(170px, 24.5dvh, 204px);">
          <div class="badge-pill font-hanzi" style="position:absolute;left:1%;top:6px;background:#1B7A56;color:#FFFDF7;z-index:10;font-size:12.5px;padding:2px 8px;">
            入口 · Lối vào →
          </div>
          <div class="badge-pill font-hanzi" style="position:absolute;right:1%;top:6px;background:#D97706;color:#FFFDF7;z-index:10;font-size:12.5px;padding:2px 8px;">
            出口 · Lối ra →
          </div>
          <div style="position:absolute;left:64%;top:6px;font-size:13.5px;font-weight:900;color:#2A180D;opacity:0.86;" class="font-hanzi">🧾 Khu vực 收銀台</div>

          ${sh.agents
            .map((a) => {
              const sel = activeEntry?.order.orderId === a.order.orderId;
              const isWalking = a.state === 'entering' || (a.state === 'to_cashier' && a.xPct < CASHIER_SLOT_X) || a.state === 'leaving';
              let bubbleHtml = '';
              if (a.state === 'ordering') {
                const txt = a.wrongReaction
                  ? '不是這個！'
                  : a.order.isLoyal && !sh.showMeaningVi && !a.switchedNotice
                    ? '🎧 熟客點單'
                    : a.order.sentenceHanzi;
                bubbleHtml = `<div class="speech-bubble-puffy font-hanzi" style="position:absolute;bottom:97%;left:50%;transform:translateX(-50%);white-space:nowrap;max-width:165px;overflow:hidden;text-overflow:ellipsis;padding:3px 9px;font-size:14.5px;line-height:1.25;color:#1F1108;${a.wrongReaction ? 'background:#FCECEB;color:#C83E37;border-color:#C83E37;' : sel ? 'border-color:#1B7A56;background:#FFFDF7;' : ''}">「${escapeHtml(txt)}」</div>`;
              } else if (a.state === 'to_cashier') {
                bubbleHtml = `<div class="speech-bubble-puffy font-hanzi animate-chest-pulse" style="position:absolute;bottom:97%;left:50%;transform:translateX(-50%);white-space:nowrap;padding:3px 9px;font-size:15px;line-height:1.25;background:#FEF3C7;color:#C83E37;">「多少錢？」</div>`;
              } else if (a.state === 'leaving' && a.leaveBadge) {
                bubbleHtml = `<div class="badge-pill" style="position:absolute;bottom:97%;left:50%;transform:translateX(-50%);white-space:nowrap;background:#FFFDF7;color:#1B7A56;font-size:13.5px;padding:2px 8px;">${escapeHtml(a.leaveBadge)}</div>`;
              }
              const clickAttr =
                a.state === 'to_cashier'
                  ? `data-open-cashier="${a.order.orderId}"`
                  : a.state === 'ordering'
                    ? `data-select-cust="${a.order.orderId}"`
                    : '';
              return `
                <div data-shop-agent="${a.order.orderId}" ${clickAttr} style="position:absolute;bottom:4px;left:${a.xPct.toFixed(1)}%;transform:translateX(-50%);cursor:${clickAttr ? 'pointer' : 'default'};z-index:${sel ? 25 : 18};transition:left 0.1s linear;" title="Chạm vào khách để xem Pinyin, nghe đọc & báo hết hàng">
                  ${bubbleHtml}
                  <div class="${isWalking ? 'animate-customer-walk' : ''}" style="${sel ? 'filter:drop-shadow(0 0 10px rgba(27,122,86,0.72));' : ''}">
                    ${renderFullBodyPersonSvg(a.order.customer, { size: 92, walking: isWalking, facing: 'right' })}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <!-- Floating Customer Order Popover Modal (Appears ONLY on tapping a customer, extra large crisp font) -->
        ${
          sh.customerPopupOpen && activeEntry
            ? `
              <div id="shop-cust-popover" class="customer-tap-popover-wrap ${container.querySelector('#shop-cust-popover') ? '' : 'animate-pop-in'}">
                <div class="customer-tap-popover-card">
                  <div class="flex-row-between">
                    <span class="font-hanzi" style="font-size:21px;font-weight:900;color:#1B7A56;">
                      ${escapeHtml(activeEntry.order.customer.nameHanzi)}${activeEntry.order.isLoyal ? ' ★ 熟客 ♥' : ''}
                    </span>
                    <div class="hud-group" style="gap:6px;">
                      ${activeEntry.patienceExpired ? `<span class="badge-pill" style="background:#FCECEB;color:#C83E37;font-size:14px;">không có tip</span>` : ''}
                      <button type="button" data-action="close-cust-popup" class="btn-3d btn-cream" style="padding:4px 12px;font-size:16px;">✕</button>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                    <div class="font-hanzi" style="font-size:30px;font-weight:900;color:#1F1108;line-height:1.25;">
                      ${escapeHtml(activeEntry.order.sentenceHanzi)}
                    </div>
                    <button type="button" data-speak-text="${escapeHtml(activeEntry.order.sentenceHanzi)}" class="customer-tap-speaker-btn" title="Nghe phát âm tiếng Đài Loan">
                      🔊
                    </button>
                  </div>
                  <div style="font-size:20px;font-weight:800;color:#1B7A56;margin-top:-2px;">
                    ${escapeHtml(activeEntry.order.sentencePinyin)}
                  </div>
                  ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:17px;color:#4A3525;margin-top:-4px;">${escapeHtml(activeEntry.order.sentenceZhuyin)}</div>` : ''}
                  ${
                    sh.showMeaningVi
                      ? `<div class="retro-card-sm" style="padding:10px 14px;background:#DCFCE7;border-color:#1B7A56;color:#14532D;font-size:18px;font-weight:900;">
                          🇻🇳 ${escapeHtml(activeEntry.order.sentenceVi)}
                        </div>`
                      : ''
                  }
                  <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:10px;margin-top:2px;">
                    <button type="button" data-action="oos-switch" class="btn-3d font-hanzi" style="background:#FCE8A8;color:#1F1108;padding:11px 14px;font-size:18px;">
                      賣完了 · Hết hàng
                    </button>
                    <button type="button" data-action="toggle-meaning" class="btn-3d btn-cream" style="padding:11px 14px;font-size:18px;">
                      ${sh.showMeaningVi ? 'Ẩn nghĩa' : 'Xem nghĩa'}
                    </button>
                  </div>
                </div>
                <div class="customer-tap-hint-bar" style="font-size:16px;">
                  Chạm vào món khách gọi trên kệ hoặc tủ lạnh
                </div>
              </div>
            `
            : ''
        }
      </div>
    </div>
  `;

  container.onclick = (e) => {
    const spdBtn = e.target.closest('[data-shop-speed]');
    if (spdBtn) {
      const nextSpd = Number(spdBtn.getAttribute('data-shop-speed'));
      if ([0, 1, 1.5].includes(nextSpd)) {
        sh.speedMultiplier = nextSpd;
        // Zero-jitter in-place speed pill update (never rebuild shop DOM!)
        container.querySelectorAll('[data-shop-speed]').forEach((b) => {
          const val = Number(b.getAttribute('data-shop-speed'));
          const active = val === nextSpd;
          b.style.background = active ? (val === 0 ? '#D97706' : '#1B7A56') : 'transparent';
          b.style.color = active ? '#FFFDF7' : '#3B2313';
        });
        const pEl = container.querySelector('#shop-pause-indicator');
        if (pEl) {
          pEl.textContent = nextSpd === 0 ? '⏸ Đã tạm dừng' : '';
          pEl.style.display = nextSpd === 0 ? 'inline-flex' : 'none';
        }
      }
      return;
    }

    const speakBtn = e.target.closest('[data-speak-text]');
    if (speakBtn) {
      soundEngine.speakChinese(speakBtn.getAttribute('data-speak-text'));
      return;
    }

    const inspectEl = e.target.closest('[data-inspect]');
    if (inspectEl) {
      e.stopPropagation();
      const id = inspectEl.getAttribute('data-inspect');
      sh.inspectItem = VOCAB_MAP[id] || null;
      renderShopScreen(container, callbacks);
      return;
    }

    const closeGram = e.target.closest('[data-close-grammar]');
    if (closeGram) {
      markGrammarTipSeen(closeGram.getAttribute('data-close-grammar'));
      sh.activeGrammarTip = null;
      renderShopScreen(container, callbacks);
      return;
    }

    const act = e.target.closest('[data-action]')?.getAttribute('data-action');
    if (act === 'close-inspect') {
      sh.inspectItem = null;
      renderShopScreen(container, callbacks);
      return;
    }
    if (act === 'toggle-speed') {
      setGameSpeed(s.gameSpeed === 1 ? 2 : 1);
      return;
    }
    if (act === 'close-shop') {
      const unpaidCount = sh.agents.filter((a) => a.state !== 'leaving').length + (sh.activeCashier ? 1 : 0);
      if (unpaidCount > 0 && !sh.confirmEarlyClose) {
        sh.confirmEarlyClose = true;
        soundEngine.playSfx('error');
        sh.toast = {
          text: `⚠️ Còn ${unpaidCount} khách chưa tính tiền! Hãy tính tiền hết ở 收銀台 (hoặc bấm 打烊 lần nữa để đóng sớm).`,
          tone: 'warn',
        };
        renderShopScreen(container, callbacks);
        return;
      }
      soundEngine.playSfx('stamp');
      endShiftNow();
      return;
    }
    if (act === 'stop-thief' && sh.activeThief) {
      soundEngine.speakChinese('站住！', 0.88);
      soundEngine.playSfx('coin');
      sh.activeThief = null;
      sh.stats.thievesStopped += 1;
      sh.stats.reputationEarned += 5;
      sh.toast = { text: '👏 Đuổi trộm thành công! Giữ được hàng & +5 Uy tín!', tone: 'good' };
      renderShopScreen(container, callbacks);
      return;
    }
    if (act === 'close-cust-popup') {
      sh.customerPopupOpen = false;
      renderShopScreen(container, callbacks);
      return;
    }
    if (act === 'toggle-meaning') {
      sh.showMeaningVi = !sh.showMeaningVi;
      renderShopScreen(container, callbacks);
      return;
    }
    if (act === 'open-news') {
      callbacks.onOpenNewspaper();
      return;
    }
    if (act === 'oos-switch' && activeEntry) {
      handleOosSwitch(activeEntry, container, callbacks);
      return;
    }

    const selCust = e.target.closest('[data-select-cust]');
    if (selCust) {
      const oid = selCust.getAttribute('data-select-cust');
      const togglingSame = sh.selectedOrderId === oid && sh.customerPopupOpen;
      sh.selectedOrderId = oid;
      sh.customerPopupOpen = !togglingSame;
      sh.showMeaningVi = false;
      const found = getOrderingAgents().find((x) => x.order.orderId === oid);
      if (found && sh.customerPopupOpen) soundEngine.speakChinese(found.order.sentenceHanzi);
      renderShopScreen(container, callbacks);
      return;
    }

    const shelfBtn = e.target.closest('[data-shelf]');
    if (shelfBtn && activeEntry && !sh.activeCashier) {
      handleShelfPick(shelfBtn.getAttribute('data-shelf'), activeEntry, container, callbacks);
      return;
    }

    const openCash = e.target.closest('[data-open-cashier]');
    if (openCash) {
      const oid = openCash.getAttribute('data-open-cashier');
      const entry = getCashierAgents().find((x) => x.order.orderId === oid);
      if (entry) {
        const item = VOCAB_MAP[entry.order.itemId];
        if (!item) return;
        const maxSeconds = s.storeTier >= 3 ? 13 : 10;
        const total = item.sell_price * entry.order.quantity;
        sh.lastRegisterAmount = total;
        sh.activeCashier = {
          order: entry.order,
          item,
          patienceExpired: entry.patienceExpired,
          choices: generatePriceChoices(total),
          timeLeft: maxSeconds,
          maxSeconds,
          resolved: false,
          pickedAmount: null,
          wasCorrect: false,
          timedOut: false,
        };
        soundEngine.playSfx('open');
        void soundEngine.enqueueSpeech('多少錢？', { rate: 0.82, fallbackDurationMs: 1100 });
        renderShopScreen(container, callbacks);
      }
      return;
    }

    const pickCash = e.target.closest('[data-cashier-pick]');
    if (pickCash && sh.activeCashier && !sh.activeCashier.resolved) {
      resolveCashier(Number(pickCash.getAttribute('data-cashier-pick')), false, container, callbacks);
    }
  };
}

function handleShelfPick(itemId, activeEntry, container, callbacks) {
  const s = getState();
  const stock = s.inventory[itemId] ?? 0;

  if (itemId !== activeEntry.order.itemId) {
    soundEngine.playSfx('error');
    soundEngine.speakChinese('不是這個。', 0.78);
    recordWordPractice(activeEntry.order.itemId, false);
    sh.shakeShelfId = itemId;
    activeEntry.wrongReaction = true;
    sh.toast = { text: 'Khách nói 「不是這個。」 (Không phải món này!)', tone: 'bad' };
    renderShopScreen(container, callbacks);
    window.setTimeout(() => {
      if (!sh) return;
      sh.shakeShelfId = null;
      activeEntry.wrongReaction = false;
      renderShopScreen(container, callbacks);
    }, 950);
    return;
  }

  if (stock <= 0) {
    soundEngine.playSfx('error');
    sh.toast = {
      text: 'Món này đã hết (×0)! Hãy chạm vào khách rồi bấm 「賣完了 · Hết hàng」!',
      tone: 'warn',
    };
    renderShopScreen(container, callbacks);
    return;
  }

  // One-click full delivery: deliver the entire requested quantity in a single tap
  const needed = Math.max(1, activeEntry.order.quantity - activeEntry.deliveredUnits);
  const deliverQty = Math.min(stock, needed);
  deductInventory(itemId, deliverQty);
  recordWordPractice(itemId, true);
  soundEngine.playSfx('pick');

  const partialStock = deliverQty < needed;
  if (partialStock) {
    activeEntry.order.quantity = activeEntry.deliveredUnits + deliverQty;
  }
  activeEntry.deliveredUnits = activeEntry.order.quantity;

  // Transition customer rightward to 收銀台 immediately!
  advanceCustomerDialogueState(activeEntry, 'DELIVERED');
  sh.customerPopupOpen = false;
  sh.showMeaningVi = false;
  sh.shopkeeperSpeech = '請到收銀台結帳！';
  sh.toast = {
    text: partialStock
      ? `Kệ chỉ còn ${deliverQty} ${VOCAB_MAP[itemId]?.hanzi} — đã giao hết! ${activeEntry.order.customer.nameHanzi} sang 收銀台 tính tiền!`
      : `Đã giao đủ ${activeEntry.order.quantity} ${VOCAB_MAP[itemId]?.hanzi}! ${activeEntry.order.customer.nameHanzi} sang 收銀台 tính tiền!`,
    tone: 'good',
  };
  const nextOrd = getOrderingAgents()[0];
  sh.selectedOrderId = nextOrd?.order.orderId ?? null;
  if (nextOrd) void soundEngine.enqueueSpeech(nextOrd.order.sentenceHanzi, { rate: 0.78, fallbackDurationMs: 1400 });
  renderShopScreen(container, callbacks);
}

function handleOosSwitch(activeEntry, container, callbacks) {
  const s = getState();
  const currentStock = s.inventory[activeEntry.order.itemId] ?? 0;
  if (currentStock > 0) {
    soundEngine.playSfx('error');
    sh.toast = { text: 'Món này vẫn còn trên kệ! Hãy tìm và giao cho khách nhé.', tone: 'warn' };
    renderShopScreen(container, callbacks);
    return;
  }

  soundEngine.speakChinese('賣完了，對不起！');
  const altIds = Object.keys(s.learnedWords || {}).filter(
    (id) => id !== activeEntry.order.itemId && (s.inventory[id] ?? 0) > 0 && VOCAB_MAP[id]
  );

  if (altIds.length === 0) {
    sh.stats.customersTotal += 1;
    sh.stats.outOfStockCount += 1;
    sh.stats.walkaways += 1;
    if (activeEntry.order.isLoyal) sh.stats.loyalTotal += 1;
    activeEntry.state = 'leaving';
    activeEntry.leaveBadge = '賣完了...';
    scheduleReplacementAfterCheckout(sh);
    const nextOrd = getOrderingAgents()[0];
    sh.selectedOrderId = nextOrd?.order.orderId ?? null;
    sh.toast = { text: 'Tiệm đã bán sạch hàng! Bạn có thể bấm 打烊 để chốt sổ.', tone: 'warn' };
    renderShopScreen(container, callbacks);
    return;
  }

  const altItem = VOCAB_MAP[altIds[Math.floor(Math.random() * altIds.length)]];
  const mw = MEASURE_WORDS[altItem.measure_word];
  activeEntry.order = {
    ...activeEntry.order,
    itemId: altItem.id,
    quantity: 1,
    sentenceHanzi: `對！對不起，我想買一${mw.hanzi}${altItem.hanzi}。`,
    sentencePinyin: `Duì! Duìbùqǐ, wǒ xiǎng mǎi yī ${mw.pinyin} ${altItem.pinyin}.`,
    sentenceZhuyin: `ㄉㄨㄟˋ！ㄉㄨㄟˋ ㄅㄨˋ ㄑㄧˇ，ㄨㄛˇ ㄒㄧㄤˇ ㄇㄞˇ ㄧ ${mw.zhuyin} ${altItem.zhuyin}。`,
    sentenceVi: `À đúng rồi! Xin lỗi, vậy tôi muốn mua 1 ${mw.vi} ${altItem.meaning_vi}.`,
  };
  activeEntry.deliveredUnits = 0;
  activeEntry.switchedNotice = true;
  sh.toast = { text: `Khách đổi sang mua ${altItem.hanzi}!`, tone: 'good' };
  void soundEngine.enqueueSpeech(activeEntry.order.sentenceHanzi, { rate: 0.78, fallbackDurationMs: 1400 });
  renderShopScreen(container, callbacks);
}

function resolveCashier(pickedAmount, timedOut, container, callbacks) {
  const c = sh.activeCashier;
  if (!c || c.resolved) return;
  const s = getState();
  const total = c.item.sell_price * c.order.quantity;
  const isCorrect = !timedOut && pickedAmount === total;
  c.resolved = true;
  c.pickedAmount = pickedAmount;
  c.wasCorrect = isCorrect;
  c.timedOut = timedOut;

  const chosenOpt = c.choices.find((o) => o.amount === total);
  if (isCorrect) {
    soundEngine.playSfx('cashier');
    if (chosenOpt) void soundEngine.enqueueSpeech(`${chosenOpt.hanzi}，謝謝光臨！`, { rate: 0.82, fallbackDurationMs: 1200 });
  } else {
    soundEngine.playSfx('error');
  }

  const agent = sh.agents.find((a) => a.order.orderId === c.order.orderId);

  sh.stats.cashierTotal += 1;
  sh.stats.customersTotal += 1;
  if (c.order.isLoyal) sh.stats.loyalTotal += 1;

  if (isCorrect) {
    const charmBonus = 1 + (s.unlockedLuckyCharms?.length || 0) * 0.05;
    const rawTip = c.patienceExpired ? 0 : Math.max(5, Math.round(total * 0.12));
    const tip = Math.round(rawTip * charmBonus);
    const loyalBonus = c.order.isLoyal && !c.patienceExpired ? 15 : 0;

    sh.stats.cashierCorrect += 1;
    sh.stats.customersServed += 1;
    if (c.order.isLoyal) sh.stats.loyalSatisfied += 1;
    sh.stats.revenue += total;
    sh.stats.tips += tip + loyalBonus;
    sh.stats.cogs += c.item.buy_price * c.order.quantity;
    sh.stats.reputationEarned += c.order.isLoyal ? 18 : 12;
    sh.stats.salesByItem[c.item.id] = (sh.stats.salesByItem[c.item.id] ?? 0) + c.order.quantity;
    sh.shopkeeperSpeech = '謝謝光臨！';

    if (agent) {
      advanceCustomerDialogueState(agent, 'CHECKOUT_DONE');
      agent.leaveBadge = tip + loyalBonus > 0 ? `♥ +${formatNTD(tip + loyalBonus)} Tip` : '♥ 謝謝！';
    }
    // 1-Out -> 1-In: totalCustomersInStore drops from 3 to 2 -> schedule 1 replacement after 0.9s doorway beat
    scheduleReplacementAfterCheckout(sh);

    const nextStreak = (s.cashierStreakCounter ?? 0) + 1;
    setState({ cashierStreakCounter: nextStreak }, { skipAutoSave: true });
    const questPayload = {
      items_sold: c.order.quantity,
      ntd_earned: total + tip + loyalBonus,
      customers_served: 1,
      cashier_streak: nextStreak,
    };
    if (
      c.item.category === 'drinks' ||
      c.item.category === 'tea_luxury' ||
      c.item.id === 'night_papaya_milk'
    ) {
      questPayload.drinks_sold = c.order.quantity;
    }
    if (c.order.isLoyal) questPayload.loyal_satisfied = 1;
    recordQuestEvent(questPayload);

    sh.toast = {
      text: `Thu ngân chuẩn! +${formatNTD(total)}${tip + loyalBonus > 0 ? ` · Tip +${formatNTD(tip + loyalBonus)}` : ''}`,
      tone: 'good',
    };
  } else {
    // Walkaway forfeits potential revenue & minor rep only — return unsold item to shelf & do NOT charge COGS
    sh.stats.walkaways += 1;
    restoreInventory(c.item.id, c.order.quantity);
    sh.shopkeeperSpeech = '不好意思...';
    if (agent) {
      advanceCustomerDialogueState(agent, 'CHECKOUT_DONE');
      agent.leaveBadge = '💢 算錯了...';
    }
    // 1-Out -> 1-In: walkaway also frees a slot -> schedule 1 replacement after 0.9s doorway beat
    scheduleReplacementAfterCheckout(sh);
    setState({ cashierStreakCounter: 0 }, { skipAutoSave: true });
    sh.toast = {
      text: timedOut ? 'Hết giờ đọc giá, khách bỏ đi (hàng giữ lại trên kệ)...' : 'Đọc sai giá, khách bỏ đi (hàng giữ lại trên kệ)...',
      tone: 'bad',
    };
  }

  renderShopScreen(container, callbacks);

  window.setTimeout(() => {
    if (!sh) return;
    sh.activeCashier = null;
    if (sh.stats.customersTotal >= QUOTA_CUSTOMERS) {
      sh.doorsClosed = true;
    }
    if (sh.doorsClosed && sh.agents.length === 0 && !sh.activeThief) {
      endShiftNow();
      return;
    }
    renderShopScreen(container, callbacks);
  }, 1150);
}
