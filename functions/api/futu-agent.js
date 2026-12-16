// functions/api/futu-agent.js — Cloudflare Pages Function for 福兔 AI Agent
// 3-Tier Zero-Cost Failover: Tier 1 Gemini Free API -> Tier 2 Cloudflare Workers AI (env.AI) -> Tier 3 Offline Fallback

const MAX_PAYLOAD_BYTES = 16 * 1024;
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_CF_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const FUTU_SYSTEM_INSTRUCTION = `You are 福兔 (Phúc Thỏ), a warm, concise Taiwanese Mandarin (TOCFL) tutor and Taiwanese grocery shop (台灣雜貨店) business advisor for Vietnamese learners.

STRICT LOCALIZATION & SAFETY RULES:
1. Always use 100% Traditional Chinese (繁體中文) and Taiwan vocabulary (e.g., 鳳梨, 芭樂, 便當, 滷肉飯, 珍珠奶茶, 塊 for NT$). NEVER use Simplified Chinese.
2. Always use NT$ currency and TOCFL levels (Pre-A1 to C2).
3. Explain clearly in friendly Vietnamese (reply_vi), concise (2-4 short sentences).
4. Only reference item IDs that exist in contextSnapshot.marketBrief or contextSnapshot.weakWords.
5. Never exceed player money or 5 new items/day in propose_restock_cart; prioritize isClearance (-30% 清倉) items first.
6. Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):
{
  "mood": "happy" | "cheering" | "reading" | "idle",
  "reply_vi": "string",
  "study_cards": [
    {
      "id": "optional itemId",
      "zh": "繁體中文",
      "pinyin": "pinyin",
      "zhuyin": "注音符號",
      "meaning_vi": "Vietnamese meaning",
      "taiwan_note": "Short Taiwan usage tip in Vietnamese"
    }
  ],
  "tool_proposal": null | {
    "type": "propose_restock_cart" | "explain_word_taiwan" | "generate_weak_word_drill" | "analyze_daily_ledger",
    "items": [{ "id": "itemId", "qty": 2 }],
    "itemId": "optional itemId",
    "zh": "optional 繁體中文",
    "taiwan_note_vi": "optional note",
    "questions": [
      {
        "itemId": "itemId",
        "zh": "繁體中文",
        "prompt_vi": "Question in Vietnamese",
        "options": [{ "id": "a", "label": "Option" }],
        "correctOptionId": "a",
        "explanation_vi": "Short explanation"
      }
    ],
    "points": [
      { "title": "Title", "badge": "Badge", "detail_vi": "Concise insight" }
    ]
  },
  "quick_replies": ["string", "string"]
}`;

function jsonResp(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function tryExtractJson(rawText) {
  if (rawText && typeof rawText === 'object') return rawText;
  const text = String(rawText || '').trim();
  if (!text) return null;
  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    const first = unfenced.indexOf('{');
    const last = unfenced.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        return JSON.parse(unfenced.slice(first, last + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 9500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callTier1Gemini({ apiKey, model, userPayload }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: FUTU_SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: JSON.stringify(userPayload) }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.35,
          maxOutputTokens: 1024,
        },
      }),
    },
    9500
  );

  if (!resp.ok) {
    const err = new Error(`Gemini HTTP ${resp.status}`);
    err.status = resp.status;
    throw err;
  }

  const json = await resp.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  const parsed = tryExtractJson(text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Gemini returned non-JSON payload');
  }
  return parsed;
}

async function callTier2WorkersAi({ aiBinding, model, userPayload }) {
  const result = await aiBinding.run(model, {
    messages: [
      { role: 'system', content: FUTU_SYSTEM_INSTRUCTION },
      { role: 'user', content: JSON.stringify(userPayload) },
    ],
    max_tokens: 1024,
    temperature: 0.35,
  });

  const raw =
    result?.response ??
    result?.result?.response ??
    result?.choices?.[0]?.message?.content ??
    result;

  const parsed = tryExtractJson(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Workers AI returned non-JSON payload');
  }
  return parsed;
}

export async function onRequestPost({ request, env }) {
  try {
    const contentLengthHeader = Number(request.headers.get('content-length') || 0);
    if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_PAYLOAD_BYTES) {
      return jsonResp({ ok: false, error: 'Payload exceeds 16 KB limit' }, 413);
    }

    const rawBody = await request.text();
    const byteLen = new TextEncoder().encode(rawBody).length;
    if (byteLen > MAX_PAYLOAD_BYTES) {
      return jsonResp({ ok: false, error: 'Payload exceeds 16 KB limit' }, 413);
    }

    let body;
    try {
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return jsonResp({ ok: false, error: 'Invalid JSON body' }, 400);
    }

    const prompt = String(body?.prompt || '').trim().slice(0, 600);
    const intent = String(body?.intent || 'general').trim().slice(0, 64);
    const contextSnapshot =
      body?.contextSnapshot && typeof body.contextSnapshot === 'object' ? body.contextSnapshot : {};

    const userPayload = { prompt, intent, contextSnapshot };

    // Tier 1: Gemini Free API (header BYOK overrides server secret)
    const userGeminiKey = String(request.headers.get('x-user-gemini-key') || '').trim();
    const serverGeminiKey = String(env?.GEMINI_API_KEY || '').trim();
    const geminiKey = userGeminiKey || serverGeminiKey;
    const geminiModel = String(env?.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;

    if (geminiKey) {
      try {
        const data = await callTier1Gemini({
          apiKey: geminiKey,
          model: geminiModel,
          userPayload,
        });
        return jsonResp({
          ok: true,
          mode: 'gemini',
          model: geminiModel,
          byok: Boolean(userGeminiKey),
          data,
        });
      } catch {
        // Fall through cleanly to Tier 2 (Workers AI) or Tier 3 (Offline Fallback)
      }
    }

    // Tier 2: Cloudflare Workers AI binding (env.AI)
    if (env?.AI && typeof env.AI.run === 'function') {
      const cfModel = String(env?.CF_AI_MODEL || DEFAULT_CF_AI_MODEL).trim() || DEFAULT_CF_AI_MODEL;
      try {
        const data = await callTier2WorkersAi({
          aiBinding: env.AI,
          model: cfModel,
          userPayload,
        });
        return jsonResp({
          ok: true,
          mode: 'workers_ai',
          model: cfModel,
          data,
        });
      } catch {
        // Fall through cleanly to Tier 3 (Offline Fallback)
      }
    }

    // Tier 3: Deterministic Offline Fallback signal (never unhandled 500)
    return jsonResp({
      ok: true,
      mode: 'offline_fallback',
    });
  } catch {
    return jsonResp({
      ok: true,
      mode: 'offline_fallback',
    });
  }
}
