import { CATEGORY_MAP, MEASURE_WORDS } from '../data/categories.js';
import { DAILY_EVENT_MAP, DAILY_EVENTS, NPC_MAP } from '../data/narrative.js';
import {
  DAY1_DRINK_IDS,
  DAY1_FRUIT_IDS,
  DAY1_STARTER_IDS,
  getClearanceWholesalePrice,
  VOCAB_MAP,
  VOCABULARY,
} from '../data/vocabulary.js';
import { escapeHtml, formatNTD } from '../core/format.js';
import { soundEngine } from '../core/soundEngine.js';
import {
  completeWholesalePurchase,
  getState,
  recordWordPractice,
  setScreen,
} from '../core/state.js';
import { renderItemIconSvg } from './itemIcons.js';
import { renderCustomerSvg, renderLuckyRabbitSvg, renderVendorStallIllustrationSvg } from './svgArt.js';

const QUIZ_TYPES = ['image_to_hanzi', 'vi_to_hanzi', 'audio_to_icon', 'hanzi_to_vi'];

function shuffle(arr) {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

let mkt = {
  initDay: -1,
  step: 'shopping_list',
  showDay1Intro: false,
  selectedNewIds: [],
  cartQuantities: {},
  autoRestockedOnce: false,
  autoRestockedCount: 0,
  clearItems: [],
  clearIdx: 0,
  clearChoices: [],
  clearPickedId: null,
  learnIdx: 0,
  learnSubStep: 'flashcard',
  quizType: 'image_to_hanzi',
  quizChoices: [],
  quizSolved: false,
  quizWrongAttempts: 0,
  quizShakeId: null,
};

export function resetMarketViewSession() {
  mkt.initDay = -1;
}

/**
 * Safely applies a validated 福兔 restock proposal into the Market cart UI
 * WITHOUT spending money or mutating persisted game state.
 */
export function applyFutuRestockProposalToMarket(proposal, s = getState()) {
  if (!proposal || proposal.blocked || s?.hasRestockedToday) return false;
  const items = Array.isArray(proposal.items) ? proposal.items : [];
  if (items.length === 0) return false;

  const unlockedSet = new Set(s?.unlockedCategories || ['fruits', 'drinks']);
  const learnedMap = s?.learnedWords || {};
  const nextNewIds = [];
  const nextCart = {};

  for (const entry of items) {
    const id = entry?.id;
    const vocab = id ? VOCAB_MAP[id] : null;
    if (!vocab || !unlockedSet.has(vocab.category)) continue;
    const qty = Math.max(0, Math.floor(Number(entry.qty) || 0));
    if (qty <= 0) continue;

    if (!learnedMap[id]) {
      if (nextNewIds.length < 5 && !nextNewIds.includes(id)) {
        nextNewIds.push(id);
        nextCart[id] = qty;
      }
    } else {
      nextCart[id] = qty;
    }
  }

  if (nextNewIds.length === 0 && Object.keys(nextCart).length === 0) return false;

  mkt.initDay = s.day;
  mkt.showDay1Intro = false;
  mkt.selectedNewIds = nextNewIds;
  mkt.cartQuantities = nextCart;
  mkt.autoRestockedOnce = true;
  mkt.autoRestockedCount = Object.keys(nextCart).length;
  mkt.step = nextNewIds.length > 0 ? 'shopping_list' : 'restock';
  return true;
}

export function isItemOnClearance(itemId, s) {
  return (s?.day ?? 1) >= 2 && Array.isArray(s?.yesterdayLeftoverIds) && s.yesterdayLeftoverIds.includes(itemId);
}

export function getEffectiveWholesalePrice(item, s) {
  if (!item) return 0;
  return getClearanceWholesalePrice(item.buy_price, isItemOnClearance(item.id, s));
}

export function buildSmartMarketRecommendation(s) {
  const isDay1Guided = s.day === 1 && Object.keys(s.learnedWords || {}).length === 0;
  const clearanceSet = new Set(s.day >= 2 ? s.yesterdayLeftoverIds || [] : []);
  const pangVip = (s.npcAffinities?.pang_laoban ?? 0) >= 60;
  const vipMult = pangVip ? 0.9 : 1;

  const learnedItems = Object.keys(s.learnedWords || {})
    .map((id) => VOCAB_MAP[id])
    .filter(Boolean);
  const availableNew = VOCABULARY.filter(
    (item) => (s.unlockedCategories || []).includes(item.category) && !s.learnedWords?.[item.id]
  );

  let budget = Math.max(0, Number(s.money) || 0);
  const recommendedCart = {};
  let outOfStockCount = 0;

  // Priority 1: Out-of-stock learned items (stock === 0)
  const oosLearned = learnedItems
    .filter((it) => (s.inventory?.[it.id] ?? 0) === 0)
    .sort((a, b) => (s.yesterdaySales?.[b.id] ?? 0) - (s.yesterdaySales?.[a.id] ?? 0));
  for (const item of oosLearned) {
    const unitCost = Math.max(1, Math.round(getEffectiveWholesalePrice(item, s) * vipMult));
    const qty = Math.min(4, Math.floor(budget / unitCost));
    if (qty > 0) {
      recommendedCart[item.id] = qty;
      budget -= qty * unitCost;
      outOfStockCount += 1;
    }
  }

  // Priority 2: 30%-off yesterday clearance items (昨日清倉)
  const clearanceLearned = learnedItems.filter(
    (it) => clearanceSet.has(it.id) && !(recommendedCart[it.id] > 0)
  );
  for (const item of clearanceLearned) {
    const curStock = s.inventory?.[item.id] ?? 0;
    const desiredAdd = Math.max(1, Math.min(3, 5 - curStock));
    const unitCost = Math.max(1, Math.round(getEffectiveWholesalePrice(item, s) * vipMult));
    const qty = Math.min(desiredAdd, Math.floor(budget / unitCost));
    if (qty > 0) {
      recommendedCart[item.id] = qty;
      budget -= qty * unitCost;
    }
  }

  // Priority 3: Balanced new unlearned items within remaining budget (max 5/day on Day 2+)
  let recommendedNewIds = [];
  if (isDay1Guided) {
    recommendedNewIds = [...DAY1_STARTER_IDS];
  } else {
    const maxNew = 5;
    const byCategory = new Map();
    for (const item of [...availableNew].sort((a, b) => a.buy_price - b.buy_price)) {
      if (!byCategory.has(item.category)) byCategory.set(item.category, []);
      byCategory.get(item.category).push(item);
    }
    const cats = Array.from(byCategory.keys());
    let round = 0;
    while (recommendedNewIds.length < maxNew && cats.length > 0) {
      let addedInRound = false;
      for (const cat of cats) {
        if (recommendedNewIds.length >= maxNew) break;
        const pool = byCategory.get(cat);
        if (!pool || round >= pool.length) continue;
        const candidate = pool[round];
        const minReserveCost = Math.max(1, Math.round(candidate.buy_price * vipMult * 2));
        if (budget >= minReserveCost || recommendedNewIds.length === 0) {
          recommendedNewIds.push(candidate.id);
          budget = Math.max(0, budget - minReserveCost);
          addedInRound = true;
        }
      }
      if (!addedInRound) break;
      round += 1;
    }
  }

  return {
    recommendedNewIds,
    recommendedCart,
    clearanceIds: Array.from(clearanceSet),
    outOfStockCount,
  };
}

function computeMarketTotals(s) {
  const pangVip = (s.npcAffinities?.pang_laoban ?? 0) >= 60;
  const rawCost = Object.entries(mkt.cartQuantities).reduce((sum, [id, qty]) => {
    const it = VOCAB_MAP[id];
    return sum + (it && qty > 0 ? getEffectiveWholesalePrice(it, s) * qty : 0);
  }, 0);
  const totalCost = pangVip ? Math.round(rawCost * 0.9) : rawCost;
  const remainingBudget = s.money - totalCost;
  return { pangVip, rawCost, totalCost, remainingBudget };
}

function autoFillEmptyOldStock(s, learnedItems, targetStock = 5) {
  let { remainingBudget } = computeMarketTotals(s);
  const pangVip = (s.npcAffinities?.pang_laoban ?? 0) >= 60;
  const discount = pangVip ? 0.9 : 1;

  // Never override items explicitly chosen in today's Step 3 (selectedNewIds)
  const oldItemsOnly = learnedItems.filter((item) => !mkt.selectedNewIds.includes(item.id));

  // Prioritize: 1. completely out-of-stock (stock === 0), 2. 30%-off yesterday clearance, 3. low stock / top sellers
  const prioritized = [...oldItemsOnly].sort((a, b) => {
    const sa = s.inventory[a.id] ?? 0;
    const sb = s.inventory[b.id] ?? 0;
    if ((sa === 0) !== (sb === 0)) return sa === 0 ? -1 : 1;
    const ca = isItemOnClearance(a.id, s);
    const cb = isItemOnClearance(b.id, s);
    if (ca !== cb) return ca ? -1 : 1;
    if (sa !== sb) return sa - sb;
    return (s.yesterdaySales?.[b.id] ?? 0) - (s.yesterdaySales?.[a.id] ?? 0);
  });

  let addedItems = 0;
  for (const item of prioritized) {
    const cur = (s.inventory[item.id] ?? 0) + (mkt.cartQuantities[item.id] ?? 0);
    if (cur >= targetStock) continue;
    const unitCost = Math.max(1, Math.round(getEffectiveWholesalePrice(item, s) * discount));
    const maxAffordable = Math.floor(remainingBudget / unitCost);
    const need = Math.min(targetStock - cur, maxAffordable);
    if (need > 0) {
      mkt.cartQuantities[item.id] = (mkt.cartQuantities[item.id] ?? 0) + need;
      remainingBudget -= need * unitCost;
      addedItems += 1;
    }
  }
  mkt.autoRestockedCount = addedItems;
  return addedItems;
}

function enterRestockStep(s, learnedItems) {
  mkt.step = 'restock';
  const oldItemsOnly = learnedItems.filter((item) => !mkt.selectedNewIds.includes(item.id));
  if (!mkt.autoRestockedOnce && oldItemsOnly.length > 0) {
    mkt.autoRestockedOnce = true;
    autoFillEmptyOldStock(s, oldItemsOnly, 5);
  }
}

function ensureInit() {
  const s = getState();
  if (mkt.initDay === s.day) return;
  const isDay1Guided = s.day === 1 && Object.keys(s.learnedWords || {}).length === 0;
  const smartRec = isDay1Guided
    ? { recommendedNewIds: [...DAY1_STARTER_IDS], recommendedCart: {} }
    : buildSmartMarketRecommendation(s);
  mkt = {
    initDay: s.day,
    step: 'shopping_list',
    showDay1Intro: isDay1Guided,
    selectedNewIds: [...smartRec.recommendedNewIds],
    cartQuantities: { ...smartRec.recommendedCart },
    autoRestockedOnce: Object.keys(smartRec.recommendedCart).length > 0,
    autoRestockedCount: Object.keys(smartRec.recommendedCart).length,
    clearItems: [],
    clearIdx: 0,
    clearChoices: [],
    clearPickedId: null,
    learnIdx: 0,
    learnSubStep: 'flashcard',
    quizType: 'image_to_hanzi',
    quizChoices: [],
    quizSolved: false,
    quizWrongAttempts: 0,
    quizShakeId: null,
  };
  if (isDay1Guided) {
    soundEngine.speakChinese('你好！');
  }
}

function setupClearQuiz(target) {
  const distractors = shuffle(VOCABULARY.filter((v) => v.id !== target.id)).slice(0, 3);
  mkt.clearChoices = shuffle([target, ...distractors]);
  mkt.clearPickedId = null;
}

function setupCompQuiz(targetId, idx) {
  const target = VOCAB_MAP[targetId];
  if (!target) return;
  const distractors = shuffle(VOCABULARY.filter((v) => v.id !== targetId)).slice(0, 3);
  mkt.quizChoices = shuffle([target, ...distractors]);
  mkt.quizSolved = false;
  mkt.quizWrongAttempts = 0;
  mkt.quizShakeId = null;
  mkt.quizType = QUIZ_TYPES[idx % QUIZ_TYPES.length];
  if (mkt.quizType === 'audio_to_icon') {
    soundEngine.speakChinese(target.hanzi);
  }
}

export function renderMarketScreen(container) {
  ensureInit();
  const s = getState();
  const prevStep = container.dataset.marketStep || '';
  const prevScrollEl = prevStep === mkt.step ? container.querySelector('[data-market-scroll="true"]') : null;
  const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;

  // Once-per-day Wholesale Market safeguard
  if (s.hasRestockedToday) {
    container.innerHTML = `
      <div class="interior-scroll-page">
        <div class="interior-room-frame" style="justify-content:center;align-items:center;">
          <div class="retro-card stack-md" style="max-width:540px;padding:26px;text-align:center;">
            ${renderLuckyRabbitSvg({ mood: 'happy', size: 'md', showBubble: true, bubbleText: '已進貨！' })}
            <h2 class="font-signboard" style="margin:0;font-size:24px;color:var(--accent-jade);">✓ 已進貨 · Đã nhập hàng hôm nay</h2>
            <p style="margin:0;font-size:15px;">Mỗi ngày chỉ nhập hàng tại <strong class="font-hanzi">批發市場</strong> 1 lần. Hàng đã lên kệ sẵn sàng — mở tiệm đón khách ngay nhé!</p>
            <div class="flex-row-center" style="gap:12px;">
              <button type="button" data-action="back-street" class="btn-3d btn-cream" style="padding:10px 18px;">← Về 老街</button>
              ${
                !s.shopOpenCompletedToday
                  ? `<button type="button" data-action="go-shop-now" class="btn-3d btn-jade" style="padding:10px 22px;">🏮 開店營業 · Mở tiệm →</button>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>
    `;
    container.onclick = (e) => {
      const act = e.target.closest('[data-action]')?.getAttribute('data-action');
      if (act === 'back-street') setScreen('street');
      else if (act === 'go-shop-now') setScreen('shop');
    };
    return;
  }

  const isDay1Guided = s.day === 1 && Object.keys(s.learnedWords || {}).length === 0;
  const maxSel = isDay1Guided ? 8 : 5;
  const pangVip = (s.npcAffinities?.pang_laoban ?? 0) >= 60;
  const pangNpc = NPC_MAP.pang_laoban;
  const activeEvent = DAILY_EVENT_MAP[s.activeDailyEventId] || DAILY_EVENTS[0];

  const availableNew = VOCABULARY.filter(
    (item) => s.unlockedCategories.includes(item.category) && !s.learnedWords[item.id]
  );
  const learnedItems = Object.keys(s.learnedWords || {})
    .map((id) => VOCAB_MAP[id])
    .filter(Boolean);

  const { totalCost, remainingBudget } = computeMarketTotals(s);
  const clearanceCount =
    s.day >= 2
      ? learnedItems.filter((it) => isItemOnClearance(it.id, s)).length
      : 0;

  const introModalHtml = mkt.showDay1Intro
    ? `
      <div class="modal-backdrop">
        <div class="retro-card modal-card animate-pop-in">
          <div class="modal-header" style="background:var(--accent-jade);">
            <span class="font-signboard" style="font-size:18px;font-weight:900;color:var(--accent-gold);">批發市場 · Gặp Lão Bàng (老闆) Ngày Đầu Tiên</span>
          </div>
          <div class="modal-body-scroll stack-md" style="text-align:center;">
            <div class="flex-row-center" style="align-items:flex-end;gap:16px;">
              <div>
                ${renderCustomerSvg({ ...pangNpc, shirtColor: pangNpc.shirtColor }, 82)}
                <div class="badge-pill font-hanzi" style="background:var(--panel-bg-alt);margin-top:4px;">老闆 · Lão Bàng</div>
              </div>
              ${renderLuckyRabbitSvg({ mood: 'happy', size: 'sm', showBubble: true, bubbleText: '你好！' })}
            </div>
            <div class="retro-card-sm" style="padding:14px;font-size:14px;line-height:1.6;">
              Lão Bàng chào bạn: <strong class="font-hanzi" style="color:var(--accent-main);font-size:17px;">“你好！”</strong>
              <span style="color:var(--accent-jade);font-weight:800;">(Nǐ hǎo · ㄋㄧˇ ㄏㄠˇ · Xin chào)</span>.
              Lão chỉ bán cho ai gọi đúng tên tiếng Hoa, mình học tên từng món trước nhé!
            </div>
            <div class="flex-row-between">
              <button type="button" data-action="hear-nihao" class="btn-3d btn-gold">🔊 Nghe “你好！”</button>
              <button type="button" data-action="close-day1-intro" class="btn-3d btn-jade" style="flex:1;">Bắt đầu chọn hàng →</button>
            </div>
          </div>
        </div>
      </div>
    `
    : '';

  let bodyHtml = '';

  if (mkt.step === 'shopping_list') {
    if (isDay1Guided) {
      const groups = [
        { catId: 'fruits', title: '水果 · Trái cây', ids: DAY1_FRUIT_IDS },
        { catId: 'drinks', title: '飲料 · Đồ uống', ids: DAY1_DRINK_IDS },
      ];
      bodyHtml = `
        <div class="retro-card market-card-shell">
          <div class="market-step-header">
            <div style="min-width:0;flex:1;">
              <h2 class="font-signboard market-step-title">步驟一：購物單 · Giỏ 8 món Ngày 1</h2>
              <div class="market-step-sub">Đã chọn <strong style="color:var(--accent-main);">${mkt.selectedNewIds.length}/8 món</strong> (4 Trái cây + 4 Đồ uống)</div>
            </div>
          </div>
          <div class="market-list-scroll" data-market-scroll="true" style="display:flex;flex-direction:column;gap:8px;">
          <div class="badge-pill market-event-mobile-pill" style="background:#FEF3C7;font-size:12px;width:100%;justify-content:flex-start;">
            📢 <strong class="font-hanzi">${escapeHtml(activeEvent.titleHanzi)}</strong> · ${escapeHtml(activeEvent.hintSummaryVi)}
          </div>
          ${groups
            .map((g) => {
              const items = g.ids.map((id) => VOCAB_MAP[id]).filter(Boolean);
              const pickedCount = items.filter((it) => mkt.selectedNewIds.includes(it.id)).length;
              const cat = CATEGORY_MAP[g.catId];
              return `
                <div class="retro-card-sm" style="padding:10px 12px;background:var(--panel-bg-alt);">
                  <div class="flex-row-between" style="margin-bottom:6px;flex-wrap:nowrap;">
                    <span class="badge-pill font-hanzi" style="background:${cat.bgTint};color:${cat.accentColor};">${g.title}</span>
                    <span style="font-size:12px;font-weight:900;color:var(--accent-jade);flex-shrink:0;">${pickedCount}/${items.length}</span>
                  </div>
                  <div class="grid-4">
                    ${items
                      .map((item) => {
                        const sel = mkt.selectedNewIds.includes(item.id);
                        return `
                          <button type="button" data-toggle-new="${item.id}" class="retro-card-sm market-item-btn" style="padding:8px 10px;text-align:left;display:flex;align-items:center;gap:8px;${sel ? 'background:#E6F4EE;border-color:var(--accent-jade);' : 'background:#FFFDF7;'}">
                            ${renderItemIconSvg(item.id, 38)}
                            <div style="min-width:0;flex:1;">
                              <div class="font-hanzi" style="font-weight:900;font-size:21px;color:#2A180D;">${item.hanzi} ${sel ? '✓' : ''}</div>
                              <div style="font-size:14px;font-weight:800;color:#3B2313;">${escapeHtml(item.meaning_vi)}</div>
                              <div style="font-size:14px;font-weight:900;color:var(--accent-jade);">Nhập ${formatNTD(item.buy_price)}</div>
                            </div>
                          </button>
                        `;
                      })
                      .join('')}
                  </div>
                </div>
              `;
            })
            .join('')}
          </div>
          <div class="market-bottom-bar">
            <button type="button" data-action="suggest" class="btn-3d btn-gold market-cta-btn">✨ Chọn đủ 8 món</button>
            <button type="button" data-action="start-market" ${mkt.selectedNewIds.length === 0 ? 'disabled' : ''} class="btn-3d btn-jade market-cta-btn market-cta-primary">Đi chợ →</button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="retro-card market-card-shell">
          <div class="market-step-header">
            <div style="min-width:0;flex:1;">
              <h2 class="font-signboard market-step-title">步驟一：購物單 · Chọn tối đa 5 món MỚI (${mkt.selectedNewIds.length}/5)</h2>
              <div class="market-step-sub">Hàng cũ đã học nhập lại ở bước sau.${clearanceCount > 0 ? ` <strong style="color:var(--accent-main);">🏷️ ${clearanceCount} món 昨日清倉 -30%!</strong>` : ''}</div>
            </div>
          </div>
          <div class="market-list-scroll" data-market-scroll="true" style="padding-right:2px;">
          <div class="badge-pill market-event-mobile-pill" style="background:#FEF3C7;font-size:12px;width:100%;justify-content:flex-start;margin-bottom:8px;">
            📢 <strong class="font-hanzi">${escapeHtml(activeEvent.titleHanzi)}</strong> · ${escapeHtml(activeEvent.hintSummaryVi)}
          </div>
          ${
            availableNew.length === 0
              ? `<div class="retro-card-sm" style="padding:20px;text-align:center;">Bạn đã học hết từ trong các nhóm đã mở! Hãy bấm <strong>Sang tự động 補貨 hàng cũ</strong> hoặc ghé <strong>營業執照</strong> mở thêm nhóm mới.</div>`
              : `<div class="grid-4">${availableNew
                  .map((item) => {
                    const sel = mkt.selectedNewIds.includes(item.id);
                    const cat = CATEGORY_MAP[item.category];
                    return `
                      <button type="button" data-toggle-new="${item.id}" class="retro-card-sm market-item-btn" style="padding:10px;text-align:left;display:flex;align-items:center;gap:8px;${sel ? 'background:#E6F4EE;border-color:var(--accent-jade);' : 'background:#FFFDF7;'}">
                        ${renderItemIconSvg(item.id, 40)}
                        <div style="min-width:0;flex:1;">
                          <div class="font-hanzi" style="font-weight:900;font-size:21px;color:#2A180D;">${item.hanzi} ${sel ? '✓' : ''}</div>
                          <div style="font-size:14px;font-weight:800;color:#3B2313;">${escapeHtml(item.meaning_vi)}</div>
                          <div style="font-size:14px;font-weight:900;"><span style="color:${cat.accentColor};">${cat.hanzi}</span> · ${formatNTD(item.buy_price)}</div>
                        </div>
                      </button>
                    `;
                  })
                  .join('')}</div>`
          }
          </div>
          <div class="market-bottom-bar">
            ${availableNew.length > 0 ? `<button type="button" data-action="suggest" class="btn-3d btn-gold market-cta-btn">✨ Gợi ý giúp tôi</button>` : ''}
            <button type="button" data-action="start-market" ${mkt.selectedNewIds.length === 0 && learnedItems.length === 0 ? 'disabled' : ''} class="btn-3d btn-jade market-cta-btn market-cta-primary">
              ${mkt.selectedNewIds.length > 0 ? 'Bắt đầu nhập hàng mới →' : 'Sang tự động 補貨 hàng cũ →'}
            </button>
          </div>
        </div>
      `;
    }
  } else if (mkt.step === 'clear_stock') {
    const target = mkt.clearItems[mkt.clearIdx];
    const answered = mkt.clearPickedId !== null;
    bodyHtml = `
      <div class="market-list-scroll" data-market-scroll="true" style="display:flex;flex-direction:column;padding:4px 0;">
      <div class="retro-card stack-md" style="width:100%;max-width:760px;margin:auto;padding:20px;">
        <div class="flex-row-between">
          <span class="badge-pill" style="background:var(--accent-main);color:#FFFDF7;">步驟二：清倉 ôn tập (${mkt.clearIdx + 1}/${mkt.clearItems.length})</span>
          <span style="font-size:12px;">Nhìn phiên âm → Chọn đúng chữ Phồn thể</span>
        </div>
        <div class="retro-card-sm" style="padding:20px;text-align:center;">
          <div style="font-size:24px;font-weight:900;color:var(--accent-jade);">${escapeHtml(target.pinyin)}</div>
          ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:18px;font-weight:800;margin-top:4px;">${escapeHtml(target.zhuyin)}</div>` : ''}
          <div style="font-size:12px;opacity:0.8;margin-top:4px;">(${escapeHtml(target.meaning_vi)})</div>
          <button type="button" data-action="speak-clear" class="btn-3d btn-cream" style="margin-top:10px;">🔊 Nghe phát âm</button>
        </div>
        <div class="grid-2">
          ${mkt.clearChoices
            .map((ch) => {
              const isT = ch.id === target.id;
              const isP = ch.id === mkt.clearPickedId;
              let st = 'background:#FFFDF7;';
              if (answered) {
                if (isT) st = 'background:#E6F4EE;border-color:var(--accent-jade);color:var(--accent-jade);';
                else if (isP) st = 'background:#FCECEB;border-color:var(--accent-main);color:var(--accent-main);';
              }
              return `<button type="button" data-clear-choice="${ch.id}" ${answered ? 'disabled' : ''} class="btn-3d font-hanzi" style="${st}font-size:22px;padding:16px;">${ch.hanzi}</button>`;
            })
            .join('')}
        </div>
        ${answered ? `<div style="text-align:right;"><button type="button" data-action="next-clear" class="btn-3d btn-jade">Tiếp tục →</button></div>` : ''}
      </div>
      </div>
    `;
  } else if (mkt.step === 'learn_new') {
    const item = VOCAB_MAP[mkt.selectedNewIds[mkt.learnIdx]];
    const mw = MEASURE_WORDS[item.measure_word];
    let subHtml = '';

    if (mkt.learnSubStep === 'flashcard') {
      subHtml = `
        <div class="stack-md" style="text-align:center;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:116px;height:116px;margin:0 auto;border-radius:9999px;border:3px solid #3B2313;background:#FDE68A;">
            ${renderItemIconSvg(item.id, 84)}
          </div>
          <div style="display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;">
            <span class="font-hanzi" style="font-size:44px;font-weight:900;line-height:1.1;">${item.hanzi}</span>
            <span style="font-size:22px;font-weight:900;color:var(--accent-jade);">${escapeHtml(item.pinyin)}</span>
            <button type="button" data-action="speak-learn" class="btn-3d btn-cream" style="padding:8px 12px;font-size:16px;" title="Nghe lại (zh-TW)">🔊</button>
          </div>
          ${s.showZhuyin ? `<div><span class="badge-pill font-hanzi" style="background:var(--panel-bg-alt);font-size:16px;padding:5px 14px;">${escapeHtml(item.zhuyin)}</span></div>` : ''}
          <div style="font-size:20px;font-weight:900;color:var(--accent-main);">${escapeHtml(item.meaning_vi)}</div>
          <div style="font-size:14px;font-weight:800;">Lượng từ: <strong class="font-hanzi">${mw.hanzi}</strong> (${mw.pinyin} · ${mw.vi})</div>
          <div class="retro-card-sm" style="padding:12px 14px;text-align:left;background:var(--panel-bg-alt);">
            <div style="font-size:13px;font-weight:900;margin-bottom:6px;">🧩 Chiết tự Bộ thủ (拆字):</div>
            <div class="hud-group">
              ${(item.radicals || [])
                .map((r) => `<span class="badge-pill" style="background:#FFFDF7;font-size:13px;"><strong class="font-hanzi">${r.char}</strong>: ${escapeHtml(r.name_vi)}</span>`)
                .join('')}
            </div>
            <div style="font-size:14px;margin-top:8px;font-weight:700;">💡 ${escapeHtml(item.mnemonic_vi)}</div>
          </div>
          <button type="button" data-action="to-quiz" class="btn-3d btn-jade" style="width:100%;padding:13px;font-size:17px;">Nhớ rồi, nhập hàng →</button>
        </div>
      `;
    } else if (mkt.learnSubStep === 'audio_quiz') {
      let promptHtml = '';
      if (mkt.quizType === 'image_to_hanzi') {
        promptHtml = `<div>${renderItemIconSvg(item.id, 72)}</div><div class="font-hanzi" style="font-size:28px;font-weight:900;">這是什麼？</div><div style="font-size:14px;font-weight:700;">Nhìn hình và chọn đúng chữ Phồn thể</div>`;
      } else if (mkt.quizType === 'vi_to_hanzi') {
        promptHtml = `<div style="font-size:14px;font-weight:800;">用中文怎麼說？ · Nói bằng tiếng Hoa thế nào?</div><div style="font-size:28px;font-weight:900;color:var(--accent-main);margin-top:6px;">${escapeHtml(item.meaning_vi)}</div>`;
      } else if (mkt.quizType === 'audio_to_icon') {
        promptHtml = `<div class="font-hanzi" style="font-size:28px;font-weight:900;">聽一聽，是哪個？</div><button type="button" data-action="speak-learn" class="btn-3d btn-gold" style="margin-top:8px;">🔊 Phát âm thanh</button>`;
      } else {
        promptHtml = `<div class="font-hanzi" style="font-size:40px;font-weight:900;">${item.hanzi}</div><div class="font-hanzi" style="font-size:16px;font-weight:800;">「${item.hanzi}」是什麼意思？</div><button type="button" data-action="speak-learn" class="btn-3d btn-cream" style="margin-top:8px;">🔊 Nghe phát âm</button>`;
      }

      const hintText =
        mkt.quizType === 'hanzi_to_vi'
          ? item.meaning_vi
          : `${item.hanzi} (${item.pinyin}${s.showZhuyin ? ` · ${item.zhuyin}` : ''})`;

      subHtml = `
        <div class="stack-md">
          <div class="retro-card-sm" style="padding:18px;text-align:center;">${promptHtml}</div>
          <div class="grid-2">
            ${mkt.quizChoices
              .map((ch) => {
                const isT = ch.id === item.id;
                let cls = '';
                let st = 'background:#FFFDF7;';
                if (mkt.quizSolved && isT) st = 'background:#E6F4EE;border-color:var(--accent-jade);color:var(--accent-jade);';
                else if (mkt.quizShakeId === ch.id) {
                  st = 'background:#FCECEB;border-color:var(--accent-main);';
                  cls = 'animate-shake';
                } else if (mkt.quizWrongAttempts >= 2 && isT && !mkt.quizSolved) {
                  st = 'background:#FEF3C7;border-color:var(--accent-gold);';
                }
                const label =
                  mkt.quizType === 'audio_to_icon'
                    ? `${renderItemIconSvg(ch.id, 56)}${mkt.quizSolved && isT ? `<span class="font-hanzi" style="font-size:16px;">${ch.hanzi}</span>` : ''}`
                    : mkt.quizType === 'hanzi_to_vi'
                      ? `<span style="font-size:16px;font-weight:800;">${escapeHtml(ch.meaning_vi)}</span>`
                      : `<span class="font-hanzi" style="font-size:26px;font-weight:900;">${ch.hanzi}</span>`;
                return `<button type="button" data-quiz-pick="${ch.id}" ${mkt.quizSolved ? 'disabled' : ''} class="btn-3d ${cls}" style="${st}min-height:86px;flex-direction:column;">${label}</button>`;
              })
              .join('')}
          </div>
          ${
            mkt.quizWrongAttempts === 1 && !mkt.quizSolved
              ? `<div class="badge-pill" style="width:100%;justify-content:center;padding:8px;background:#FCECEB;color:var(--accent-main);">Chưa đúng. Thử lại nhé!</div>`
              : ''
          }
          ${
            mkt.quizWrongAttempts >= 2 && !mkt.quizSolved
              ? `<div class="badge-pill" style="width:100%;justify-content:center;padding:8px;background:#FEF3C7;">💡 Gợi ý: <strong style="color:var(--accent-jade);">${escapeHtml(hintText)}</strong></div>`
              : ''
          }
        </div>
      `;
    } else {
      const profit = item.sell_price - item.buy_price;
      subHtml = `
        <div class="stack-md">
          <div class="retro-card-sm" style="padding:14px;display:flex;align-items:center;gap:14px;">
            ${renderItemIconSvg(item.id, 60)}
            <div>
              <div class="font-hanzi" style="font-size:20px;font-weight:900;">老闆：這批${item.hanzi}，你要幾${mw.hanzi}？</div>
              <div style="font-size:14px;color:var(--accent-jade);font-weight:800;">Nhập ${formatNTD(item.buy_price)} → bán ${formatNTD(item.sell_price)} · lãi ${formatNTD(profit)}/món</div>
            </div>
          </div>
          <div style="font-size:14px;font-weight:800;">Chọn số lượng nhập (Vốn còn: ${formatNTD(remainingBudget)}):</div>
          <div class="grid-4">
            ${[1, 2, 3, 5]
              .map((qty) => {
                const cost = item.buy_price * qty;
                return `
                  <button type="button" data-pick-qty="${qty}" ${cost > remainingBudget ? 'disabled' : ''} class="btn-3d btn-cream" style="flex-direction:column;padding:12px;">
                    <span class="font-hanzi" style="font-size:22px;font-weight:900;">${qty} ${mw.hanzi}</span>
                    <span style="font-size:14px;color:var(--accent-main);">${formatNTD(cost)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    }

    const doneInList = mkt.learnIdx;
    bodyHtml = `
      <div class="market-split-grid market-learn-grid" data-market-scroll="true" style="flex:1;min-height:0;padding-top:18px;">
        <!-- Left: Floating Checklist + Illustrated Vendor Stall (zero bottom-crop across 1280x720+) -->
        <div class="market-learn-left" style="display:flex;flex-direction:column;gap:8px;min-height:0;overflow:hidden;">
          <div class="retro-card-sm" style="padding:10px 14px;background:#FFFDF7;border:3px solid #3B2313;flex-shrink:0;">
            <div class="flex-row-between" style="border-bottom:2px dashed #C7A46C;padding-bottom:6px;margin-bottom:6px;flex-wrap:nowrap;">
              <span class="font-signboard" style="font-size:17px;font-weight:900;color:var(--accent-main);">今日進貨單</span>
              <strong style="font-size:14px;color:var(--accent-jade);flex-shrink:0;">${doneInList}/${mkt.selectedNewIds.length}</strong>
            </div>
            <div style="display:flex;flex-direction:column;gap:3px;">
              ${mkt.selectedNewIds
                .map((sid, idx) => {
                  const row = VOCAB_MAP[sid];
                  if (!row) return '';
                  const isActive = idx === mkt.learnIdx;
                  const isDone = idx < mkt.learnIdx;
                  return `
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:3px 8px;border-radius:8px;font-size:13px;font-weight:800;line-height:1.25;${
                      isActive ? 'background:#FDE68A;color:#3B2313;' : isDone ? 'color:var(--accent-jade);opacity:0.85;' : ''
                    }">
                      <span>${isDone ? '✓ ' : ''}${escapeHtml(row.meaning_vi)}</span>
                      <span class="font-hanzi" style="font-size:14px;">${row.hanzi}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
          <div class="retro-card-sm market-stall-art" style="flex:1;min-height:0;padding:8px;background:var(--panel-bg-alt);display:flex;align-items:center;justify-content:center;overflow:hidden;">
            ${renderVendorStallIllustrationSvg(s.activeThemeId)}
          </div>
        </div>

        <!-- Right: Bold Flashcard / Quiz / Quantity Panel -->
        <div class="retro-card market-learn-right" style="border:3px solid #3B2313;overflow:visible;">
          <div style="display:flex;justify-content:center;margin-top:-18px;">
            <div class="hud-soft-pill" style="background:var(--accent-main);color:#FFFDF7;border:3px solid #3B2313;padding:7px 20px;font-size:16px;">
              <span class="font-signboard" style="color:#FDE68A;">進貨</span>
              <span>· Nhập hàng · món ${mkt.learnIdx + 1}/${mkt.selectedNewIds.length}</span>
            </div>
          </div>
          <div class="market-learn-card-inner" style="padding:20px 24px 24px;">${subHtml}</div>
        </div>
      </div>
    `;
  } else if (mkt.step === 'restock') {
    const sortedLearned = [...learnedItems].sort((a, b) => {
      const sa = s.inventory[a.id] ?? 0;
      const sb = s.inventory[b.id] ?? 0;
      if ((sa === 0) !== (sb === 0)) return sa === 0 ? -1 : 1;
      const ca = isItemOnClearance(a.id, s);
      const cb = isItemOnClearance(b.id, s);
      if (ca !== cb) return ca ? -1 : 1;
      return sa - sb;
    });
    const cartItemCount = Object.values(mkt.cartQuantities).reduce((acc, q) => acc + (q > 0 ? q : 0), 0);
    bodyHtml = `
      <div class="retro-card market-card-shell">
        <div class="market-step-header">
          <div style="min-width:0;flex:1;">
            <h2 class="font-signboard market-step-title">步驟四：補貨 · Bổ sung hàng cũ${clearanceCount > 0 ? ' &amp; 昨日清倉 -30%' : ''}</h2>
            <div class="market-step-sub">
              Vốn còn lại: <strong id="restock-budget-val" style="color:var(--accent-jade);">${formatNTD(remainingBudget)}</strong>
              ${clearanceCount > 0 ? ` · <span class="badge-pill font-hanzi" style="background:#FCECEB;color:#C83E37;font-size:11.5px;padding:1px 7px;">🏷️ 清倉 -30% (${clearanceCount})</span>` : ''}
            </div>
          </div>
          <div class="hud-group-nowrap" style="gap:6px;flex-shrink:0;">
            <button type="button" data-action="auto-restock" class="btn-3d btn-gold market-mini-btn">✨ Gợi ý</button>
            <button type="button" data-action="clear-restock" class="btn-3d btn-cream market-mini-btn">🧹 Xoá</button>
          </div>
        </div>

        <div class="market-list-scroll" data-market-scroll="true" style="padding-right:4px;">
          <div class="grid-4" style="gap:10px;">
            ${sortedLearned
              .map((item) => {
                const cur = s.inventory[item.id] ?? 0;
                const add = mkt.cartQuantities[item.id] ?? 0;
                const isOos = cur === 0;
                const onClearance = isItemOnClearance(item.id, s);
                const effCost = getEffectiveWholesalePrice(item, s);
                return `
                  <div data-restock-card="${item.id}" class="retro-card-sm flex-row-between" style="padding:10px 12px;background:${add > 0 ? '#F0FDF4' : onClearance ? '#FFF5F5' : '#FFFDF7'};border-color:${add > 0 ? '#1B7A56' : onClearance || isOos ? '#D93829' : '#4A3525'};">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      ${renderItemIconSvg(item.id, 46)}
                      <div style="min-width:0;">
                        <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                          <span class="font-hanzi" style="font-weight:900;font-size:20px;color:#1F1108;white-space:nowrap;">${item.hanzi}</span>
                          ${onClearance ? `<span class="badge-pill font-hanzi" style="background:#D93829;color:#FFFDF7;font-size:10.5px;padding:1px 6px;border-width:1.5px;">-30% 清倉</span>` : ''}
                        </div>
                        <div style="font-size:13.5px;font-weight:800;color:${isOos ? '#C83E37' : '#3B2313'};">
                          ${isOos ? '⚠️ Hết hàng' : `Kho: ${cur}`} · ${
                            onClearance
                              ? `<s style="opacity:0.55;font-size:12px;">${formatNTD(item.buy_price)}</s> <strong style="color:#C83E37;">${formatNTD(effCost)}</strong>`
                              : formatNTD(effCost)
                          }
                        </div>
                      </div>
                    </div>
                    <div class="hud-group" style="gap:5px;flex-shrink:0;">
                      <button type="button" data-adj="${item.id}:-1" ${add <= 0 ? 'disabled' : ''} class="btn-3d btn-cream" style="padding:4px 10px;font-size:18px;">-</button>
                      <strong data-qty-val="${item.id}" style="min-width:24px;text-align:center;font-size:18px;">${add}</strong>
                      <button type="button" data-adj="${item.id}:1" ${effCost > remainingBudget ? 'disabled' : ''} class="btn-3d btn-gold" style="padding:4px 10px;font-size:18px;">+</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <!-- Always-visible Pinned Footer -->
        <div class="market-bottom-bar market-bottom-bar-split">
          <div id="restock-summary-val" class="market-summary-text">
            Giỏ nhập: <strong style="color:var(--accent-jade);">${cartItemCount} món</strong> · Tổng: <strong style="color:var(--accent-main);">${formatNTD(totalCost)}</strong>
          </div>
          <div class="hud-group-nowrap" style="gap:6px;flex-shrink:0;">
            <button type="button" data-action="to-receipt" class="btn-3d btn-cream market-cta-btn">🧾 Hoá đơn</button>
            <button type="button" data-action="confirm-purchase" ${totalCost > s.money ? 'disabled' : ''} class="btn-3d btn-jade market-cta-btn market-cta-primary">⚡ Mở tiệm →</button>
          </div>
        </div>
      </div>
    `;
  } else {
    const cartEntries = Object.entries(mkt.cartQuantities).filter(([, q]) => q > 0);
    bodyHtml = `
      <div class="retro-card market-card-shell">
        <div class="market-step-header">
          <h2 class="font-signboard market-step-title" style="min-width:0;flex:1;">🧾 批發進貨單 · Hoá Đơn (${cartEntries.length} món)</h2>
          <span class="badge-pill" style="background:#FEF3C7;font-size:13px;flex-shrink:0;">Vốn: <strong>${formatNTD(s.money)}</strong></span>
        </div>

        <div class="retro-card-sm market-list-scroll" data-market-scroll="true" style="padding:12px;background:#FFFDF7;">
          ${
            cartEntries.length === 0
              ? `<div style="text-align:center;padding:28px;font-size:16px;">Giỏ hàng đang trống — bấm <strong>← Nhập thêm</strong> hoặc mở tiệm bán hàng có sẵn nhé!</div>`
              : `<div class="grid-3" style="gap:10px;">
                  ${cartEntries
                    .map(([id, qty]) => {
                      const it = VOCAB_MAP[id];
                      if (!it) return '';
                      const onClearance = isItemOnClearance(it.id, s);
                      const effCost = getEffectiveWholesalePrice(it, s);
                      return `
                        <div class="retro-card-sm flex-row-between" style="padding:10px 12px;background:#FAF3E0;">
                          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                            ${renderItemIconSvg(it.id, 44)}
                            <div style="min-width:0;">
                              <div class="font-hanzi" style="font-size:20px;font-weight:900;color:#1F1108;">${it.hanzi} × ${qty}${onClearance ? ' <span style="font-size:11px;color:#C83E37;">(-30% 清倉)</span>' : ''}</div>
                              <div style="font-size:14px;font-weight:800;color:#3B2313;">${escapeHtml(it.meaning_vi)}</div>
                            </div>
                          </div>
                          <strong style="font-size:18px;color:var(--accent-main);flex-shrink:0;">${formatNTD(effCost * qty)}</strong>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>

        <!-- Always-visible Pinned Confirmation Bar at Bottom -->
        <div class="market-bottom-bar market-bottom-bar-split">
          <div class="market-summary-text" style="color:var(--accent-main);">
            Tổng: <span>${formatNTD(totalCost)}</span>
            <span class="market-summary-rem" style="color:var(--accent-jade);">(Còn: ${formatNTD(remainingBudget)})</span>
          </div>
          <div class="hud-group-nowrap" style="gap:6px;flex-shrink:0;">
            <button type="button" data-action="back-restock" class="btn-3d btn-cream market-cta-btn">← Nhập thêm</button>
            <button type="button" data-action="confirm-purchase" ${totalCost > s.money ? 'disabled' : ''} class="btn-3d btn-jade market-cta-btn market-cta-primary">✓ Mở tiệm (開店) →</button>
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="interior-scroll-page market-scroll-page">
      <div class="interior-room-frame market-room-frame">
        ${introModalHtml}
        <div class="retro-card-sm market-top-header subscreen-header-row">
          <div class="market-header-left">
            <h1 class="font-signboard market-header-title">🧺 批發市場<span class="market-title-sub"> · Chợ Đầu Mối</span></h1>
            <span id="mkt-budget-badge" class="badge-pill market-budget-pill" style="background:#E6F4EE;color:var(--accent-jade);">Vốn: ${formatNTD(remainingBudget)}${totalCost > 0 ? ` (-${formatNTD(totalCost)})` : ''}</span>
            <span class="badge-pill market-event-desktop-pill" style="background:#FEF3C7;font-size:13px;">📢 <strong class="font-hanzi">${escapeHtml(activeEvent.titleHanzi)}</strong> · ${escapeHtml(activeEvent.hintSummaryVi)}</span>
          </div>
          <button type="button" data-action="back-street" class="btn-3d btn-cream market-back-btn subscreen-back-btn">← Về 老街</button>
        </div>
        <div class="market-body-wrap">
          ${bodyHtml}
        </div>
      </div>
    </div>
  `;

  container.dataset.marketStep = mkt.step;
  if (prevScrollTop > 0) {
    const nextScrollEl = container.querySelector('[data-market-scroll="true"]');
    if (nextScrollEl) nextScrollEl.scrollTop = prevScrollTop;
  }

  container.onclick = (e) => {
    const targetEl = e.target instanceof Element ? e.target : e.target?.parentElement;
    if (!targetEl) return;
    const act = targetEl.closest('[data-action]')?.getAttribute('data-action');
    if (act === 'hear-nihao') {
      soundEngine.speakChinese('你好！');
      return;
    }
    if (act === 'close-day1-intro') {
      mkt.showDay1Intro = false;
      renderMarketScreen(container);
      return;
    }
    if (act === 'back-street') {
      setScreen('street');
      return;
    }
    if (act === 'suggest') {
      soundEngine.playSfx('coin');
      const rec = buildSmartMarketRecommendation(s);
      mkt.selectedNewIds = [...rec.recommendedNewIds];
      if (!isDay1Guided) {
        mkt.cartQuantities = { ...rec.recommendedCart };
        mkt.autoRestockedOnce = true;
        mkt.autoRestockedCount = Object.keys(rec.recommendedCart).length;
      }
      renderMarketScreen(container);
      return;
    }
    if (act === 'start-market') {
      if (learnedItems.length > 0) {
        mkt.clearItems = shuffle(learnedItems).slice(0, Math.min(2, learnedItems.length));
        mkt.clearIdx = 0;
        setupClearQuiz(mkt.clearItems[0]);
        mkt.step = 'clear_stock';
      } else if (mkt.selectedNewIds.length > 0) {
        mkt.learnIdx = 0;
        mkt.learnSubStep = 'flashcard';
        mkt.step = 'learn_new';
        soundEngine.speakChinese(VOCAB_MAP[mkt.selectedNewIds[0]].hanzi);
      } else {
        enterRestockStep(s, learnedItems);
      }
      renderMarketScreen(container);
      return;
    }
    if (act === 'speak-clear') {
      soundEngine.speakChinese(mkt.clearItems[mkt.clearIdx].hanzi);
      return;
    }
    if (act === 'next-clear') {
      if (mkt.clearIdx + 1 < mkt.clearItems.length) {
        mkt.clearIdx += 1;
        setupClearQuiz(mkt.clearItems[mkt.clearIdx]);
      } else if (mkt.selectedNewIds.length > 0) {
        mkt.learnIdx = 0;
        mkt.learnSubStep = 'flashcard';
        mkt.step = 'learn_new';
        soundEngine.speakChinese(VOCAB_MAP[mkt.selectedNewIds[0]].hanzi);
      } else {
        enterRestockStep(s, learnedItems);
      }
      renderMarketScreen(container);
      return;
    }
    if (act === 'auto-restock') {
      soundEngine.playSfx('coin');
      autoFillEmptyOldStock(s, learnedItems, 5);
      renderMarketScreen(container);
      return;
    }
    if (act === 'clear-restock') {
      for (const it of learnedItems) {
        if (!mkt.selectedNewIds.includes(it.id)) {
          delete mkt.cartQuantities[it.id];
        }
      }
      mkt.autoRestockedCount = 0;
      renderMarketScreen(container);
      return;
    }
    if (act === 'speak-learn') {
      soundEngine.speakChinese(VOCAB_MAP[mkt.selectedNewIds[mkt.learnIdx]].hanzi);
      return;
    }
    if (act === 'to-quiz') {
      setupCompQuiz(mkt.selectedNewIds[mkt.learnIdx], mkt.learnIdx);
      mkt.learnSubStep = 'audio_quiz';
      renderMarketScreen(container);
      return;
    }
    if (act === 'to-receipt') {
      mkt.step = 'receipt';
      renderMarketScreen(container);
      return;
    }
    if (act === 'back-restock') {
      mkt.step = learnedItems.length > 0 ? 'restock' : 'shopping_list';
      renderMarketScreen(container);
      return;
    }
    if (act === 'confirm-purchase') {
      const latestTotals = computeMarketTotals(s);
      if (
        completeWholesalePurchase({
          newItemIds: mkt.selectedNewIds,
          cartQuantities: mkt.cartQuantities,
          totalCost: latestTotals.totalCost,
        })
      ) {
        soundEngine.playSfx('coin');
        resetMarketViewSession();
      }
      return;
    }

    const tgl = targetEl.closest('[data-toggle-new]');
    if (tgl) {
      const id = tgl.getAttribute('data-toggle-new');
      if (mkt.selectedNewIds.includes(id)) {
        mkt.selectedNewIds = mkt.selectedNewIds.filter((x) => x !== id);
      } else if (mkt.selectedNewIds.length < maxSel) {
        mkt.selectedNewIds = [...mkt.selectedNewIds, id];
      }
      renderMarketScreen(container);
      return;
    }

    const clPick = targetEl.closest('[data-clear-choice]');
    if (clPick && mkt.clearPickedId === null) {
      const picked = clPick.getAttribute('data-clear-choice');
      const target = mkt.clearItems[mkt.clearIdx];
      mkt.clearPickedId = picked;
      const ok = picked === target.id;
      recordWordPractice(target.id, ok);
      soundEngine.playSfx(ok ? 'coin' : 'error');
      renderMarketScreen(container);
      return;
    }

    const qPick = targetEl.closest('[data-quiz-pick]');
    if (qPick && !mkt.quizSolved) {
      const picked = qPick.getAttribute('data-quiz-pick');
      const targetId = mkt.selectedNewIds[mkt.learnIdx];
      const ok = picked === targetId;
      recordWordPractice(targetId, ok);
      if (ok) {
        mkt.quizSolved = true;
        soundEngine.playSfx('coin');
        soundEngine.speakChinese(VOCAB_MAP[targetId].hanzi);
        renderMarketScreen(container);
        window.setTimeout(() => {
          mkt.learnSubStep = 'stock_math';
          if (getState().currentScreen === 'wholesale') renderMarketScreen(container);
        }, 620);
      } else {
        soundEngine.playSfx('error');
        mkt.quizWrongAttempts += 1;
        mkt.quizShakeId = picked;
        renderMarketScreen(container);
        window.setTimeout(() => {
          mkt.quizShakeId = null;
        }, 450);
      }
      return;
    }

    const qtyBtn = targetEl.closest('[data-pick-qty]');
    if (qtyBtn && !qtyBtn.hasAttribute('disabled')) {
      const qty = Number(qtyBtn.getAttribute('data-pick-qty'));
      const itemId = mkt.selectedNewIds[mkt.learnIdx];
      mkt.cartQuantities[itemId] = qty;
      soundEngine.playSfx('coin');
      const oldLearnedItems = learnedItems.filter((it) => !mkt.selectedNewIds.includes(it.id));
      if (mkt.learnIdx + 1 < mkt.selectedNewIds.length) {
        mkt.learnIdx += 1;
        mkt.learnSubStep = 'flashcard';
        soundEngine.speakChinese(VOCAB_MAP[mkt.selectedNewIds[mkt.learnIdx]].hanzi);
      } else if (oldLearnedItems.length > 0) {
        enterRestockStep(s, learnedItems);
      } else {
        mkt.step = 'receipt';
      }
      renderMarketScreen(container);
      return;
    }

    const adjBtn = targetEl.closest('[data-adj]');
    if (adjBtn && !adjBtn.hasAttribute('disabled')) {
      const [id, dStr] = adjBtn.getAttribute('data-adj').split(':');
      const d = Number(dStr);
      const nextQty = Math.max(0, (mkt.cartQuantities[id] ?? 0) + d);
      mkt.cartQuantities[id] = nextQty;

      // Zero-flicker in-place DOM update (never rebuild container.innerHTML on +/- click!)
      const { totalCost: nextTotal, remainingBudget: nextRem } = computeMarketTotals(s);
      const qtyEl = container.querySelector(`[data-qty-val="${id}"]`);
      if (qtyEl) qtyEl.textContent = String(nextQty);

      const cardEl = container.querySelector(`[data-restock-card="${id}"]`);
      if (cardEl) {
        const curStock = s.inventory[id] ?? 0;
        cardEl.style.background = nextQty > 0 ? '#F0FDF4' : '#FFFDF7';
        cardEl.style.borderColor = nextQty > 0 ? '#1B7A56' : curStock === 0 ? '#D93829' : '#4A3525';
      }

      const bdgEl = container.querySelector('#mkt-budget-badge');
      if (bdgEl) {
        bdgEl.textContent = `Vốn: ${formatNTD(nextRem)}${nextTotal > 0 ? ` (Giỏ: -${formatNTD(nextTotal)})` : ''}`;
      }
      const rbEl = container.querySelector('#restock-budget-val');
      if (rbEl) rbEl.textContent = formatNTD(nextRem);

      const totalUnits = Object.values(mkt.cartQuantities).reduce((acc, q) => acc + (q > 0 ? q : 0), 0);
      const sumEl = container.querySelector('#restock-summary-val');
      if (sumEl) {
        sumEl.innerHTML = `Giỏ nhập: <strong style="color:var(--accent-jade);">${totalUnits} món</strong> · Tổng chi: <strong style="color:var(--accent-main);">${formatNTD(nextTotal)}</strong>`;
      }

      container.querySelectorAll('[data-adj]').forEach((btn) => {
        const [bid, bd] = btn.getAttribute('data-adj').split(':');
        const delta = Number(bd);
        const curAdd = mkt.cartQuantities[bid] ?? 0;
        if (delta < 0) {
          btn.disabled = curAdd <= 0;
        } else {
          const bItem = VOCAB_MAP[bid];
          btn.disabled = !bItem || getEffectiveWholesalePrice(bItem, s) > nextRem;
        }
      });

      const confirmBtn = container.querySelector('[data-action="confirm-purchase"]');
      if (confirmBtn) confirmBtn.disabled = nextTotal > s.money;
    }
  };
}
