import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  extractJsonFromText,
  onRequestPost as futuFunctionPost,
  sanitizeTier1Error,
} from '../../functions/api/futu-agent.js';
import {
  askFutuAgent,
  buildFutuContextSnapshot,
  clearUserGeminiKey,
  enrichZhuyin,
  FUTU_BYOK_STORAGE_KEY,
  getUserGeminiKey,
  sanitizeFutuText,
  setUserGeminiKey,
  validateFutuResponse,
} from '../../js/core/futuAgent.js';
import { convertPinyinToZhuyin } from '../../js/core/liveNews.js';
import { buildFutuOfflineResponse } from '../../js/core/futuOfflineFallback.js';
import {
  exportSaveDatabase,
  exportSaveJson,
  setIsCloudStaticMode,
} from '../../js/core/localDb.js';
import { soundEngine } from '../../js/core/soundEngine.js';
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

    // 2. Tier 2 Cloudflare Workers AI binding defaults to @cf/qwen/qwen3.8-27b & falls back to @cf/zai-org/glm-4.7-flash
    const triedModels = [];
    const reqTier2 = new Request('https://example.pages.dev/api/futu-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Giải thích 珍珠奶茶', intent: 'explain_word_taiwan', contextSnapshot: {} }),
    });
    const resTier2 = await futuFunctionPost({
      request: reqTier2,
      env: {
        AI: {
          run: async (model) => {
            triedModels.push(model);
            if (model === '@cf/qwen/qwen3.8-27b') {
              throw new Error('Primary Workers AI busy');
            }
            return {
              response: JSON.stringify({
                mood: 'reading',
                reply_vi: '珍珠奶茶 là trà sữa trân châu nổi tiếng ở Đài Loan!',
                study_cards: [],
                tool_proposal: null,
                quick_replies: [],
              }),
            };
          },
        },
      },
    });
    expect(resTier2.status).toBe(200);
    const jsonTier2 = await resTier2.json();
    expect(jsonTier2.mode).toBe('workers_ai');
    expect(triedModels).toEqual(['@cf/qwen/qwen3.8-27b', '@cf/zai-org/glm-4.7-flash']);
    expect(jsonTier2.model).toBe('@cf/zai-org/glm-4.7-flash');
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

  it('TC-68: extracts JSON robustly from Markdown fences, <think> blocks & Gemini thought parts', async () => {
    const fenced = 'Here is the answer:\n```json\n{"mood":"reading","reply_vi":"鳳梨 là quả dứa!"}\n```\nHope this helps!';
    expect(extractJsonFromText(fenced)).toEqual({
      mood: 'reading',
      reply_vi: '鳳梨 là quả dứa!',
    });

    const withThink = '<think>Let me verify 菠蘿 vs 鳳梨 in Taiwan.</think>\n```json\n{"mood":"happy","reply_vi":"OK","study_cards":[]}\n```';
    expect(extractJsonFromText(withThink)).toEqual({
      mood: 'happy',
      reply_vi: 'OK',
      study_cards: [],
    });

    // Simulate Gemini 2.5 Flash returning a thought part + fenced JSON part
    const origFetch = globalThis.fetch;
    let capturedUrl = '';
    let capturedHeaders = null;
    let capturedBody = null;
    globalThis.fetch = async (url, init = {}) => {
      capturedUrl = String(url);
      capturedHeaders = init.headers;
      capturedBody = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  { thought: true, text: 'Internal chain of thought...' },
                  {
                    text: '```json\n{"mood":"reading","reply_vi":"Ở Đài Loan gọi dứa là 鳳梨!","study_cards":[{"zh":"鳳梨","pinyin":"fènglí","meaning_vi":"Quả dứa"}]}\n```',
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      const req = new Request('https://example.pages.dev/api/futu-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Giải thích 鳳梨', intent: 'explain_word_taiwan', contextSnapshot: {} }),
      });
      const resp = await futuFunctionPost({
        request: req,
        env: { GEMINI_API_KEY: 'AIzaSyFakeKeyForUnitTest999999' },
      });
      expect(resp.status).toBe(200);
      const json = await resp.json();
      expect(json.mode).toBe('gemini');
      expect(json.model).toBe('gemini-3.5-flash-lite');
      expect(json.data.reply_vi).toContain('鳳梨');
      // Verify default gemini-3.5-flash-lite endpoint, header auth, and Gemini 3.x-safe generationConfig (no temperature/topP/topK/candidateCount)
      expect(capturedUrl).toContain('/models/gemini-3.5-flash-lite:generateContent');
      expect(capturedUrl).not.toContain('AIzaSyFakeKeyForUnitTest999999');
      expect(capturedHeaders['x-goog-api-key']).toBe('AIzaSyFakeKeyForUnitTest999999');
      expect(capturedBody.systemInstruction?.parts?.[0]?.text).toContain('菠蘿');
      expect(capturedBody.systemInstruction?.parts?.[0]?.text).toContain('"study_cards": []');
      expect(capturedBody.generationConfig).toEqual({
        responseMimeType: 'application/json',
        maxOutputTokens: 1024,
      });
      expect(capturedBody.generationConfig.temperature).toBeUndefined();
      expect(capturedBody.generationConfig.topP).toBeUndefined();
      expect(capturedBody.generationConfig.topK).toBeUndefined();
      expect(capturedBody.generationConfig.candidateCount).toBeUndefined();
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('TC-69: propagates sanitized key-free tier1Error on Tier-1 failure & logs console.warn on client', async () => {
    const secret = 'AIzaSySUPER_SECRET_LIVE_KEY_987654321';
    expect(sanitizeTier1Error(`Failed with ?key=${secret} and ${secret}`, secret)).not.toContain(secret);
    expect(sanitizeTier1Error(`Failed with ?key=${secret} and ${secret}`, secret)).toContain('[REDACTED]');

    // 1. Server Tier-1 429 error -> falls back to Tier-2 Workers AI with sanitized tier1Error
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: `Quota exceeded for key ${secret}`,
          },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      );

    try {
      const req = new Request('https://example.pages.dev/api/futu-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-gemini-key': secret,
        },
        body: JSON.stringify({ prompt: 'Giải thích 鳳梨', intent: 'explain_word_taiwan', contextSnapshot: {} }),
      });
      const resp = await futuFunctionPost({
        request: req,
        env: {
          AI: {
            run: async () => ({
              response: '```json\n{"mood":"happy","reply_vi":"Fallback Workers AI OK","study_cards":[]}\n```',
            }),
          },
        },
      });
      expect(resp.status).toBe(200);
      const json = await resp.json();
      expect(json.mode).toBe('workers_ai');
      expect(json.tier1Error).toContain('429');
      expect(json.tier1Error).toContain('RESOURCE_EXHAUSTED');
      expect(json.tier1Error).not.toContain(secret);
    } finally {
      globalThis.fetch = origFetch;
    }

    // 2. Client askFutuAgent logs console.warn when tier1Error is returned
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          ok: true,
          mode: 'offline_fallback',
          tier1Error: 'HTTP 403 PERMISSION_DENIED (gemini-3.5-flash-lite): API key invalid',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    try {
      const res = await askFutuAgent({
        prompt: 'Chấm điểm sổ',
        intent: 'analyze_daily_ledger',
        state: { day: 1, money: 500 },
      });
      expect(res.mode).toBe('offline_fallback');
      expect(res.tier1Error).toContain('403');
      expect(warnSpy).toHaveBeenCalledWith(
        '[FutuAgent] Tier 1 fallback:',
        'HTTP 403 PERMISSION_DENIED (gemini-3.5-flash-lite): API key invalid'
      );
    } finally {
      warnSpy.mockRestore();
      globalThis.fetch = origFetch;
    }
  });

  it('TC-70: auto-enriches missing zhuyin on study_cards via vocabulary lookup and Pinyin-to-Zhuyin conversion', () => {
    // 1. Direct Pinyin-to-Zhuyin conversion for joined, spaced & numbered Pinyin
    expect(convertPinyinToZhuyin('bōluó')).toBe('ㄅㄛ ㄌㄨㄛˊ');
    expect(convertPinyinToZhuyin('fènglí')).toBe('ㄈㄥˋ ㄌㄧˊ');
    expect(convertPinyinToZhuyin('zhēnzhū nǎichá')).toBe('ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ');
    expect(convertPinyinToZhuyin('bo1 luo2')).toBe('ㄅㄛ ㄌㄨㄛˊ');
    expect(convertPinyinToZhuyin('rénqíngwèi')).toBe('ㄖㄣˊ ㄑㄧㄥˊ ㄨㄟˋ');

    // 2. enrichZhuyin looks up vocabulary.js when zhuyin is omitted
    expect(enrichZhuyin({ id: 'bubble_tea', zh: '珍珠奶茶', pinyin: '', zhuyin: '' })).toBe('ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ');
    expect(enrichZhuyin({ zh: '鳳梨', pinyin: '', zhuyin: '' })).toMatch(/[\u3105-\u3129]/);

    // 3. validateFutuResponse overrides WRONG AI pinyin/zhuyin on known words (e.g., 鳳梨 hallucinated as fēng líng / ㄈㄥ ㄌㄧㄥˊ)
    //    using verified local vocabulary.js & radicals.js, and converts non-catalog Pinyin -> Zhuyin
    const validated = validateFutuResponse(
      {
        mood: 'reading',
        reply_vi: 'So sánh 鳳梨 và 菠蘿 nhé!',
        study_cards: [
          {
            zh: '鳳梨',
            pinyin: 'fēng líng',
            zhuyin: 'ㄈㄥ ㄌㄧㄥˊ',
            meaning_vi: 'Chuông gió (hallucinated)',
            radicals: [{ char: '偽', name_vi: 'Fake AI Radical' }],
          },
          { zh: '菠蘿', pinyin: 'bōluó', meaning_vi: 'Quả dứa (thường gặp trong 菠蘿麵包)' },
        ],
      },
      { day: 1, money: 1500 }
    );

    expect(validated.study_cards).toHaveLength(2);
    expect(validated.study_cards[0].pinyin).toBe('fènglí');
    expect(validated.study_cards[0].zhuyin).toBe('ㄈㄥˋ ㄌㄧˊ');
    expect(validated.study_cards[0].meaning_vi).toBe(VOCAB_MAP.pineapple.meaning_vi);
    expect(validated.study_cards[0].radicals.some((r) => r.char === '偽')).toBe(false);
    expect(validated.study_cards[0].radicals.some((r) => r.char === '木')).toBe(true);
    expect(validated.study_cards[1].zhuyin).toBe('ㄅㄛ ㄌㄨㄛˊ');
  });

  it('TC-71: reports clear timeout ms on Tier-1 abort handoff & blocks pre-gesture AudioContext construction', async () => {
    // 1. Server Tier-1 AbortError -> exposes clear "Timeout after ...ms" + tier1Ms on handoff to Tier 2
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    };
    try {
      const req = new Request('https://example.pages.dev/api/futu-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Giải thích 鳳梨', intent: 'explain_word_taiwan', contextSnapshot: {} }),
      });
      const resp = await futuFunctionPost({
        request: req,
        env: {
          GEMINI_API_KEY: 'AIzaSyTimeoutTestKey123456',
          AI: {
            run: async () => ({
              response: JSON.stringify({ mood: 'reading', reply_vi: 'Tier 2 ok', study_cards: [] }),
            }),
          },
        },
      });
      expect(resp.status).toBe(200);
      const json = await resp.json();
      expect(json.mode).toBe('workers_ai');
      expect(json.tier1Error).toMatch(/Timeout after \d+ms \(limit 15000ms/);
      expect(typeof json.tier1Ms).toBe('number');
    } finally {
      globalThis.fetch = origFetch;
    }

    // 2. Pre-gesture AudioContext guard: BGM/ensureContext never construct AudioContext before user gesture
    let ctorCalls = 0;
    const origAudioCtx = window.AudioContext;
    window.AudioContext = function MockAudioContext() {
      ctorCalls += 1;
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = {};
      this.createGain = () => ({ gain: { value: 1 }, connect: () => {} });
      this.resume = async () => {};
    };
    try {
      soundEngine.stopBGM();
      soundEngine.ctx = null;
      soundEngine.userGestureUnlocked = false;
      expect(soundEngine.ensureContext(false)).toBeNull();
      soundEngine.startBGM();
      soundEngine.playWarmPad(440, 1, 0.05);
      soundEngine.playRhodesNote(440, 1, 0.05);
      expect(ctorCalls).toBe(0);
    } finally {
      window.AudioContext = origAudioCtx;
    }
  });

  it('TC-78: retries once after 600ms on Gemini HTTP 503, strips Qwen <think> tags, and reports sanitized tier2Error', async () => {
    // 1. Single automatic retry on HTTP 503 UNAVAILABLE -> succeeds on 2nd attempt
    const origFetch = globalThis.fetch;
    let t1Calls = 0;
    const calledUrls = [];
    globalThis.fetch = async (url) => {
      t1Calls += 1;
      calledUrls.push(String(url));
      if (t1Calls === 1) {
        return new Response(
          JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE', message: 'Model overloaded' } }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [{ text: '{"mood":"happy","reply_vi":"Retry 503 thành công!","study_cards":[]}' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    try {
      const req503 = new Request('https://example.pages.dev/api/futu-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Chào 福兔', intent: 'explain_word_taiwan', contextSnapshot: {} }),
      });
      const resp503 = await futuFunctionPost({
        request: req503,
        env: { GEMINI_API_KEY: 'AIzaSyRetry503Key123456' },
      });
      expect(resp503.status).toBe(200);
      const json503 = await resp503.json();
      expect(t1Calls).toBe(2);
      expect(json503.mode).toBe('gemini');
      expect(json503.retried).toBe(true);
      expect(json503.data.reply_vi).toContain('Retry 503');
    } finally {
      globalThis.fetch = origFetch;
    }

    // 2. Qwen 3.x <think>...</think> + Markdown fence stripped cleanly in Tier-2 Workers AI
    const qwenReq = new Request('https://example.pages.dev/api/futu-agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Giải thích 鳳梨', intent: 'explain_word_taiwan', contextSnapshot: {} }),
    });
    const qwenResp = await futuFunctionPost({
      request: qwenReq,
      env: {
        AI: {
          run: async () => ({
            response:
              '<think>\nAnalyzing Taiwan Mandarin for 鳳梨...\nNeed valid JSON.\n</think>\n```json\n{"mood":"reading","reply_vi":"鳳梨 là quả dứa Đài Loan!","study_cards":[]}\n```',
          }),
        },
      },
    });
    expect(qwenResp.status).toBe(200);
    const qwenJson = await qwenResp.json();
    expect(qwenJson.mode).toBe('workers_ai');
    expect(qwenJson.data.reply_vi).toContain('鳳梨');

    // 3. When both Tier 1 (503 x2) and Tier 2 (primary + secondary) fail -> offline_fallback with sanitized tier1Error & tier2Error
    const secret = 'AIzaSyTier2DiagKey_SECRET_777';
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE', message: `Busy for ${secret}` } }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    try {
      const bothFailReq = new Request('https://example.pages.dev/api/futu-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-gemini-key': secret },
        body: JSON.stringify({ prompt: 'Test', intent: 'explain_word_taiwan', contextSnapshot: {} }),
      });
      const bothFailResp = await futuFunctionPost({
        request: bothFailReq,
        env: {
          AI: {
            run: async (model) => {
              if (model === '@cf/qwen/qwen3.8-27b') {
                return { response: '<think>unfinished reasoning without json' };
              }
              throw new Error(`Secondary failed ${secret}`);
            },
          },
        },
      });
      expect(bothFailResp.status).toBe(200);
      const failJson = await bothFailResp.json();
      expect(failJson.mode).toBe('offline_fallback');
      expect(failJson.tier1Error).toContain('503');
      expect(failJson.tier1Error).not.toContain(secret);
      expect(failJson.tier2Error).toContain('@cf/qwen/qwen3.8-27b');
      expect(failJson.tier2Error).toContain('@cf/zai-org/glm-4.7-flash');
      expect(failJson.tier2Error).toContain('Invalid JSON');
      expect(failJson.tier2Error).not.toContain(secret);
      expect(typeof failJson.tier2Ms).toBe('number');
    } finally {
      globalThis.fetch = origFetch;
    }

    // 4. Client askFutuAgent logs BOTH Tier 1 and Tier 2 fallback warnings
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          ok: true,
          mode: 'offline_fallback',
          tier1Error: 'HTTP 503 UNAVAILABLE',
          tier2Error: '@cf/qwen/qwen3.8-27b (512ms): Invalid JSON',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    try {
      const clientRes = await askFutuAgent({
        prompt: 'Chấm điểm sổ',
        intent: 'analyze_daily_ledger',
        state: { day: 1, money: 500 },
      });
      expect(clientRes.mode).toBe('offline_fallback');
      expect(clientRes.tier2Error).toContain('Invalid JSON');
      expect(warnSpy).toHaveBeenCalledWith('[FutuAgent] Tier 1 fallback:', 'HTTP 503 UNAVAILABLE');
      expect(warnSpy).toHaveBeenCalledWith(
        '[FutuAgent] Tier 2 fallback:',
        '@cf/qwen/qwen3.8-27b (512ms): Invalid JSON'
      );
    } finally {
      warnSpy.mockRestore();
      globalThis.fetch = origFetch;
    }
  });

  it('TC-79: unlocks iOS AudioContext with 1-sample silent buffer + compressor, prefers zh-TW/Meijia/Ting-Ting & ducks BGM to 0.08 during TTS', () => {
    const origAudioCtx = window.AudioContext;
    const origSpeechSynth = window.speechSynthesis;
    const origUtterance = window.SpeechSynthesisUtterance;

    let silentBufferPlayed = false;
    let compressorCreated = false;
    let bgmDuckGainNode = null;
    const spokenUtterances = [];

    class MockGainNode {
      constructor() {
        this.gain = {
          value: 1,
          setTargetAtTime: (v) => {
            this.gain.value = v;
          },
        };
      }
      connect() {}
    }

    let gainCount = 0;
    window.AudioContext = function MockIOSAudioContext() {
      this.state = 'running';
      this.currentTime = 0;
      this.destination = {};
      this.resume = () => Promise.resolve();
      this.createGain = () => {
        gainCount += 1;
        const g = new MockGainNode();
        if (gainCount === 2) bgmDuckGainNode = g; // 1=masterGain, 2=bgmDuckGain
        return g;
      };
      this.createDynamicsCompressor = () => {
        compressorCreated = true;
        return {
          threshold: { value: 0 },
          knee: { value: 0 },
          ratio: { value: 0 },
          attack: { value: 0 },
          release: { value: 0 },
          connect() {},
        };
      };
      this.createBuffer = (ch, len, sr) => ({ ch, len, sr });
      this.createBufferSource = () => ({
        buffer: null,
        connect() {},
        start() {
          silentBufferPlayed = true;
        },
      });
    };

    window.SpeechSynthesisUtterance = function MockUtterance(text) {
      this.text = text;
      this.lang = '';
      this.volume = 0;
      this.rate = 1;
      this.pitch = 1;
      this.voice = null;
      this.onstart = null;
      this.onend = null;
      this.onerror = null;
    };

    window.speechSynthesis = {
      getVoices: () => [
        { name: 'Ting-Ting', lang: 'zh-Hans' },
        { name: 'Meijia', lang: 'zh-TW' },
      ],
      resume: () => {},
      cancel: () => {},
      speak: (u) => {
        spokenUtterances.push(u);
      },
    };

    try {
      soundEngine.stopBGM();
      soundEngine.ctx = null;
      soundEngine.bgmDuckGain = null;
      soundEngine.iosSilentBufferPlayed = false;
      soundEngine.mobileAudioUnlocked = false;
      soundEngine.userGestureUnlocked = false;
      soundEngine.muted = false;
      soundEngine.voiceVolume = 1.0;

      // 1. First trusted user gesture triggers synchronous 1-sample silent buffer & compressor chain
      soundEngine.unlockMobileAudio({ isTrusted: true });
      expect(silentBufferPlayed).toBe(true);
      expect(compressorCreated).toBe(true);
      expect(bgmDuckGainNode).not.toBeNull();
      expect(bgmDuckGainNode.gain.value).toBe(1.0);

      // 2. Taiwan Mandarin Meijia voice prioritized over Ting-Ting fallback
      soundEngine.loadVoices();
      expect(soundEngine.pickTaiwaneseVoice()?.name).toBe('Meijia');
      soundEngine.cachedVoices = [{ name: 'Ting-Ting', lang: 'zh-Hans' }];
      expect(soundEngine.pickTaiwaneseVoice()?.name).toBe('Ting-Ting');

      // 3. TTS sets volume = 1.0, ducks BGM gain to 0.08 on start, and restores to 1.0 on end
      soundEngine.speakChinese('菠蘿麵包');
      expect(spokenUtterances.length).toBe(1);
      const utt = spokenUtterances[0];
      expect(utt.volume).toBe(1.0);
      expect(utt.lang).toBe('zh-TW');
      utt.onstart?.();
      expect(bgmDuckGainNode.gain.value).toBe(0.08);
      utt.onend?.();
      expect(bgmDuckGainNode.gain.value).toBe(1.0);
    } finally {
      soundEngine.stopBGM();
      soundEngine.ctx = null;
      soundEngine.bgmDuckGain = null;
      soundEngine.userGestureUnlocked = false;
      window.AudioContext = origAudioCtx;
      window.speechSynthesis = origSpeechSynth;
      window.SpeechSynthesisUtterance = origUtterance;
    }
  });
});
