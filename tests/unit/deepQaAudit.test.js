import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkStageEligibility,
  computeTocflStats,
  getNextStageMeta,
  getStageMeta,
  STORE_STAGES,
} from '../../js/data/narrative.js';
import {
  getClearanceWholesalePrice,
  VOCABULARY,
  VOCAB_MAP,
} from '../../js/data/vocabulary.js';
import {
  buildStructuredDb,
  exportSaveJson,
  extractStatePatch,
  migrateAndSanitizeDatabase,
  scheduleHybridAutoSave,
  setIsCloudStaticMode,
  validateSaveJson,
} from '../../js/core/localDb.js';
import { computeSrsOrderWeight } from '../../js/ui/shopView.js';
import {
  clampStreetBubbleX,
  computeStreetDialogueDurationMs,
  getMinStreetConversationSpacing,
  STREET_BUBBLE_Z_INDEX,
  STREET_CHAT_BEAT_MS,
  STREET_CHAT_TAP_EXTEND_MS,
} from '../../js/ui/streetView.js';
import {
  completeWholesalePurchase,
  finishShopDay,
  getState,
  hardResetGame,
  importSaveDatabase,
  isAutoSaveSuspended,
  setState,
  startNextDay,
  upgradeStore,
} from '../../js/core/state.js';
import {
  buildSmartMarketRecommendation,
  getEffectiveWholesalePrice,
  isItemOnClearance,
} from '../../js/ui/marketView.js';

function collectFilesRecursive(dirPath, ext = '.js') {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results;
}

function buildStateWithExactWords(targetWordCount) {
  // Use unique dialogue phrases (1 word each) + unique learned items when needed for exact word boundary testing
  const count = Math.max(0, Number(targetWordCount) || 0);
  const dialogues = Array.from({ length: count }, (_, i) => `boundary_phrase_${i}`);
  return {
    learnedWords: {},
    seenChapters: [1],
    uniqueDialoguePhrases: dialogues,
    completedNewsQuizIds: [],
    tocflStats: {
      newsReadCount: 0,
      greetingsCount: dialogues.length,
      livestreamsCompleted: 0,
      b2bContractsSigned: 0,
      passiveExportIncomeDaily: 0,
      signedContractIds: [],
      completedLivestreamIds: [],
    },
  };
}

