import { beforeEach, describe, expect, it } from 'vitest';
import { onRequestPost as futuFunctionPost } from '../../functions/api/futu-agent.js';
import {
  askFutuAgent,
  buildFutuContextSnapshot,
  clearUserGeminiKey,
  FUTU_BYOK_STORAGE_KEY,
  getUserGeminiKey,
  sanitizeFutuText,
  setUserGeminiKey,
  validateFutuResponse,
} from '../../js/core/futuAgent.js';
import { buildFutuOfflineResponse } from '../../js/core/futuOfflineFallback.js';
import {
  exportSaveDatabase,
  exportSaveJson,
  setIsCloudStaticMode,
} from '../../js/core/localDb.js';
import { getState, hardResetGame, setState } from '../../js/core/state.js';
import { VOCAB_MAP } from '../../js/data/vocabulary.js';

describe('福兔 AI Agent (v1.1) — Context Snapshot, Guardrails, Offline Fallback, BYOK & Edge Failover', () => {
  beforeEach(() => {
    clearUserGeminiKey();
    setIsCloudStaticMode(true);
  });

  it('TC-62: builds compact context snapshot (~500 tokens) with zero crash on fresh Day 1 / 0字 state', () => {
    const freshSnapshot = buildFutuContextSnapshot({
      day: 1,
      money: 0,
      reputation: 0,
      storeTier: 1,
      hasRestockedToday: false,
      unlockedCategories: ['fruits', 'drinks'],
      learnedWords: {},
      inventory: {},
      yesterdayLeftoverIds: [],
      seenChapters: [1],
      uniqueDialoguePhrases: [],
    });

    expect(freshSnapshot.player.day).toBe(1);
    expect(freshSnapshot.player.storeTier).toBe(1);
    expect(freshSnapshot.player.tocflLevel).toBe('Pre-A1');
    expect(freshSnapshot.player.tocflWords).toBe(0);
    expect(freshSnapshot.player.money).toBe(0);
    expect(freshSnapshot.player.stageKpi.rep.target).toBe(700);
    expect(freshSnapshot.player.stageKpi.money.target).toBe(2000);
    expect(freshSnapshot.player.stageKpi.words.target).toBe(150);
    expect(freshSnapshot.weakWords).toEqual([]);
    expect(freshSnapshot.marketBrief.length).toBeGreaterThan(0);
    expect(freshSnapshot.marketBrief.length).toBeLessThanOrEqual(15);

    // Compact size check (well under 4 KB JSON)
    expect(JSON.stringify(freshSnapshot).length).toBeLessThan(4096);

    // Zero crash on completely empty/undefined state
    expect(() => buildFutuContextSnapshot({})).not.toThrow();
    expect(() => buildFutuContextSnapshot(undefined)).not.toThrow();

    // Weak words sorted by lowest accuracy (max 6)
    const richSnapshot = buildFutuContextSnapshot({
      day: 3,
      money: 1200,
      reputation: 180,
      storeTier: 1,
      unlockedCategories: ['fruits', 'drinks'],
      yesterdayLeftoverIds: ['apple'],
      learnedWords: {
        apple: { itemId: 'apple', encounters: 5, correctCount: 1, tier: 'seen' }, // 0.2
        banana: { itemId: 'banana', encounters: 4, correctCount: 4, tier: 'recognized' }, // 1.0
        bubble_tea: { itemId: 'bubble_tea', encounters: 4, correctCount: 2, tier: 'recognized' }, // 0.5
        coffee: { itemId: 'coffee', encounters: 10, correctCount: 9, tier: 'mastered' }, // 0.9
      },
      inventory: { apple: 2, banana: 0 },
    });
    expect(richSnapshot.weakWords[0].id).toBe('apple');
    expect(richSnapshot.weakWords[0].accuracy).toBe(0.2);
    expect(richSnapshot.weakWords[1].id).toBe('bubble_tea');
    expect(richSnapshot.marketBrief[0].id).toBe('apple');
    expect(richSnapshot.marketBrief[0].isClearance).toBe(true);
  });

  it('TC-63: validateFutuResponse() rejects invalid/locked IDs, clamps budget & >5 new items/day, prioritizes -30% 清倉, and strips forbidden tokens', () => {
    const state = {
      day: 2,
      money: 200,
      storeTier: 1,
      hasRestockedToday: false,
      unlockedCategories: ['fruits', 'drinks'],
      yesterdayLeftoverIds: ['apple'],
      learnedWords: {
        apple: { itemId: 'apple', encounters: 2, correctCount: 2, tier: 'recognized' },
      },
      inventory: { apple: 1 },
      npcAffinities: { pang_laoban: 10 },
    };

    const hostilePayload = {
      mood: 'invalid_mood',
      reply_vi: 'Mua giá ¥50 cho kỳ thi HSK 1 cùng 招財貓 và Mèo Thần Tài bằng giọng zh-CN!',
      study_cards: [
        {
          id: 'bubble_tea',
          zh: '珍珠奶茶',
          taiwan_note: 'Giá ¥45, luyện thi HSK với 招財貓.',
        },
      ],
      tool_proposal: {
        type: 'propose_restock_cart',
        items: [
          { id: 'does_not_exist_xyz', qty: 5 },
          { id: 'luroufan', qty: 2 }, // locked category (taiwan_cuisine)
          { id: 'banana', qty: 1 },
          { id: 'orange', qty: 1 },
          { id: 'watermelon', qty: 1 },
          { id: 'mango', qty: 1 },
          { id: 'pineapple', qty: 1 },
          { id: 'guava', qty: 1 }, // 6th new item -> must be clamped to max 5 new items/day
          { id: 'coffee', qty: 1 }, // 7th new item -> must be clamped
          { id: 'apple', qty: 15 }, // -30% clearance leftover -> must be prioritized FIRST & clamped to budget!
        ],
      },
      quick_replies: ['Hỏi thêm HSK ¥100'],
    };

    const validated = validateFutuResponse(hostilePayload, state);

    // Mood sanitized to safe default
    expect(validated.mood).toBe('happy');

    // Forbidden tokens sanitized everywhere
    expect(validated.reply_vi).not.toMatch(/¥|\bHSK\b|招財貓|Mèo Thần Tài|zh-CN/i);
    expect(validated.reply_vi).toContain('NT$');
    expect(validated.reply_vi).toContain('TOCFL');
    expect(validated.reply_vi).toContain('福兔');
    expect(validated.reply_vi).toContain('Phúc Thỏ');
    expect(validated.reply_vi).toContain('zh-TW');
    expect(validated.study_cards[0].taiwan_note).not.toMatch(/¥|\bHSK\b|招財貓/i);
    expect(validated.quick_replies[0]).not.toMatch(/¥|\bHSK\b/i);

    // Restock proposal validation
    const prop = validated.tool_proposal;
    expect(prop.type).toBe('propose_restock_cart');
    expect(prop.blocked).toBe(false);
    expect(prop.totalCost).toBeLessThanOrEqual(state.money);
    expect(prop.items.some((i) => i.id === 'does_not_exist_xyz')).toBe(false);
    expect(prop.items.some((i) => i.id === 'luroufan')).toBe(false);
    // Clearance leftover apple MUST be prioritized first
    expect(prop.items[0].id).toBe('apple');
    expect(prop.items[0].isClearance).toBe(true);
    expect(prop.items[0].unitCost).toBeLessThan(VOCAB_MAP.apple.buy_price);
    // Max 5 new items/day strictly enforced even with high budget
    const bigBudgetValidated = validateFutuResponse(hostilePayload, { ...state, money: 50000 });
    expect(bigBudgetValidated.tool_proposal.newItemIds.length).toBeLessThanOrEqual(5);

    // Already restocked today -> blocked
    const alreadyRestocked = validateFutuResponse(hostilePayload, { ...state, hasRestockedToday: true });
    expect(alreadyRestocked.tool_proposal.blocked).toBe(true);
    expect(alreadyRestocked.tool_proposal.items).toEqual([]);
    expect(alreadyRestocked.tool_proposal.totalCost).toBe(0);

    // Standalone sanitize helper check
    expect(sanitizeFutuText('¥25 HSK 招財貓')).toBe('NT$25 TOCFL 福兔');
  });

  it('TC-64: offline fallback cleanly fulfills all 4 intents without any network or API key', async () => {
    const sampleState = {
      day: 2,
      money: 1500,
      reputation: 240,
      storeTier: 1,
      hasRestockedToday: false,
      unlockedCategories: ['fruits', 'drinks'],
      yesterdayLeftoverIds: ['apple'],
      learnedWords: {
        apple: { itemId: 'apple', encounters: 4, correctCount: 1, tier: 'seen' },
        bubble_tea: { itemId: 'bubble_tea', encounters: 3, correctCount: 1, tier: 'seen' },
        coffee: { itemId: 'coffee', encounters: 3, correctCount: 2, tier: 'recognized' },
      },
      inventory: { apple: 2, bubble_tea: 0, coffee: 1 },
      todayReport: {
        day: 2,
        revenue: 420,
        tips: 45,
        loyalBonus: 0,
        cogs: 240,
        walkaways: 1,
        leftoverItemIds: ['apple', 'coffee'],
      },
    };

    const intents = [
      'propose_restock_cart',
      'explain_word_taiwan',
      'generate_weak_word_drill',
      'analyze_daily_ledger',
    ];

    for (const intent of intents) {
      const raw = buildFutuOfflineResponse({ intent, state: sampleState });
      const res = validateFutuResponse(raw, sampleState);
      expect(res.reply_vi.length).toBeGreaterThan(10);
      expect(res.tool_proposal?.type).toBe(intent);
      expect(res.reply_vi).not.toMatch(/¥|\bHSK\b|招財貓/i);
    }

    // Detailed assertions per intent
    const restock = validateFutuResponse(
      buildFutuOfflineResponse({ intent: 'propose_restock_cart', state: sampleState }),
      sampleState
    );
    expect(restock.tool_proposal.items.length).toBeGreaterThan(0);
    expect(restock.tool_proposal.items[0].isClearance).toBe(true);
    expect(restock.tool_proposal.totalCost).toBeLessThanOrEqual(sampleState.money);

    const explain = validateFutuResponse(
      buildFutuOfflineResponse({ prompt: 'Giải thích từ 珍珠奶茶', intent: 'explain_word_taiwan', state: sampleState }),
      sampleState
    );
    expect(explain.tool_proposal.zh).toBe('珍珠奶茶');
    expect(explain.tool_proposal.radicals.length).toBeGreaterThan(0);
    expect(explain.tool_proposal.ttsText.length).toBeGreaterThan(0);

    const drill = validateFutuResponse(
      buildFutuOfflineResponse({ intent: 'generate_weak_word_drill', state: sampleState }),
      sampleState
    );
    expect(drill.tool_proposal.questions.length).toBe(3);
    for (const q of drill.tool_proposal.questions) {
      expect(q.options.length).toBe(4);
      expect(q.options.some((o) => o.id === q.correctOptionId)).toBe(true);
    }

    const ledger = validateFutuResponse(
      buildFutuOfflineResponse({ intent: 'analyze_daily_ledger', state: sampleState }),
      sampleState
    );
    expect(ledger.tool_proposal.points.length).toBe(3);

    // Full askFutuAgent failover when /api/futu-agent is offline (network throws)
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error('Offline network simulation');
    };
    try {
      const offlineRes = await askFutuAgent({
        prompt: 'Gợi ý giỏ hàng tối ưu lãi',
        intent: 'propose_restock_cart',
        state: sampleState,
      });
      expect(offlineRes.mode).toBe('offline_fallback');
      expect(offlineRes.tool_proposal?.type).toBe('propose_restock_cart');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('TC-65: BYOK Gemini API key is isolated from exportSaveDatabase() JSON & cleared on Hard Reset', async () => {
    const secretKey = 'AIzaSyTEST_SECRET_BYOK_KEY_DO_NOT_EXPORT_12345';
    setUserGeminiKey(secretKey);
    expect(getUserGeminiKey()).toBe(secretKey);
    expect(window.localStorage.getItem(FUTU_BYOK_STORAGE_KEY)).toBe(secretKey);

    setState(
      {
        day: 2,
        money: 1500,
        reputation: 50,
        hasCreatedCharacter: true,
        hasReceivedStartupGrant: true,
      },
      { skipAutoSave: true, skipStageAutoCheck: true }
    );

    const exportedDbStr = exportSaveDatabase(getState());
    const exportedJsonStr = exportSaveJson(getState());
    expect(exportedDbStr).not.toContain(secretKey);
    expect(exportedDbStr).not.toContain(FUTU_BYOK_STORAGE_KEY);
    expect(exportedJsonStr).not.toContain(secretKey);

    await hardResetGame();
    expect(getUserGeminiKey()).toBe('');
    expect(window.localStorage.getItem(FUTU_BYOK_STORAGE_KEY)).toBeNull();
  });

  it('TC-66: Cloudflare Pages Function functions/api/futu-agent.js enforces 16 KB limit & 3-tier failover (Workers AI -> offline_fallback)', async () => {
    // 1. Oversized payload > 16 KB -> HTTP 413
    const hugeBody = JSON.stringify({ prompt: 'a'.repeat(18 * 1024), intent: 'explain_word_taiwan' });
    const reqHuge = new Request('https://example.pages.dev/api/futu-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: hugeBody,
    });
    const resHuge = await futuFunctionPost({ request: reqHuge, env: {} });
    expect(resHuge.status).toBe(413);

    // 2. Tier 2 Cloudflare Workers AI binding when Gemini key is absent
    const reqTier2 = new Request('https://example.pages.dev/api/futu-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Giải thích 珍珠奶茶', intent: 'explain_word_taiwan', contextSnapshot: {} }),
    });
    const resTier2 = await futuFunctionPost({
      request: reqTier2,
      env: {
        AI: {
          run: async () => ({
            response: JSON.stringify({
              mood: 'reading',
              reply_vi: '珍珠奶茶 là trà sữa trân châu nổi tiếng ở Đài Loan!',
              study_cards: [],
              tool_proposal: null,
              quick_replies: [],
            }),
          }),
        },
      },
    });
    expect(resTier2.status).toBe(200);
    const jsonTier2 = await resTier2.json();
    expect(jsonTier2.mode).toBe('workers_ai');
    expect(jsonTier2.data.reply_vi).toContain('珍珠奶茶');

    // 3. Tier 3 Offline Fallback when neither Gemini key nor env.AI is available (HTTP 200, never 500)
    const reqTier3 = new Request('https://example.pages.dev/api/futu-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Chấm điểm sổ', intent: 'analyze_daily_ledger', contextSnapshot: {} }),
    });
    const resTier3 = await futuFunctionPost({ request: reqTier3, env: {} });
    expect(resTier3.status).toBe(200);
    const jsonTier3 = await resTier3.json();
    expect(jsonTier3.mode).toBe('offline_fallback');
  });
});
