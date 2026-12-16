// functions/api/futu-agent.js — Cloudflare Pages Function for 福兔 AI Agent
// 3-Tier Zero-Cost Failover: Tier 1 Gemini Free API -> Tier 2 Cloudflare Workers AI (env.AI) -> Tier 3 Offline Fallback

const MAX_PAYLOAD_BYTES = 16 * 1024;
const TIER1_TIMEOUT_MS = 15000;
const TIER2_TIMEOUT_MS = 15000;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_CF_AI_MODEL = '@cf/qwen/qwen3.8-27b';
const SECONDARY_CF_AI_MODEL = '@cf/zai-org/glm-4.7-flash';

const FUTU_SYSTEM_INSTRUCTION = `You are 福兔 (Phúc Thỏ), a warm, accurate Taiwanese Mandarin (TOCFL) tutor and Taiwanese grocery shop (台灣雜貨店) business advisor for Vietnamese learners.

STRICT TAIWAN MANDARIN ACCURACY & LOCALIZATION RULES:
1. Always use 100% Traditional Chinese (繁體中文) and authentic Taiwan vocabulary (e.g., 鳳梨 = dứa/thơm, 芭樂 = ổi, 木瓜 = đu đủ, 便當 = cơm hộp, 滷肉飯 = cơm thịt kho, 珍珠奶茶 = trà sữa trân châu, 塊 for NT$). NEVER use Simplified Chinese.
2. NEVER fabricate radicals or definitions: e.g., 鳳梨 and 菠蘿 both mean pineapple (dứa/thơm; in Taiwan 菠蘿 mainly appears in 菠蘿麵包 = bánh mì dứa/bánh mì bơ giòn — NEVER call 菠蘿 papaya, canned pineapple, or cooked pineapple). If unsure of a character's radical or meaning, omit it instead of guessing.
3. On casual greetings or short chatter (e.g., "福兔", "你好", "hi", "chào bạn"), reply warmly in Vietnamese and ALWAYS return "study_cards": [] — NEVER attach random unrelated fruits or vocabulary cards.
4. Always use NT$ currency and TOCFL levels (Pre-A1 to C2).
5. Explain clearly in friendly Vietnamese (reply_vi), concise (2-4 short sentences).
6. Every item in study_cards (when teaching a specifically requested or relevant word) MUST include accurate zh (繁體中文), pinyin (with tone marks), AND Taiwanese Bopomofo zhuyin (注音符號, e.g. ㄓㄣ ㄓㄨ ㄋㄞˇ ㄔㄚˊ).
7. Only reference item IDs that exist in contextSnapshot.marketBrief or contextSnapshot.weakWords.
8. Never exceed player money or 5 new items/day in propose_restock_cart; prioritize isClearance (-30% 清倉) items first.
9. Return ONLY a single valid JSON object matching this exact schema (no markdown fences, no commentary):
{
  "mood": "happy" | "cheering" | "reading" | "idle",
  "reply_vi": "string",
  "study_cards": [
    {
      "id": "optional itemId",
      "zh": "繁體中文",
      "pinyin": "pinyin with tone marks",
      "zhuyin": "accurate 注音符號",
      "meaning_vi": "Accurate Vietnamese meaning",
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

/**
 * Robustly strips <think>...</think> blocks, Markdown fences (```json ... ```),
 * and surrounding prose before extracting & parsing the JSON object.
 */
export function extractJsonFromText(rawText) {
  if (rawText && typeof rawText === 'object' && !Array.isArray(rawText)) return rawText;
  let text = String(rawText || '').trim();
  if (!text) return null;

  // Strip reasoning tags (e.g. Qwen3 / DeepSeek <think>...</think>)
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  // Prefer fenced ```json ... ``` or ``` ... ``` block if present
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : text;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // Fall through to balanced-brace extraction
  }

  // Extract first balanced top-level JSON object { ... }
  const start = candidate.indexOf('{');
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const slice = candidate.slice(start, i + 1);
        try {
          const parsed = JSON.parse(slice);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * Produces a concise, strictly key-free diagnostic string for Tier-1 fallback reporting.
 */
export function sanitizeTier1Error(err, secretKey = '') {
  let msg = String(err?.message || err || 'Unknown Tier 1 error');
  const cleanSecret = String(secretKey || '').trim();
  if (cleanSecret) {
    msg = msg.split(cleanSecret).join('[REDACTED]');
  }
  msg = msg
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key|x-user-gemini-key|authorization)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim();
  return msg.slice(0, 220) || 'Tier 1 unavailable';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = TIER1_TIMEOUT_MS) {
  const controller = new AbortController();
  const startedAt = Date.now();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    if (err?.name === 'AbortError' || /aborted/i.test(String(err?.message || ''))) {
      const timeoutErr = new Error(`Timeout after ${elapsedMs}ms (limit ${timeoutMs}ms)`);
      timeoutErr.name = 'AbortError';
      timeoutErr.elapsedMs = elapsedMs;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function withTimeout(promise, timeoutMs, label = 'Operation') {
  const startedAt = Date.now();
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const elapsedMs = Date.now() - startedAt;
      const err = new Error(`${label} timeout after ${elapsedMs}ms (limit ${timeoutMs}ms)`);
      err.name = 'AbortError';
      err.elapsedMs = elapsedMs;
      reject(err);
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer !== null) clearTimeout(timer);
  });
}

async function callTier1Gemini({ apiKey, model, userPayload }) {
  const startedAt = Date.now();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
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
          maxOutputTokens: 1024,
        },
      }),
    },
    TIER1_TIMEOUT_MS
  );

  if (!resp.ok) {
    const elapsedMs = Date.now() - startedAt;
    let reason = resp.statusText || 'Request failed';
    try {
      const errBody = await resp.text();
      const parsedErr = extractJsonFromText(errBody);
      if (parsedErr?.error?.message) {
        const codePart = parsedErr.error.status ? `${parsedErr.error.status}: ` : '';
        reason = `${codePart}${parsedErr.error.message}`;
      } else if (errBody) {
        reason = errBody.slice(0, 160);
      }
    } catch {
      // ignore body read error
    }
    const err = new Error(`HTTP ${resp.status} (${model}, ${elapsedMs}ms): ${reason}`);
    err.status = resp.status;
    err.elapsedMs = elapsedMs;
    throw err;
  }

  const json = await resp.json();
  const candidate = json?.candidates?.[0];
  const finishReason = candidate?.finishReason || '';
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  // Exclude Gemini 2.5/3.x thinking parts (thought: true) so JSON output is never polluted
  const textParts = parts.filter((p) => !p?.thought && typeof p?.text === 'string').map((p) => p.text);
  const rawText = (textParts.length > 0 ? textParts : parts.map((p) => p?.text || '')).join('').trim();

  const parsed = extractJsonFromText(rawText);
  if (!parsed || typeof parsed !== 'object') {
    const elapsedMs = Date.now() - startedAt;
    const err = new Error(
      `Invalid JSON from Gemini (${model}, ${elapsedMs}ms, finishReason=${finishReason || 'unknown'})`
    );
    err.elapsedMs = elapsedMs;
    throw err;
  }
  return parsed;
}

async function callTier2WorkersAi({ aiBinding, model, userPayload }) {
  const result = await withTimeout(
    aiBinding.run(model, {
      messages: [
        { role: 'system', content: FUTU_SYSTEM_INSTRUCTION },
        { role: 'user', content: JSON.stringify(userPayload) },
      ],
      max_tokens: 1536,
      temperature: 0.35,
    }),
    TIER2_TIMEOUT_MS,
    `Workers AI (${model})`
  );

  const raw =
    result?.response ??
    result?.result?.response ??
    result?.choices?.[0]?.message?.content ??
    result;

  const parsed = extractJsonFromText(raw);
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

    let tier1Error = '';
    let tier1Ms = null;
    if (geminiKey) {
      const t1Start = Date.now();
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
      } catch (err) {
        tier1Ms = Number.isFinite(err?.elapsedMs) ? err.elapsedMs : Date.now() - t1Start;
        const isAbort = err?.name === 'AbortError' || /aborted|timeout/i.test(String(err?.message || ''));
        const enrichedErr = isAbort
          ? `Timeout after ${tier1Ms}ms (limit ${TIER1_TIMEOUT_MS}ms, ${geminiModel})`
          : err;
        tier1Error = sanitizeTier1Error(enrichedErr, geminiKey);
      }
    }

    // Tier 2: Cloudflare Workers AI binding (env.AI) — default Qwen 3.8 27B with GLM-4.7-Flash fallback
    if (env?.AI && typeof env.AI.run === 'function') {
      const overrideModel = String(env?.CF_AI_MODEL || '').trim();
      const cfModels = overrideModel ? [overrideModel] : [DEFAULT_CF_AI_MODEL, SECONDARY_CF_AI_MODEL];
      for (const cfModel of cfModels) {
        try {
          const data = await callTier2WorkersAi({
            aiBinding: env.AI,
            model: cfModel,
            userPayload,
          });
          const respPayload = {
            ok: true,
            mode: 'workers_ai',
            model: cfModel,
            data,
          };
          if (tier1Error) respPayload.tier1Error = tier1Error;
          if (tier1Ms !== null) respPayload.tier1Ms = tier1Ms;
          return jsonResp(respPayload);
        } catch {
          // Try secondary Workers AI model or fall through cleanly to Tier 3 (Offline Fallback)
        }
      }
    }

    // Tier 3: Deterministic Offline Fallback signal (never unhandled 500)
    const fallbackPayload = {
      ok: true,
      mode: 'offline_fallback',
    };
    if (tier1Error) fallbackPayload.tier1Error = tier1Error;
    if (tier1Ms !== null) fallbackPayload.tier1Ms = tier1Ms;
    return jsonResp(fallbackPayload);
  } catch {
    return jsonResp({
      ok: true,
      mode: 'offline_fallback',
    });
  }
}