describe('Deep QA Audit & Stress Tests (TC-52 to TC-56)', () => {
  it('TC-52: validates exact GĐ1->GĐ9 progression boundaries (target - 1 vs target) and safe GĐ9 cap (no GĐ10 crash)', () => {
    for (let i = 0; i < STORE_STAGES.length - 1; i++) {
      const st = STORE_STAGES[i];
      const next = STORE_STAGES[i + 1];
      const exactWordsState = buildStateWithExactWords(st.targetWords);
      const minusOneWordsState = buildStateWithExactWords(st.targetWords - 1);

      // Missing 1 reputation -> blocked
      const missRep = checkStageEligibility({
        ...exactWordsState,
        storeTier: st.stage,
        reputation: st.targetRep - 1,
        money: st.targetMoney,
      });
      expect(missRep.canUpgrade).toBe(false);
      expect(missRep.repMet).toBe(false);
      expect(missRep.moneyMet).toBe(true);
      expect(missRep.wordsMet).toBe(true);

      // Missing NT$1 -> blocked
      const missMoney = checkStageEligibility({
        ...exactWordsState,
        storeTier: st.stage,
        reputation: st.targetRep,
        money: st.targetMoney - 1,
      });
      expect(missMoney.canUpgrade).toBe(false);
      expect(missMoney.moneyMet).toBe(false);

      // Missing 1 TOCFL word -> blocked
      const missWords = checkStageEligibility({
        ...minusOneWordsState,
        storeTier: st.stage,
        reputation: st.targetRep,
        money: st.targetMoney,
      });
      expect(missWords.canUpgrade).toBe(false);
      expect(missWords.wordsMet).toBe(false);

      // Exact targets met -> eligible for GĐ[n+1]
      const metAll = checkStageEligibility({
        ...exactWordsState,
        storeTier: st.stage,
        reputation: st.targetRep,
        money: st.targetMoney,
      });
      expect(metAll.canUpgrade).toBe(true);
      expect(metAll.nextStage?.stage).toBe(next.stage);
    }

    // GĐ9 cap check: no GĐ10 reference, upgradeStore returns false cleanly
    const g9 = STORE_STAGES[8];
    expect(g9.stage).toBe(9);
    expect(g9.targetWords).toBe(10000);
    expect(getNextStageMeta(9)).toBeNull();
    expect(getStageMeta(10).stage).toBe(9);

    const g9Done = checkStageEligibility({
      ...buildStateWithExactWords(10000),
      storeTier: 9,
      reputation: g9.targetRep,
      money: g9.targetMoney,
    });
    expect(g9Done.isMaxStage).toBe(true);
    expect(g9Done.canUpgrade).toBe(false);
    expect(g9Done.nextStage).toBeNull();
    expect(g9Done.repMet).toBe(true);
    expect(g9Done.moneyMet).toBe(true);
    expect(g9Done.wordsMet).toBe(true);

    setState(
      {
        storeTier: 9,
        reputation: 99999,
        money: 9999999,
      },
      { skipStageAutoCheck: true }
    );
    expect(upgradeStore()).toBe(false);
    expect(getState().storeTier).toBe(9);
  });

  it('TC-53: stress-tests full COGS & inventory cycle across all 139 items (45-70% margins, NT$5 steps, 1x/day market lock, -30% clearance, max 5 new/day, zero walkaway cash penalty)', () => {
    expect(VOCABULARY.length).toBeGreaterThanOrEqual(139);
    for (const item of VOCABULARY) {
      expect(item.buy_price % 5).toBe(0);
      expect(item.sell_price % 5).toBe(0);
      const marginPct = ((item.sell_price - item.buy_price) / item.buy_price) * 100;
      expect(marginPct).toBeGreaterThanOrEqual(45);
      expect(marginPct).toBeLessThanOrEqual(70);
      const clearance = getClearanceWholesalePrice(item.buy_price, true);
      expect(clearance).toBe(Math.max(1, Math.round(item.buy_price * 0.7)));
      expect(clearance).toBeLessThan(item.buy_price);
    }

    // Start clean on Day 1 with NT$1,500
    setState(
      {
        day: 1,
        storeTier: 1,
        money: 1500,
        reputation: 50,
        securityHired: false,
        hasRestockedToday: false,
        unlockedCategories: ['fruits', 'drinks'],
        learnedWords: {},
        inventory: {},
        yesterdayLeftoverIds: [],
        dailyQuests: [],
      },
      { skipStageAutoCheck: true }
    );

    // Day 1 Wholesale purchase -> locks market for rest of Day 1
    completeWholesalePurchase({
      newItemIds: ['apple', 'banana', 'mineral_water', 'bubble_tea'],
      cartQuantities: { apple: 3, banana: 2, mineral_water: 2, bubble_tea: 2 },
      totalCost: 155,
    });
    expect(getState().hasRestockedToday).toBe(true);
    expect(getState().money).toBe(1345);
    expect(getState().inventory.apple).toBe(3);

    // Simulate Day 1 shift: sell 1 apple (buy 15, sell 25) + 2 walkaways; leave unsold stock on shelves
    setState({ inventory: { ...getState().inventory, apple: 2 } }, { skipStageAutoCheck: true });
    const moneyBeforeClose = getState().money;
    finishShopDay({
      revenue: 25,
      tips: 5,
      loyalBonus: 0,
      loyalSatisfied: 0,
      loyalTotal: 0,
      cogs: 15,
      walkaways: 2,
      customersServed: 1,
      customersTotal: 3,
      outOfStockCount: 0,
      cashierCorrect: 1,
      cashierTotal: 1,
      reputationEarned: 12,
      salesByItem: { apple: 1 },
      stolenItems: [],
    });

    // Zero walkaway cash penalty & strict sold-goods COGS profit
    expect(getState().todayReport.netProfit).toBe(15); // 25 + 5 - 15
    expect(getState().money).toBe(moneyBeforeClose + 30); // +revenue +tip, zero cash penalty for 2 walkaways
    expect(getState().inventory.apple).toBe(2);
    expect(getState().inventory.banana).toBe(2);
    expect(getState().todayReport.leftoverItemIds).toEqual(
      expect.arrayContaining(['apple', 'banana', 'mineral_water', 'bubble_tea'])
    );

    // Advance to Day 2 -> market unlocks, leftovers receive -30% 清倉 clearance pricing, max 5 new items recommended
    startNextDay();
    const s2 = getState();
    expect(s2.day).toBe(2);
    expect(s2.hasRestockedToday).toBe(false);
    expect(isItemOnClearance('apple', s2)).toBe(true);
    expect(getEffectiveWholesalePrice(VOCAB_MAP.apple, s2)).toBe(
      getClearanceWholesalePrice(VOCAB_MAP.apple.buy_price, true)
    );
    const rec = buildSmartMarketRecommendation(s2);
    expect(rec.recommendedNewIds.length).toBeLessThanOrEqual(5);
    expect(rec.clearanceIds).toEqual(expect.arrayContaining(['apple', 'banana']));
  });

  it('TC-54: sanitizes legacy/corrupted saves with zero ghost words and preserves exact 3-tier TOCFL weights', () => {
    const corruptedLegacyDb = {
      meta: { version: 2 },
      player: { money: 500, day: 1, reputation: 0, storeStage: 1 },
      vocabulary_mastery: {}, // 0 learned items
      inventory: {},
      narrative: {
        currentChapter: 1,
        seenChapters: [1, 1, 1], // duplicate Ch1 must still yield 0 bonus words
        readNewsIds: ['art_dup', 'art_dup'], // duplicate quiz ID must count once (+3)
        // uniqueDialoguePhrases intentionally missing (legacy save)
      },
      tocfl: {
        newsReadCount: 500, // old inflated counter must NOT add 500 * 25 ghost words
        greetingsCount: 999, // old inflated counter must NOT add 999 * 5 ghost words
        livestreamsCompleted: 0,
        b2bContractsSigned: 0,
      },
    };

    const patch = extractStatePatch(corruptedLegacyDb);
    const stats = computeTocflStats(patch);
    expect(stats.activeWords).toBe(0);
    expect(stats.compoundWords).toBe(0);
    expect(stats.uniqueDialogueCount).toBe(0);
    expect(stats.solvedNewsCount).toBe(1); // deduplicated from ['art_dup', 'art_dup']
    expect(stats.bonusChaptersCount).toBe(0); // Ch1 = 0
    expect(stats.readingWords).toBe(3); // ONLY +3 for 1 unique solved news quiz
    expect(stats.totalWords).toBe(3);

    // Full multi-tier exact verification including Chapters 2-9 & Stage 7/8
    const multiStats = computeTocflStats({
      learnedWords: { apple: { itemId: 'apple', tier: 'mastered' } }, // +1 active (蘋果 has 果 root -> 5 compounds)
      seenChapters: [1, 2, 3, 2], // unique Ch2, Ch3 -> 2 * 10 = +20
      uniqueDialoguePhrases: ['早安！', '早安！', '晚安！'], // 2 unique -> +2
      completedNewsQuizIds: ['q1', 'q2', 'q1'], // 2 unique -> 2 * 3 = +6
      tocflStats: {
        livestreamsCompleted: 2, // 2 * 5 = +10
        b2bContractsSigned: 3, // 3 * 5 = +15
      },
    });
    expect(multiStats.activeWords).toBe(1);
    expect(multiStats.compoundWords).toBe(multiStats.compoundCount);
    expect(multiStats.readingWords).toBe(2 + 6 + 20 + 10 + 15);
    expect(multiStats.totalWords).toBe(1 + multiStats.compoundWords + 53);
  });

  it('TC-55: static brand & localization guardrail (zero ¥, HSK, 招財貓, Mèo Thần Tài, zh-CN; 100% 繁體中文 + Pinyin + 注音)', () => {
    const root = process.cwd();
    const scanFiles = [
      path.join(root, 'index.html'),
      ...collectFilesRecursive(path.join(root, 'js', 'data'), '.js'),
      ...collectFilesRecursive(path.join(root, 'js', 'ui'), '.js'),
      ...collectFilesRecursive(path.join(root, 'js', 'core'), '.js'),
    ];
    expect(scanFiles.length).toBeGreaterThan(20);

    const violations = [];
    for (const file of scanFiles) {
      const text = fs.readFileSync(file, 'utf-8');
      const rel = path.relative(root, file);
      if (/¥/.test(text)) violations.push(`${rel}: contains forbidden ¥ currency`);
      if (/\bHSK\b/i.test(text)) violations.push(`${rel}: contains forbidden HSK reference`);
      if (/招財貓|Mèo Thần Tài/i.test(text)) violations.push(`${rel}: contains forbidden 招財貓/Mèo Thần Tài`);
      if (/zh-CN|zh_CN/i.test(text)) violations.push(`${rel}: contains forbidden zh-CN locale`);
    }
    expect(violations).toEqual([]);

    // Every single vocabulary item must have Traditional Chinese, Pinyin, Bopomofo Zhuyin & clean Vietnamese meaning
    for (const item of VOCABULARY) {
      expect(item.hanzi, `${item.id} hanzi`).toMatch(/[\u4e00-\u9fff]/);
      expect((item.pinyin || '').trim().length, `${item.id} pinyin`).toBeGreaterThan(0);
      expect(item.zhuyin, `${item.id} zhuyin`).toMatch(/[\u3105-\u3129]/);
      expect((item.meaning_vi || '').trim().length, `${item.id} meaning_vi`).toBeGreaterThan(0);
      expect(item.meaning_vi, `${item.id} meaning_vi leaked Hanzi`).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('TC-56: blocks concurrent auto-save race during Hard Reset & verifies JSON Export -> Import round-trip + malformed file rejection', async () => {
    setIsCloudStaticMode(false);
    const fetchCalls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      const method = String(init.method || 'GET').toUpperCase();
      fetchCalls.push({ url: String(url), method });
      return { ok: true, status: 200, json: async () => ({ ok: true, deleted: method === 'DELETE' }) };
    };

    try {
      // Queue a debounced auto-save, then immediately trigger hardResetGame() before the 500ms timer fires
      const pendingDb = buildStructuredDb(getState());
      scheduleHybridAutoSave(pendingDb, () => {});
      window.localStorage.setItem('jinlu_local_db_v2_backup', JSON.stringify(pendingDb));

      await hardResetGame();

      // Even if a concurrent non-resuming state write happens right after reset, auto-save stays suspended
      setState({ money: 123 }, { skipStageAutoCheck: true });
      await new Promise((r) => setTimeout(r, 600));

      const postCallsAfterReset = fetchCalls.filter((c) => c.method === 'POST');
      const deleteCalls = fetchCalls.filter((c) => c.method === 'DELETE' && c.url === '/api/local-db');
      expect(deleteCalls.length).toBeGreaterThanOrEqual(1);
      expect(postCallsAfterReset.length).toBe(0);
      expect(isAutoSaveSuspended()).toBe(true);
      expect(window.localStorage.getItem('jinlu_local_db_v2_backup')).toBeNull();
    } finally {
      globalThis.fetch = origFetch;
    }

    // Export -> Import round-trip fidelity
    setState(
      {
        day: 4,
        money: 2850,
        reputation: 410,
        storeTier: 1,
        learnedWords: {
          apple: { itemId: 'apple', learnedOnDay: 1, encounters: 4, correctCount: 4, tier: 'recognized' },
          bubble_tea: { itemId: 'bubble_tea', learnedOnDay: 2, encounters: 6, correctCount: 6, tier: 'mastered' },
        },
        inventory: { apple: 5, bubble_tea: 3 },
        seenChapters: [1],
        uniqueDialoguePhrases: ['早安！', '歡迎光臨！請問需要什麼？'],
        hasCreatedCharacter: true,
        hasReceivedStartupGrant: true,
      },
      { skipStageAutoCheck: true, skipAutoSave: true }
    );
    const exportedJson = exportSaveJson(getState());
    const validated = validateSaveJson(exportedJson);
    expect(validated.ok).toBe(true);

    // Wipe state, then re-import and confirm exact restoration
    setState({ day: 1, money: 0, reputation: 0, learnedWords: {}, inventory: {}, uniqueDialoguePhrases: [] }, { skipAutoSave: true, skipStageAutoCheck: true });
    importSaveDatabase(validated.database);
    const restored = getState();
    expect(restored.day).toBe(4);
    expect(restored.money).toBe(2850);
    expect(restored.reputation).toBe(410);
    expect(restored.inventory.apple).toBe(5);
    expect(restored.inventory.bubble_tea).toBe(3);
    expect(restored.uniqueDialoguePhrases).toEqual(['早安！', '歡迎光臨！請問需要什麼？']);
    expect(Object.keys(restored.learnedWords)).toEqual(['apple', 'bubble_tea']);

    // Malformed / corrupted JSON rejection checks
    expect(validateSaveJson('').ok).toBe(false);
    expect(validateSaveJson('null').ok).toBe(false);
    expect(validateSaveJson('[]').ok).toBe(false);
    expect(validateSaveJson('{corrupted').ok).toBe(false);
    expect(validateSaveJson(JSON.stringify({ meta: { version: 99 }, player: { day: 1, money: 0 } })).ok).toBe(false);
    expect(validateSaveJson(JSON.stringify({ meta: { version: 2 }, player: { day: 1, money: -50 } })).ok).toBe(false);
    expect(validateSaveJson(JSON.stringify({ meta: { version: 2 }, player: { day: 1, money: 100 }, inventory: [] })).ok).toBe(false);
    expect(validateSaveJson(JSON.stringify({ meta: { version: 2 }, player: { day: 1, money: 100 }, vocabulary_mastery: 'bad' })).ok).toBe(false);
  });

  it('TC-59: validates street dialogue dynamic duration (>=4.8s..7.0s), NPC spacing, viewport clamping & z-index layering', () => {
    expect(computeStreetDialogueDurationMs('吃飽了嗎？')).toBe(4800);
    expect(computeStreetDialogueDurationMs('聽說新開的雜貨店茶葉蛋超香！')).toBe(2800 + 14 * 240);
    expect(computeStreetDialogueDurationMs('這是一段非常長非常長的台灣老街文化與夜市美食介紹句子！')).toBe(7000);
    expect(STREET_CHAT_BEAT_MS).toBe(250);
    expect(STREET_CHAT_TAP_EXTEND_MS).toBe(3000);
    expect(getMinStreetConversationSpacing(1280)).toBe(84);
    expect(getMinStreetConversationSpacing(390)).toBe(68);
    expect(STREET_BUBBLE_Z_INDEX).toBeGreaterThan(28); // strictly above building CTA buttons
    expect(STREET_BUBBLE_Z_INDEX).toBeLessThan(40); // strictly below Top HUD & Modals

    const leftClamp = clampStreetBubbleX({ speakerScreenX: 5, bubbleWidth: 280, viewportWidth: 1280, margin: 12 });
    expect(leftClamp.leftPx).toBe(12);
    expect(leftClamp.tailOffsetPx).toBeGreaterThanOrEqual(18);

    const rightClamp = clampStreetBubbleX({ speakerScreenX: 1275, bubbleWidth: 280, viewportWidth: 1280, margin: 12 });
    expect(rightClamp.leftPx + 280).toBeLessThanOrEqual(1268);
    expect(rightClamp.tailOffsetPx).toBeLessThanOrEqual(280 - 18);
  });

  it('TC-60: migrateAndSanitizeDatabase strips prototype-polluting keys & clamps negative/NaN inventory, stage & affinities', () => {
    const raw = JSON.parse(
      '{"meta":{"version":2},"__proto__":{"polluted":true},"constructor":{"bad":1},"player":{"money":-500,"day":0,"reputation":-20,"storeStage":99,"rating":9.9},"inventory":{"apple":-5,"banana":"NaN","coffee":3.9,"__proto__":99},"narrative":{"currentChapter":99,"npcAffinities":{"hu_ge":250,"zhang_shu":-40},"seenChapters":[1,2,99,-1]}}'
    );
    const clean = migrateAndSanitizeDatabase(raw);
    expect(Object.prototype.hasOwnProperty.call(clean, 'constructor')).toBe(false);
    expect(Object.prototype.polluted).toBeUndefined();
    expect(clean.player.money).toBe(0);
    expect(clean.player.day).toBe(1);
    expect(clean.player.reputation).toBe(0);
    expect(clean.player.storeStage).toBe(9);
    expect(clean.player.rating).toBe(5.0);
    expect(clean.inventory.apple).toBe(0);
    expect(clean.inventory.banana).toBe(0);
    expect(clean.inventory.coffee).toBe(3);
    expect(clean.narrative.npcAffinities.hu_ge).toBe(100);
    expect(clean.narrative.npcAffinities.zhang_shu).toBe(0);
    expect(clean.narrative.seenChapters).toEqual([1, 2]);
  });

  it('TC-61: SRS weak-word order weighting favors seen & <65% accuracy words (2x) over mastered words (0.7x)', () => {
    expect(computeSrsOrderWeight({ tier: 'seen', encounters: 1, correctCount: 1 })).toBe(2.0);
    expect(computeSrsOrderWeight({ tier: 'recognized', encounters: 4, correctCount: 2 })).toBe(2.0); // 50% < 65%
    expect(computeSrsOrderWeight({ tier: 'recognized', encounters: 4, correctCount: 3 })).toBe(1.0); // 75% >= 65%
    expect(computeSrsOrderWeight({ tier: 'mastered', encounters: 6, correctCount: 6 })).toBe(0.7);
  });
});
