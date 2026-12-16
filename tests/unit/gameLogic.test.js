import { describe, expect, it } from 'vitest';
import { CATEGORIES, getCategoriesForStage } from '../../js/data/categories.js';
import {
  B2B_CONTRACT_SCENARIOS,
  COMPOUND_WORD_WEB,
  computeLivestreamOutcome,
  LIVESTREAM_SCENARIOS,
} from '../../js/data/highTierScenarios.js';
import {
  checkStageEligibility,
  STORE_STAGES,
} from '../../js/data/narrative.js';
import { generateDailyQuests, SEASONAL_LUCKY_CHARMS } from '../../js/data/quests.js';
import {
  DAY1_STARTER_IDS,
  getClearanceWholesalePrice,
  rebalanceItemPricing,
  VOCABULARY,
  VOCAB_MAP,
} from '../../js/data/vocabulary.js';
import { formatClock, formatNTD } from '../../js/core/format.js';
import {
  buildAutoParsedArticles,
  buildOfflineFallbackBundle,
  classifyNewsDemandCategory,
  parseVnExpressRssXml,
  refreshLiveNews,
} from '../../js/core/liveNews.js';
import {
  buildStructuredDb,
  exportSaveJson,
  extractStatePatch,
  validateSaveJson,
} from '../../js/core/localDb.js';
import { FALLBACK_VNEXPRESS_ARTICLES } from '../../js/data/fallback_news.js';
import {
  calculateChineseDiscount,
  generateLargePriceChoices,
  generatePriceChoices,
  numberToTaiwanesePrice,
} from '../../js/core/numbers.js';
import {
  claimFortuneChest,
  claimNewsQuizReward,
  claimStartupGrant,
  closeStoryReplay,
  completeB2bContract,
  completeLivestreamSession,
  completeWholesalePurchase,
  computeEndOfDayProfit,
  computeTocflStats,
  dismissChapterCutscene,
  finishShopDay,
  getCurrentTocflMeta,
  getState,
  getTotalTocflVocabBreakdown,
  getTotalTocflVocabCount,
  hardResetGame,
  isAutoSaveSuspended,
  markNewspaperRead,
  openStoryChapter,
  recordDialoguePhrase,
  recordQuestEvent,
  recordStreetGreeting,
  recordWordPractice,
  setDayPhase,
  setProficiencyLevel,
  setState,
  setTimeMode,
  startNextDay,
} from '../../js/core/state.js';
import {
  computeServerTimeOffsetMs,
  getRealNow,
  getServerTimeOffsetMs,
  getTimePhaseFromDate,
  setServerTimeOffsetMs,
  toLightingDayPhase,
} from '../../js/core/timeSync.js';
import {
  buildSmartMarketRecommendation,
  isItemOnClearance,
} from '../../js/ui/marketView.js';
import {
  advanceCustomerDialogueState,
  canSpawnCustomer,
  computeClampedDeltaMs,
  CUSTOMER_PATIENCE_SECONDS,
  DIALOGUE_STATES,
  getTotalCustomersInStore,
  IN_GAME_MINUTES_PER_REAL_SECOND,
  INITIAL_WAVE_STAGGER_MS,
  isShiftAutoPaused,
  MAX_CONCURRENT,
  QUOTA_CUSTOMERS,
  REPLACEMENT_DOORWAY_BEAT_MS,
  scheduleReplacementAfterCheckout,
  SHIFT_TOTAL_MINUTES,
  SPAWN_INTERVAL_MAX_MS,
  SPAWN_INTERVAL_MIN_MS,
  stepShiftClockAndPatience,
  stepStoreSpawnWave,
} from '../../js/ui/shopView.js';
import {
  getDayPhaseForClockMinutes,
  getSeasonThemeForDay,
  SEASON_ORDER,
} from '../../js/themes/themeRegistry.js';
import { ITEM_ARTWORK_SVG, renderItemIcon } from '../../js/ui/itemIcons.js';

describe('台灣雜貨店大亨 — Core Game Logic Unit Tests', () => {
  it('TC-01: initializes cleanly at NT$0, Day 1, 0 words, rating 3.0', () => {
    const s = getState();
    expect(s.money).toBe(0);
    expect(s.day).toBe(1);
    expect(Object.keys(s.learnedWords)).toHaveLength(0);
    expect(s.storeRating).toBe(3.0);
    expect(s.showTranslation).toBe(true);
    expect(s.dayPhase).toBe('morning');
  });

  it('TC-07: startup grant adds NT$1,500 once and queues Chapter 1 cutscene', () => {
    claimStartupGrant();
    expect(getState().money).toBe(1500);
    expect(getState().hasReceivedStartupGrant).toBe(true);
    expect(getState().pendingChapterCutscene).toBe(1);
    dismissChapterCutscene();
    expect(getState().pendingChapterCutscene).toBe(null);
    expect(getState().seenChapters).toContain(1);
    // Calling a second time is idempotent
    claimStartupGrant();
    expect(getState().money).toBe(1500);
  });

  it('TC-13: resolves Day-to-Night sky phases accurately from clock minutes', () => {
    expect(getDayPhaseForClockMinutes(0)).toBe('morning'); // 09:00
    expect(getDayPhaseForClockMinutes(140)).toBe('morning'); // 11:20
    expect(getDayPhaseForClockMinutes(150)).toBe('noon'); // 11:30
    expect(getDayPhaseForClockMinutes(380)).toBe('noon'); // 15:20
    expect(getDayPhaseForClockMinutes(390)).toBe('sunset'); // 15:30
    expect(getDayPhaseForClockMinutes(500)).toBe('sunset'); // 17:20
    expect(getDayPhaseForClockMinutes(510)).toBe('night'); // 17:30
    expect(getDayPhaseForClockMinutes(540)).toBe('night'); // 18:00
  });

  it('TC-14: cycles 4 seasons automatically every 7 in-game days', () => {
    expect(SEASON_ORDER).toEqual(['christmas', 'lunar-new-year', 'summer', 'autumn']);
    expect(getSeasonThemeForDay(1)).toBe('christmas');
    expect(getSeasonThemeForDay(7)).toBe('christmas');
    expect(getSeasonThemeForDay(8)).toBe('lunar-new-year');
    expect(getSeasonThemeForDay(15)).toBe('summer');
    expect(getSeasonThemeForDay(22)).toBe('autumn');
    expect(getSeasonThemeForDay(29)).toBe('christmas');
  });

  it('TC-19: defines 16 thematic categories across Stages 1–9', () => {
    expect(CATEGORIES).toHaveLength(16);
    expect(getCategoriesForStage(1)).toHaveLength(4);
    expect(getCategoriesForStage(2)).toHaveLength(8);
    expect(getCategoriesForStage(3)).toHaveLength(11);
    expect(getCategoriesForStage(4)).toHaveLength(12);
    expect(getCategoriesForStage(5)).toHaveLength(13);
    expect(getCategoriesForStage(6)).toHaveLength(14);
    expect(getCategoriesForStage(7)).toHaveLength(15);
    expect(getCategoriesForStage(8)).toHaveLength(16);
    expect(getCategoriesForStage(9)).toHaveLength(16);
  });

  it('TC-20 & TC-21: provides 90+ Traditional Mandarin items with positive margins & bespoke SVG icons', () => {
    expect(VOCABULARY.length).toBeGreaterThanOrEqual(90);
    expect(DAY1_STARTER_IDS).toHaveLength(8);
    for (const item of VOCABULARY) {
      expect(item.hanzi.length).toBeGreaterThan(0);
      expect(item.pinyin.length).toBeGreaterThan(0);
      expect(item.zhuyin.length).toBeGreaterThan(0);
      expect(item.meaning_vi.length).toBeGreaterThan(0);
      expect(item.meaning_vi).not.toMatch(/[\u4e00-\u9fff]/);
      expect(item.sell_price).toBeGreaterThan(item.buy_price);
      expect(ITEM_ARTWORK_SVG[item.id]).toBeTruthy();
      expect(renderItemIcon(item.id, 48)).toContain('<svg');
    }
  });

  it('TC-27: formats Taiwanese spoken prices with 塊 and generates 4 unique choices', () => {
    expect(numberToTaiwanesePrice(2).hanzi).toBe('兩塊');
    expect(numberToTaiwanesePrice(15).hanzi).toBe('十五塊');
    expect(numberToTaiwanesePrice(45).hanzi).toBe('四十五塊');
    expect(numberToTaiwanesePrice(120).hanzi).toBe('一百二十塊');
    expect(formatNTD(1500)).toBe('NT$1,500');

    const choices = generatePriceChoices(45);
    expect(choices).toHaveLength(4);
    expect(choices.some((c) => c.amount === 45 && c.hanzi === '四十五塊')).toBe(true);
    expect(new Set(choices.map((c) => c.amount)).size).toBe(4);
  });

  it('TC-29: randomizes 3 unique daily quests and auto-claims per-quest + Fortune Chest rewards immediately on completion', () => {
    const q1 = generateDailyQuests(1);
    expect(q1).toHaveLength(3);
    expect(new Set(q1.map((q) => q.family)).size).toBe(3);
    expect(SEASONAL_LUCKY_CHARMS.summer).toBeTruthy();
    expect(SEASONAL_LUCKY_CHARMS.autumn).toBeTruthy();

    // Complete all 3 active quests in state one by one — each auto-claims its reward, and the 3rd auto-claims the Fortune Chest
    const initialQuests = getState().dailyQuests;
    const expectedQuestMoney = initialQuests.reduce((sum, q) => sum + (q.rewardMoney ?? 50), 0);
    const expectedQuestRep = initialQuests.reduce((sum, q) => sum + (q.rewardRep ?? 10), 0);
    const beforeMoney = getState().money;
    const beforeRep = getState().reputation;

    for (const q of initialQuests) {
      recordQuestEvent({ [q.metric]: q.target });
    }
    expect(getState().dailyQuests.every((q) => q.completed && q.rewardClaimed)).toBe(true);
    expect(getState().chestClaimedToday).toBe(true);
    expect(getState().dailyStreak).toBe(1);
    expect(getState().money).toBe(beforeMoney + expectedQuestMoney + 200);
    expect(getState().reputation).toBe(beforeRep + expectedQuestRep + 30);
    // Calling manual claim afterwards is idempotent (no double payout)
    expect(claimFortuneChest()).toBe(false);
    expect(getState().money).toBe(beforeMoney + expectedQuestMoney + 200);
  });

  it('TC-29b: counts brand-new words from recordWordPractice & newspaper reading, and resets completedNewsQuizIds next day', () => {
    setState({
      dailyQuests: [
        {
          id: 'learn_3_words',
          family: 'learn_words',
          metric: 'words_learned',
          target: 2,
          rewardMoney: 50,
          rewardRep: 12,
          titleHanzi: '學會 2 個新單字',
          progress: 0,
          completed: false,
          rewardClaimed: false,
        },
        {
          id: 'read_live_news',
          family: 'read_news',
          metric: 'news_quiz_passed',
          target: 1,
          rewardMoney: 40,
          rewardRep: 10,
          titleHanzi: '閱讀老街日報',
          progress: 0,
          completed: false,
          rewardClaimed: false,
        },
        {
          id: 'serve_4_customers',
          family: 'serve_customers',
          metric: 'customers_served',
          target: 4,
          rewardMoney: 50,
          rewardRep: 10,
          titleHanzi: '親切接待 4 位顧客',
          progress: 0,
          completed: false,
          rewardClaimed: false,
        },
      ],
      chestClaimedToday: false,
    });

    const beforeMoney = getState().money;
    recordWordPractice('apple', true);
    recordWordPractice('apple', true); // repeat practice must not double-count
    expect(getState().dailyQuests[0].progress).toBe(1);
    recordWordPractice('banana', true);
    expect(getState().dailyQuests[0].completed).toBe(true);
    expect(getState().dailyQuests[0].rewardClaimed).toBe(true);

    markNewspaperRead();
    expect(getState().dailyQuests[1].completed).toBe(true);
    expect(getState().dailyQuests[1].rewardClaimed).toBe(true);
    expect(getState().money).toBe(beforeMoney + 50 + 40);

    claimNewsQuizReward('art_1');
    expect(getState().completedNewsQuizIds).toContain('art_1');
  });

  it('TC-14b: advancing days updates day counter and resets dayPhase to morning', () => {
    setDayPhase('night');
    expect(getState().dayPhase).toBe('night');
    startNextDay();
    expect(getState().day).toBe(2);
    expect(getState().dayPhase).toBe('morning');
    expect(VOCAB_MAP.bubble_tea.buy_price).toBe(25);
    expect(VOCAB_MAP.bubble_tea.sell_price).toBe(40);
    expect(VOCAB_MAP.bubble_tea.sell_price - VOCAB_MAP.bubble_tea.buy_price).toBe(15);
  });

  it('TC-33: defines all 9 store stages (GĐ1–GĐ9) aligned with official TOCFL Pre-A1 to C2 milestones', () => {
    expect(STORE_STAGES).toHaveLength(9);
    const expected = [
      [1, 'Pre-A1', 0, 0, 0],
      [2, 'Pre-A1+', 700, 2000, 150],
      [3, 'A1', 1800, 8000, 350],
      [4, 'A2', 3500, 25000, 600],
      [5, 'B1', 6000, 60000, 1200],
      [6, 'B2', 10000, 150000, 2500],
      [7, 'Pre-C1', 16000, 400000, 4500],
      [8, 'C1', 25000, 1000000, 6500],
      [9, 'C2', 40000, 3000000, 8000],
    ];
    for (let i = 0; i < expected.length; i++) {
      const [stage, tocflCode, rep, money, words] = expected[i];
      const st = STORE_STAGES[i];
      expect(st.stage).toBe(stage);
      expect(st.tocflCode).toBe(tocflCode);
      expect(st.reqRep).toBe(rep);
      expect(st.reqMoney).toBe(money);
      expect(st.reqWords).toBe(words);
      expect(st.chapter.title_zh.length).toBeGreaterThan(0);
      expect(st.chapter.pinyin.length).toBeGreaterThan(0);
      expect(st.chapter.zhuyin.length).toBeGreaterThan(0);
      expect(st.chapter.title_vi.length).toBeGreaterThan(0);
      expect(st.chapter.storyText_zh.length).toBeGreaterThan(20);
      expect(st.chapter.storyText_vi.length).toBeGreaterThan(20);
      expect(st.chapter.keyVocab.length).toBeGreaterThanOrEqual(2);
      expect(st.chapter.unlockHighlights_vi.length).toBeGreaterThanOrEqual(3);
    }
    expect(STORE_STAGES[8].chapter.storyText_zh).toContain('貨真價實，飲水思源，長長久久');
  });

  it('TC-34 & TC-35: auto-advances stages GĐ1→GĐ9 using 3-layer TOCFL word count, persists seenChapters & gates replay', () => {
    // Locked chapters cannot be replayed yet
    expect(openStoryChapter(2)).toBe(false);
    expect(openStoryChapter(1)).toBe(true);
    expect(getState().replayingChapterId).toBe(1);
    closeStoryReplay();
    expect(getState().replayingChapterId).toBe(null);

    // Populate learned shelf words + contextual stats to surpass 8,000+ TOCFL C2 cumulative words under honest 1:1 counting
    const wordsMap = {};
    for (let i = 0; i < VOCABULARY.length; i++) {
      const key = VOCABULARY[i].id;
      wordsMap[key] = { itemId: key, learnedOnDay: 1, encounters: 5, correctCount: 5, tier: 'mastered' };
    }
    const solvedQuizzes = Array.from({ length: 1200 }, (_, idx) => `news_${idx}`);
    const uniqueDialogues = Array.from({ length: 120 }, (_, idx) => `dlg_${idx}`);

    // Complete GĐ1 targets (700 rep, NT$2,000, >=150 TOCFL words) -> auto-unlocks GĐ2
    setState({
      reputation: 700,
      money: 2000,
      learnedWords: wordsMap,
      completedNewsQuizIds: solvedQuizzes,
      uniqueDialoguePhrases: uniqueDialogues,
      tocflStats: {
        newsReadCount: solvedQuizzes.length,
        greetingsCount: uniqueDialogues.length,
        livestreamsCompleted: 500,
        b2bContractsSigned: 500,
        passiveExportIncomeDaily: 50000,
        signedContractIds: ['b2b_hcmc_dept', 'b2b_tokyo_ginza'],
        completedLivestreamIds: ['ls_oolong_tea'],
      },
    });
    expect(getTotalTocflVocabCount()).toBeGreaterThanOrEqual(8000);
    expect(getState().storeTier).toBe(2);
    expect(getState().pendingChapterCutscene).toBe(2);
    dismissChapterCutscene();
    expect(getState().seenChapters).toContain(2);

    // Verify localDb round-trip persistence for seenChapters, storeStage & tocflStats
    const db = buildStructuredDb(getState());
    expect(db.player.storeStage).toBe(2);
    expect(db.narrative.seenChapters).toEqual(expect.arrayContaining([1, 2]));
    expect(db.tocfl.passiveExportIncomeDaily).toBe(50000);
    const restored = extractStatePatch(db);
    expect(restored.storeTier).toBe(2);
    expect(restored.seenChapters).toEqual(expect.arrayContaining([1, 2]));
    expect(restored.tocflStats.b2bContractsSigned).toBe(500);

    // Advance sequentially to GĐ9 by completing GĐ2..GĐ8 targets and confirm max-stage eligibility
    for (const st of STORE_STAGES.slice(2)) {
      setState({ reputation: st.reqRep, money: st.reqMoney });
      expect(getState().storeTier).toBe(st.stage);
      expect(getState().pendingChapterCutscene).toBe(st.stage);
      dismissChapterCutscene();
    }
    expect(getState().storeTier).toBe(9);
    expect(checkStageEligibility(getState()).isMaxStage).toBe(true);
    expect(getState().seenChapters).toHaveLength(9);
  });

  it('TC-36: computes honest 1:1 3-tier TOCFL cumulative vocabulary (Active + 派生詞網 Compound Web + Deduplicated Contextual)', () => {
    expect(COMPOUND_WORD_WEB.length).toBeGreaterThanOrEqual(20);
    const mockState = {
      learnedWords: {
        high_mountain_oolong: { itemId: 'high_mountain_oolong', tier: 'mastered' }, // +1 active, unlocks 6 茶 compounds (+6)
        bubble_tea: { itemId: 'bubble_tea', tier: 'recognized' }, // +1 active, unlocks 2 奶 compounds (+2)
        mineral_water: { itemId: 'mineral_water', tier: 'seen' }, // +1 active, unlocks 2 水 compounds (+2)
      },
      seenChapters: [1, 2], // Chapter 1 = 0, Chapter 2 = +10
      uniqueDialoguePhrases: ['早安！', '歡迎光臨！', '謝謝光臨！', '多少錢？'], // +4 unique phrases
      completedNewsQuizIds: ['news_1', 'news_2'], // 2 * 3 = +6
      tocflStats: {
        livestreamsCompleted: 1, // +5
        b2bContractsSigned: 1, // +5
      },
    };
    const bd = getTotalTocflVocabBreakdown(mockState);
    expect(bd.activeWords).toBe(3);
    expect(bd.compoundCount).toBe(10); // 6 (茶 mastered) + 2 (奶 seen) + 2 (水 seen)
    expect(bd.compoundWords).toBe(10); // strictly 1 per compound, NO ×5 multiplier
    expect(bd.readingWords).toBe(4 + 6 + 10 + 5 + 5); // 30
    expect(bd.totalWords).toBe(43);
    expect(getTotalTocflVocabCount(mockState)).toBe(43);
  });

  it('TC-37: validates Stage 7 Livestream scenarios, 信任度 Trust Meter math & payout range', () => {
    expect(LIVESTREAM_SCENARIOS.length).toBeGreaterThanOrEqual(8);
    const bestOut = computeLivestreamOutcome({
      baseTrust: 50,
      pitchTrustDelta: 20,
      rumorTrustDelta: 26,
      priceReadCorrect: true,
      baseViewers: 500,
      pitchViewerGain: 450,
      rumorViewerGain: 550,
    });
    expect(bestOut.trust).toBe(100);
    expect(bestOut.payout).toBeGreaterThanOrEqual(15000);
    expect(bestOut.payout).toBeLessThanOrEqual(45000);
    expect(bestOut.vocabCredit).toBe(120);

    const badOut = computeLivestreamOutcome({
      baseTrust: 50,
      pitchTrustDelta: -25,
      rumorTrustDelta: -25,
      priceReadCorrect: false,
      baseViewers: 400,
      pitchViewerGain: -100,
      rumorViewerGain: -100,
    });
    expect(badOut.trust).toBe(0);
    expect(badOut.payout).toBeGreaterThanOrEqual(15000);

    const moneyBefore = getState().money;
    const liveBefore = getState().tocflStats.livestreamsCompleted;
    completeLivestreamSession({
      scenarioId: 'ls_oolong_tea',
      payout: 32000,
      repGain: 55,
      trust: 92,
    });
    expect(getState().money).toBeGreaterThanOrEqual(moneyBefore + 32000);
    expect(getState().tocflStats.livestreamsCompleted).toBe(liveBefore + 1);
  });

  it('TC-38: validates Stage 8 B2B Chinese discount math (七折 vs 八五折), 萬-unit valuations & daily passive export income', () => {
    expect(B2B_CONTRACT_SCENARIOS).toHaveLength(8);

    // Chinese discount math: 七折 = pay 70% (30% off), 八五折 = pay 85% (15% off)
    const d70 = calculateChineseDiscount(400000, 7);
    expect(d70.payRatio).toBe(0.7);
    expect(d70.discountPercent).toBe(30);
    expect(d70.finalPrice).toBe(280000);
    expect(d70.labelHanzi).toBe('七折');

    const d85 = calculateChineseDiscount(400000, 8.5);
    expect(d85.payRatio).toBe(0.85);
    expect(d85.discountPercent).toBe(15);
    expect(d85.finalPrice).toBe(340000);
    expect(d85.labelHanzi).toBe('八五折');

    // Large-number Taiwanese Mandarin readings
    expect(numberToTaiwanesePrice(1280).hanzi).toBe('一千兩百八十塊');
    expect(numberToTaiwanesePrice(350000).hanzi).toBe('三十五萬塊');
    expect(numberToTaiwanesePrice(1200000).hanzi).toBe('一百二十萬塊');
    const largeChoices = generateLargePriceChoices(350000);
    expect(largeChoices).toHaveLength(4);
    expect(largeChoices.some((c) => c.amount === 350000 && c.hanzi === '三十五萬塊')).toBe(true);

    // Signing a new B2B export contract adds immediate lump sum + permanent +NT$25,000/day passive income accrued on startNextDay()
    const beforePassive = getState().tocflStats.passiveExportIncomeDaily;
    const beforeMoney = getState().money;
    completeB2bContract({
      contractId: 'b2b_sydney_flagship',
      payout: 450000,
      repGain: 80,
      passiveDailyGain: 25000,
    });
    expect(getState().money).toBeGreaterThanOrEqual(beforeMoney + 450000);
    expect(getState().tocflStats.passiveExportIncomeDaily).toBe(beforePassive + 25000);

    const moneyBeforeNextDay = getState().money;
    const expectedDailyPassive = getState().tocflStats.passiveExportIncomeDaily;
    startNextDay();
    expect(getState().money).toBe(moneyBeforeNextDay + expectedDailyPassive);
  });

  it('TC-39: rebalances all catalog items to NT$5 multiples with 45%–70% margin & validates strict COGS end-of-day profit + unsold carryover', () => {
    expect(rebalanceItemPricing(15)).toEqual({ buy_price: 15, sell_price: 25 });
    expect(rebalanceItemPricing(25)).toEqual({ buy_price: 25, sell_price: 40 });
    for (const item of VOCABULARY) {
      expect(item.buy_price % 5).toBe(0);
      expect(item.sell_price % 5).toBe(0);
      const markupPct = ((item.sell_price - item.buy_price) / item.buy_price) * 100;
      expect(markupPct).toBeGreaterThanOrEqual(45);
      expect(markupPct).toBeLessThanOrEqual(70);
    }

    const pnl = computeEndOfDayProfit({ revenue: 400, tips: 65, loyalBonus: 15, cogs: 240 });
    expect(pnl.revenue).toBe(400);
    expect(pnl.tips).toBe(80);
    expect(pnl.cogs).toBe(240);
    expect(pnl.netProfit).toBe(240);
    expect(pnl.netProfit).toBeGreaterThan(0);

    // Unsold shelf inventory must stay preserved (never deducted as loss) and walkaways incur zero cash penalty
    setState({
      money: 500,
      inventory: { apple: 4, bubble_tea: 3 },
      securityHired: false,
    });
    finishShopDay({
      revenue: 120,
      tips: 20,
      loyalBonus: 0,
      loyalSatisfied: 1,
      loyalTotal: 2,
      cogs: 75,
      walkaways: 2,
      customersServed: 3,
      customersTotal: 5,
      outOfStockCount: 0,
      cashierCorrect: 3,
      cashierTotal: 5,
      reputationEarned: 40,
      salesByItem: { bubble_tea: 3 },
      thievesStopped: 0,
      stolenItems: [],
    });
    const afterLedger = getState();
    expect(afterLedger.todayReport.netProfit).toBe(65);
    expect(afterLedger.todayReport.walkaways).toBe(2);
    expect(afterLedger.inventory.apple).toBe(4);
    expect(afterLedger.inventory.bubble_tea).toBe(3);
    expect(afterLedger.money).toBe(500 + 140);
  });

  it('TC-40: enforces once-per-day Wholesale Market lock, 30% yesterday clearance discount & smart auto-recommend', () => {
    setState({
      day: 1,
      money: 1500,
      hasRestockedToday: false,
      inventory: { apple: 2 },
      learnedWords: {
        apple: { itemId: 'apple', tier: 'seen', encounters: 1, correctCount: 1, learnedOnDay: 1 },
        bubble_tea: { itemId: 'bubble_tea', tier: 'seen', encounters: 1, correctCount: 1, learnedOnDay: 1 },
      },
      unlockedCategories: ['fruits', 'drinks'],
      yesterdayLeftoverIds: [],
    });

    // Checkout locks wholesale market for the rest of the day
    const ok = completeWholesalePurchase({
      newItemIds: ['coffee'],
      cartQuantities: { coffee: 2 },
      totalCost: VOCAB_MAP.coffee.buy_price * 2,
    });
    expect(ok).toBe(true);
    expect(getState().hasRestockedToday).toBe(true);

    // Rolling to next day resets hasRestockedToday and flags leftover shelf items for -30% clearance
    startNextDay();
    const day2 = getState();
    expect(day2.hasRestockedToday).toBe(false);
    expect(day2.yesterdayLeftoverIds).toEqual(expect.arrayContaining(['apple', 'coffee']));
    expect(isItemOnClearance('apple', day2)).toBe(true);
    expect(getClearanceWholesalePrice(25, true)).toBe(18);
    expect(getClearanceWholesalePrice(20, true)).toBe(14);
    expect(getClearanceWholesalePrice(20, false)).toBe(20);

    // Smart auto-recommend prioritizes OOS learned items (bubble_tea), clearance items, and caps new items at <= 5
    const rec = buildSmartMarketRecommendation(day2);
    expect(rec.recommendedCart.bubble_tea).toBeGreaterThan(0);
    expect(rec.recommendedNewIds.length).toBeLessThanOrEqual(5);
  });

  it('TC-41 & TC-42: validates sequential customer dialogue state machine (ENTERING -> GREETING -> ORDERING) & Phúc Thỏ proficiency check', () => {
    const agent = { state: DIALOGUE_STATES.ENTERING, order: { orderId: 'o1' } };
    advanceCustomerDialogueState(agent, 'ARRIVED_AT_SHELF');
    expect(agent.state).toBe(DIALOGUE_STATES.GREETING);
    advanceCustomerDialogueState(agent, 'GREETING_FINISHED');
    expect(agent.state).toBe(DIALOGUE_STATES.ORDERING);
    advanceCustomerDialogueState(agent, 'DELIVERED');
    expect(agent.state).toBe(DIALOGUE_STATES.TO_CASHIER);
    advanceCustomerDialogueState(agent, 'CHECKOUT_DONE');
    expect(agent.state).toBe(DIALOGUE_STATES.LEAVING);

    setProficiencyLevel('intermediate');
    expect(getState().proficiencyLevel).toBe('intermediate');
    expect(getState().hasAnsweredProficiencyCheck).toBe(true);
    expect(getState().showTranslation).toBe(false);
    setProficiencyLevel('beginner');
    expect(getState().showTranslation).toBe(true);
    expect(getState().showZhuyin).toBe(true);
  });

  it('TC-43: maps real-world hours to 4 lighting phases, computes serverTimeOffsetMs & toggles timeMode auto/manual', () => {
    const at = (h, m) => new Date(2026, 11, 16, h, m, 0);
    // Morning: 05:00 – 10:59
    expect(getTimePhaseFromDate(at(5, 0))).toBe('morning');
    expect(getTimePhaseFromDate(at(7, 30))).toBe('morning');
    expect(getTimePhaseFromDate(at(10, 59))).toBe('morning');
    // Noon: 11:00 – 14:59
    expect(getTimePhaseFromDate(at(11, 0))).toBe('noon');
    expect(getTimePhaseFromDate(at(12, 15))).toBe('noon');
    expect(getTimePhaseFromDate(at(14, 59))).toBe('noon');
    // Evening: 15:00 – 18:29
    expect(getTimePhaseFromDate(at(15, 0))).toBe('evening');
    expect(getTimePhaseFromDate(at(17, 0))).toBe('evening');
    expect(getTimePhaseFromDate(at(18, 29))).toBe('evening');
    // Night: 18:30 – 04:59
    expect(getTimePhaseFromDate(at(18, 30))).toBe('night');
    expect(getTimePhaseFromDate(at(19, 37))).toBe('night');
    expect(getTimePhaseFromDate(at(2, 0))).toBe('night');
    expect(getTimePhaseFromDate(at(4, 59))).toBe('night');

    expect(toLightingDayPhase('evening')).toBe('sunset');
    expect(toLightingDayPhase('night')).toBe('night');

    // serverTimeOffsetMs calculation & getRealNow()
    expect(computeServerTimeOffsetMs(1700005000000, 1700000000000)).toBe(5000000);
    expect(computeServerTimeOffsetMs(1700000000000, 1700002500000)).toBe(-2500000);

    const beforeLocal = Date.now();
    setServerTimeOffsetMs(120000, 'test');
    expect(getServerTimeOffsetMs()).toBe(120000);
    expect(getRealNow().getTime()).toBeGreaterThanOrEqual(beforeLocal + 119000);
    setServerTimeOffsetMs(0, 'local');

    // Settings timeMode manual vs auto toggle
    setDayPhase('morning', { manual: true });
    expect(getState().timeMode).toBe('manual');
    expect(getState().dayPhase).toBe('morning');
    setTimeMode('auto');
    expect(getState().timeMode).toBe('auto');
    expect(getState().dayPhase).toBe(toLightingDayPhase(getTimePhaseFromDate(getRealNow())));
  });

  it('TC-44: locks 08:00–22:00 shift clock to 210s at 1x across 60fps vs 144fps, freezes during modals/TTS & enforces 22:00 closing grace', () => {
    expect(formatClock(0)).toBe('08:00');
    expect(formatClock(4)).toBe('08:04');
    expect(formatClock(840)).toBe('22:00');
    expect(SHIFT_TOTAL_MINUTES / IN_GAME_MINUTES_PER_REAL_SECOND).toBe(210);
    expect(MAX_CONCURRENT).toBe(3);
    expect(QUOTA_CUSTOMERS).toBeGreaterThanOrEqual(15);
    expect(QUOTA_CUSTOMERS).toBeLessThanOrEqual(20);
    expect(SPAWN_INTERVAL_MIN_MS).toBe(10500);
    expect(SPAWN_INTERVAL_MAX_MS).toBe(12500);
    expect(CUSTOMER_PATIENCE_SECONDS).toBe(32);
    expect(computeClampedDeltaMs(1500, 1000)).toBe(100);

    // 1. Frame-rate independence: 1000ms at 60fps vs 144fps both advance exactly 4 in-game minutes at 1x
    const sim60 = { minutesElapsed: 0, doorsClosed: false, agents: [], activeCashier: null, activeThief: null };
    for (let i = 0; i < 60; i++) {
      stepShiftClockAndPatience(sim60, 1000 / 60, { speedMultiplier: 1, isPaused: false });
    }
    const sim144 = { minutesElapsed: 0, doorsClosed: false, agents: [], activeCashier: null, activeThief: null };
    for (let i = 0; i < 144; i++) {
      stepShiftClockAndPatience(sim144, 1000 / 144, { speedMultiplier: 1, isPaused: false });
    }
    expect(sim60.minutesElapsed).toBeCloseTo(4, 5);
    expect(sim144.minutesElapsed).toBeCloseTo(4, 5);

    // 2. Smart auto-pause freezes BOTH clock and active customer patience when modal open or TTS speaking
    const pausedSim = {
      minutesElapsed: 120,
      doorsClosed: false,
      agents: [{ state: DIALOGUE_STATES.ORDERING, waitedSeconds: 10, patienceExpired: false }],
      activeCashier: null,
      activeThief: null,
    };
    const modalPause = isShiftAutoPaused({ isModalOpen: true });
    const ttsPause = isShiftAutoPaused({ isTtsSpeaking: true });
    const hiddenPause = isShiftAutoPaused({ isDocumentHidden: true });
    expect(modalPause).toBe(true);
    expect(ttsPause).toBe(true);
    expect(hiddenPause).toBe(true);

    stepShiftClockAndPatience(pausedSim, 100, { speedMultiplier: 1, isPaused: modalPause });
    stepShiftClockAndPatience(pausedSim, 100, { speedMultiplier: 1, isPaused: ttsPause });
    expect(pausedSim.minutesElapsed).toBe(120);
    expect(pausedSim.agents[0].waitedSeconds).toBe(10);

    // 3. Closing grace period at 22:00: 今日帳本 waits until remaining in-store customers finish checkout & exit
    const graceSim = {
      minutesElapsed: 839.8,
      doorsClosed: false,
      agents: [{ state: DIALOGUE_STATES.ORDERING, waitedSeconds: 5, patienceExpired: false }],
      activeCashier: null,
      activeThief: null,
    };
    const at2200 = stepShiftClockAndPatience(graceSim, 100, { speedMultiplier: 1, isPaused: false });
    expect(graceSim.minutesElapsed).toBe(840);
    expect(graceSim.doorsClosed).toBe(true);
    expect(at2200.enteredClosingGrace).toBe(true);
    expect(at2200.readyForLedger).toBe(false);

    // Once the final customer pays and exits via 出口, readyForLedger turns true
    graceSim.agents = [];
    const afterExit = stepShiftClockAndPatience(graceSim, 50, { speedMultiplier: 1, isPaused: false });
    expect(afterExit.readyForLedger).toBe(true);
  });

  it('TC-45: enforces strict 3-customer total store capacity across shelf + cashier states & 1-Out -> 1-In replacement', () => {
    expect(INITIAL_WAVE_STAGGER_MS).toBe(1800);
    expect(REPLACEMENT_DOORWAY_BEAT_MS).toBe(900);

    let seq = 0;
    const makeAgent = () => {
      seq += 1;
      return {
        order: { orderId: `ord-${seq}` },
        state: DIALOGUE_STATES.ENTERING,
        waitedSeconds: 0,
        patienceExpired: false,
      };
    };

    const sim = {
      minutesElapsed: 10,
      doorsClosed: false,
      spawnedCount: 0,
      initialWaveRemaining: 3,
      pendingReplacements: 0,
      spawnCooldownMs: 100,
      agents: [],
      activeCashier: null,
    };

    // Initial wave spawns up to 3 shoppers staggered 1.8s apart
    expect(stepStoreSpawnWave(sim, 100, 1, makeAgent)).not.toBeNull();
    expect(getTotalCustomersInStore(sim.agents, sim.activeCashier)).toBe(1);
    expect(sim.spawnCooldownMs).toBe(1800);

    for (let i = 0; i < 18; i++) stepStoreSpawnWave(sim, 100, 1, makeAgent);
    expect(getTotalCustomersInStore(sim.agents, sim.activeCashier)).toBe(2);

    for (let i = 0; i < 18; i++) stepStoreSpawnWave(sim, 100, 1, makeAgent);
    expect(getTotalCustomersInStore(sim.agents, sim.activeCashier)).toBe(3);
    expect(canSpawnCustomer(sim)).toBe(false);

    // Moving shoppers from shelf -> 收銀台 queue STILL counts toward totalCustomersInStore === 3 (ZERO spawns!)
    sim.agents[0].state = DIALOGUE_STATES.TO_CASHIER;
    sim.agents[1].state = DIALOGUE_STATES.TO_CASHIER;
    sim.agents[2].state = DIALOGUE_STATES.ORDERING;
    expect(getTotalCustomersInStore(sim.agents, sim.activeCashier)).toBe(3);
    expect(canSpawnCustomer(sim)).toBe(false);
    expect(scheduleReplacementAfterCheckout(sim)).toBe(false);
    expect(stepStoreSpawnWave(sim, 100, 1, makeAgent)).toBeNull();

    // Completing payment on 1 cashier customer moves them to LEAVING -> total drops 3 -> 2 -> schedules 1 replacement after 0.9s
    advanceCustomerDialogueState(sim.agents[0], 'CHECKOUT_DONE');
    expect(sim.agents[0].state).toBe(DIALOGUE_STATES.LEAVING);
    expect(getTotalCustomersInStore(sim.agents, sim.activeCashier)).toBe(2);
    expect(canSpawnCustomer(sim)).toBe(true);
    expect(scheduleReplacementAfterCheckout(sim)).toBe(true);
    expect(sim.pendingReplacements).toBe(1);
    expect(sim.spawnCooldownMs).toBe(900);

    // Before 0.9s elapsed, replacement has not entered yet
    for (let i = 0; i < 8; i++) {
      expect(stepStoreSpawnWave(sim, 100, 1, makeAgent)).toBeNull();
    }
    // At 0.9s beat, exactly 1 replacement customer enters, restoring cap to 3/3
    const replacement = stepStoreSpawnWave(sim, 100, 1, makeAgent);
    expect(replacement).not.toBeNull();
    expect(getTotalCustomersInStore(sim.agents, sim.activeCashier)).toBe(3);
    expect(sim.pendingReplacements).toBe(0);
    expect(canSpawnCustomer(sim)).toBe(false);

    // At 22:00 (doorsClosed), never spawn even when slots free up
    sim.doorsClosed = true;
    sim.agents[1].state = DIALOGUE_STATES.LEAVING;
    expect(canSpawnCustomer(sim)).toBe(false);
    expect(scheduleReplacementAfterCheckout(sim)).toBe(false);
  });

  it('TC-46: parses VnExpress RSS XML, maps Vietnamese keywords to store categories, validates fallback_news & refreshLiveNews', async () => {
    // 1. RSS XML parsing strips CDATA & HTML tags cleanly
    const sampleXml = `
      <rss version="2.0"><channel>
        <item>
          <title><![CDATA[Xuất khẩu cà phê Việt Nam tăng mạnh đầu mùa hè]]></title>
          <description><![CDATA[<a href="https://vnexpress.net/a"><img src="x.jpg"/></a><br/>Nhu cầu cà phê đá và trà sữa tăng cao tại TP HCM.]]></description>
          <link>https://vnexpress.net/ca-phe-123.html</link>
          <pubDate>Mon, 16 Dec 2026 09:00:00 +0700</pubDate>
        </item>
        <item>
          <title><![CDATA[Trái cây miền Tây vào vụ rộ, xoài cát bán chạy]]></title>
          <description><![CDATA[Nông sản và trái cây tươi đổ về chợ đầu mối.]]></description>
          <link>https://vnexpress.net/trai-cay-456.html</link>
          <pubDate>Mon, 16 Dec 2026 09:10:00 +0700</pubDate>
        </item>
      </channel></rss>
    `;
    const parsed = parseVnExpressRssXml(sampleXml, 5);
    expect(parsed.length).toBe(2);
    expect(parsed[0].title_vi).toBe('Xuất khẩu cà phê Việt Nam tăng mạnh đầu mùa hè');
    expect(parsed[0].summary_vi).not.toContain('<img');
    expect(parsed[0].summary_vi).not.toContain('CDATA');

    // 2. Vietnamese + Traditional Chinese demand category mapping
    expect(classifyNewsDemandCategory('Xuất khẩu cà phê Việt Nam').demandCategoryId).toBe('drinks');
    expect(classifyNewsDemandCategory('Trái cây miền Tây xoài cát').demandCategoryId).toBe('fruits');
    expect(classifyNewsDemandCategory('Khai giảng năm học mới học sinh mua sách').demandCategoryId).toBe('stationery');
    expect(classifyNewsDemandCategory('Thanh toán công nghệ ví điện tử').demandCategoryId).toBe('tech_3c');
    expect(classifyNewsDemandCategory('Bánh kẹo đặc sản ẩm thực chợ đêm').demandCategoryId).toBe('snacks');
    expect(classifyNewsDemandCategory('Chăm sóc thú cưng chó mèo').demandCategoryId).toBe('pets');

    // 3. Curated fallback_news.js schema (6 VnExpress bilingual articles)
    expect(FALLBACK_VNEXPRESS_ARTICLES.length).toBe(6);
    for (const art of FALLBACK_VNEXPRESS_ARTICLES) {
      expect(art.id).toBeTruthy();
      expect(art.title_zh).toMatch(/[\u4e00-\u9fff]/);
      expect(art.pinyin.length).toBeGreaterThan(5);
      expect(art.zhuyin).toMatch(/[\u3105-\u3129]/);
      expect(art.title_vi.length).toBeGreaterThan(5);
      expect(art.demandCategoryId).toBeTruthy();
    }

    const fallbackBundle = buildOfflineFallbackBundle('2026-12-16');
    expect(fallbackBundle.feedSource).toBe('VnExpress Việt Nam');
    expect(fallbackBundle.articles.length).toBe(6);
    expect(fallbackBundle.articles[0].meaning_vi).toContain('[VnExpress]');

    // 4. Auto-refresh calls /api/vnexpress-news?refresh=1 and builds complete Pinyin + Zhuyin
    const origFetch = globalThis.fetch;
    let calledUrl = '';
    globalThis.fetch = async (url) => {
      calledUrl = String(url);
      return {
        ok: true,
        json: async () => ({
          ok: true,
          feedSource: 'VnExpress Việt Nam',
          updatedAt: '2026-12-16T12:00:00.000Z',
          articles: [
            {
              id: 'vne-live-1',
              title_zh: '越南咖啡出口大增',
              summary_zh: '越南咖啡在亞洲市場廣受歡迎。',
              title_vi: 'Xuất khẩu cà phê Việt Nam tăng mạnh',
              summary_vi: 'Cà phê Việt Nam được ưa chuộng tại châu Á.',
              link: 'https://vnexpress.net/ca-phe',
              pubDate: 'Mon, 16 Dec 2026 12:00:00 +0700',
              demandCategoryId: 'drinks',
            },
          ],
        }),
      };
    };
    try {
      const refreshed = await refreshLiveNews({ forceRefresh: true });
      expect(calledUrl).toBe('/api/vnexpress-news?refresh=1');
      expect(refreshed.mode).toBe('live-vnexpress');
      expect(refreshed.articles[0].headlineHanzi).toBe('越南咖啡出口大增');
      expect(refreshed.articles[0].headlineZhuyin).toMatch(/[\u3105-\u3129]/);
      expect(refreshed.articles[0].meaning_vi).toContain('[VnExpress] Xuất khẩu cà phê Việt Nam tăng mạnh');
    } finally {
      globalThis.fetch = origFetch;
    }

    const built = buildAutoParsedArticles([{ title_vi: 'Trà xanh Thái Nguyên', title_zh: '越南綠茶熱銷' }]);
    expect(built[0].boostedCategory).toBe('drinks');
  });

  it('TC-47: validates JSON save export/import schema cleanly', () => {
    const exported = exportSaveJson(getState());
    const valid = validateSaveJson(exported);
    expect(valid.ok).toBe(true);
    expect(valid.database.meta.version).toBe(2);

    expect(validateSaveJson('{bad json').ok).toBe(false);
    expect(validateSaveJson(JSON.stringify({ meta: { version: 1 }, player: {} })).ok).toBe(false);
    expect(validateSaveJson(JSON.stringify({ meta: { version: 2 }, player: { day: 0, money: -10 } })).ok).toBe(false);
  });

  it('TC-49: eliminates 3-tier vocabulary inflation (0 on fresh start, Chương 1 = 0, 64x repeated greeting = 1, Day 1 totalWords < 40)', () => {
    const freshStats = computeTocflStats({
      learnedWords: {},
      seenChapters: [1],
      uniqueDialoguePhrases: [],
      completedNewsQuizIds: [],
      tocflStats: { livestreamsCompleted: 0, b2bContractsSigned: 0 },
    });
    expect(freshStats.activeWords).toBe(0);
    expect(freshStats.compoundWords).toBe(0);
    expect(freshStats.readingWords).toBe(0);
    expect(freshStats.totalWords).toBe(0);

    // Repeating the same greeting 64 times stays strictly deduplicated as 1 unique phrase
    setState(
      {
        storeTier: 1,
        hasCreatedCharacter: true,
        learnedWords: {},
        seenChapters: [1],
        uniqueDialoguePhrases: [],
        completedNewsQuizIds: [],
        tocflStats: {
          newsReadCount: 0,
          greetingsCount: 0,
          livestreamsCompleted: 0,
          b2bContractsSigned: 0,
          passiveExportIncomeDaily: 0,
          signedContractIds: [],
          completedLivestreamIds: [],
        },
      },
      { skipStageAutoCheck: true }
    );
    for (let i = 0; i < 64; i++) {
      recordDialoguePhrase('歡迎光臨！請問需要什麼？');
      recordStreetGreeting('歡迎光臨！請問需要什麼？');
    }
    const after64 = computeTocflStats(getState());
    expect(after64.uniqueDialogueCount).toBe(1);
    expect(after64.readingWords).toBe(1);

    // Day 1 restock (up to 8 starter items) must keep totalWords realistic (< 40, never 227 or 1000+)
    const day1Learned = {};
    for (const id of DAY1_STARTER_IDS) {
      day1Learned[id] = { itemId: id, learnedOnDay: 1, encounters: 1, correctCount: 1, tier: 'seen' };
    }
    const day1Stats = computeTocflStats({
      learnedWords: day1Learned,
      seenChapters: [1],
      uniqueDialoguePhrases: ['歡迎光臨！請問需要什麼？', '早安！今天天氣真好！'],
      completedNewsQuizIds: [],
      tocflStats: { livestreamsCompleted: 0, b2bContractsSigned: 0 },
    });
    expect(day1Stats.activeWords).toBe(DAY1_STARTER_IDS.length);
    expect(day1Stats.compoundWords).toBe(day1Stats.compoundCount); // strictly 1 per unlocked compound (no ×5)
    expect(day1Stats.totalWords).toBeLessThan(40);
  });

  it('TC-50: enforces per-stage completion targets (GĐ1: 700 rep / NT$2,000 / 150 words -> unlocks GĐ2) & non-destructive setProficiencyLevel', () => {
    const g1 = STORE_STAGES[0];
    expect(g1.targetRep).toBe(700);
    expect(g1.targetMoney).toBe(2000);
    expect(g1.targetWords).toBe(150);

    for (const st of STORE_STAGES) {
      expect(st.targetRep).toBeGreaterThan(0);
      expect(st.targetMoney).toBeGreaterThan(0);
      expect(st.targetWords).toBeGreaterThan(0);
    }

    // GĐ1 completion targets govern unlocking GĐ2
    const notReady = checkStageEligibility({
      storeTier: 1,
      reputation: 0,
      money: 1500,
      learnedWords: {},
      seenChapters: [1],
      uniqueDialoguePhrases: [],
      completedNewsQuizIds: [],
    });
    expect(notReady.canUpgrade).toBe(false);
    expect(notReady.repMet).toBe(false);
    expect(notReady.moneyMet).toBe(false);
    expect(notReady.wordsMet).toBe(false);

    // Non-destructive setProficiencyLevel never injects starter words or promotes Pre-A1 -> Pre-A1+
    setState(
      {
        storeTier: 1,
        learnedWords: {},
        seenChapters: [1],
        uniqueDialoguePhrases: [],
        completedNewsQuizIds: [],
        tocflStats: {
          newsReadCount: 0,
          greetingsCount: 0,
          livestreamsCompleted: 0,
          b2bContractsSigned: 0,
          passiveExportIncomeDaily: 0,
          signedContractIds: [],
          completedLivestreamIds: [],
        },
      },
      { skipStageAutoCheck: true }
    );
    for (const lvl of ['beginner', 'basic', 'intermediate', 'advanced']) {
      setProficiencyLevel(lvl);
      expect(Object.keys(getState().learnedWords)).toHaveLength(0);
      expect(getTotalTocflVocabCount(getState())).toBe(0);
      expect(getCurrentTocflMeta(getState()).tocflCode).toBe('Pre-A1');
    }
  });

  it('TC-51: performs complete 3-layer Hard Reset (Disk DELETE + IndexedDB + localStorage) to stage 1 & 0 totalWords', async () => {
    window.localStorage.setItem('jinlu_local_db_v2_backup', '{"meta":{"version":2}}');
    window.localStorage.setItem('jinlu_vnexpress_news_2026-12-16', '{"ok":true}');
    window.localStorage.setItem('taiwan-zahuodian-save-v1', '{"legacy":true}');

    const origFetch = globalThis.fetch;
    let deletedDiskUrl = '';
    let deletedMethod = '';
    globalThis.fetch = async (url, init = {}) => {
      deletedDiskUrl = String(url);
      deletedMethod = String(init.method || 'GET').toUpperCase();
      return { ok: true, status: 200, json: async () => ({ ok: true, deleted: true }) };
    };
    try {
      await hardResetGame();
    } finally {
      globalThis.fetch = origFetch;
    }

    expect(deletedDiskUrl).toBe('/api/local-db');
    expect(deletedMethod).toBe('DELETE');
    expect(isAutoSaveSuspended()).toBe(true);
    expect(window.localStorage.getItem('jinlu_local_db_v2_backup')).toBeNull();
    expect(window.localStorage.getItem('jinlu_vnexpress_news_2026-12-16')).toBeNull();
    expect(window.localStorage.getItem('taiwan-zahuodian-save-v1')).toBeNull();

    const s = getState();
    expect(s.storeTier).toBe(1);
    expect(s.day).toBe(1);
    expect(s.money).toBe(0);
    expect(s.reputation).toBe(0);
    expect(Object.keys(s.learnedWords)).toHaveLength(0);
    expect(Object.keys(s.inventory)).toHaveLength(0);
    expect(s.seenChapters).toEqual([1]);
    expect(s.uniqueDialoguePhrases).toEqual([]);
    expect(s.hasCreatedCharacter).toBe(false);
    expect(s.hasReceivedStartupGrant).toBe(false);
    expect(s.hasRestockedToday).toBe(false);
    expect(computeTocflStats(s).totalWords).toBe(0);
  });
});
