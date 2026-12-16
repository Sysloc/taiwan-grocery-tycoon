// functions/api/cloud-sync.js — Cloudflare Pages Function for Zero-Login Cloud Save Sync (Cloudflare KV)

export const SYNC_CODE_RE = /^FT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
export const MAX_CLOUD_SAVE_BYTES = 64 * 1024;
export const KV_TTL_SECONDS = 15552000; // 180 days rolling refresh

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FORBIDDEN_SECRET_KEY_RE =
  /byok|gemini[_-]?api[_-]?key|futu_user_gemini|api[_-]?key|x-user-gemini-key|sync[_-]?code/i;

function jsonResp(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function normalizeAndValidateSyncCode(rawCode) {
  const normalized = String(rawCode || '').trim().toUpperCase();
  if (!SYNC_CODE_RE.test(normalized)) return null;
  return normalized;
}

export async function hashSyncCodeToKvKey(normalizedCode) {
  const data = new TextEncoder().encode(String(normalizedCode));
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `save:${hex}`;
}

export function stripForbiddenSecretFields(value, depth = 0) {
  if (depth > 12 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripForbiddenSecretFields(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) {
      if (DANGEROUS_KEYS.has(key) || FORBIDDEN_SECRET_KEY_RE.test(key)) continue;
      out[key] = stripForbiddenSecretFields(value[key], depth + 1);
    }
    return out;
  }
  return value;
}

function validateSavePayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Invalid save object' };
  }
  if (!parsed.meta || parsed.meta.version !== 2) {
    return { ok: false, error: 'Unsupported save version (requires meta.version = 2)' };
  }
  if (!parsed.player || typeof parsed.player !== 'object' || Array.isArray(parsed.player)) {
    return { ok: false, error: 'Missing player section in save' };
  }
  const day = Number(parsed.player.day);
  const money = Number(parsed.player.money);
  const storeTier = Number(parsed.player.storeStage ?? 1);
  if (!Number.isFinite(day) || day < 1 || !Number.isFinite(money) || money < 0 || !Number.isFinite(storeTier) || storeTier < 1) {
    return { ok: false, error: 'Invalid player stats in save' };
  }
  const learnedCount =
    parsed.vocabulary_mastery && typeof parsed.vocabulary_mastery === 'object' && !Array.isArray(parsed.vocabulary_mastery)
      ? Object.keys(parsed.vocabulary_mastery).length
      : 0;
  return {
    ok: true,
    summary: {
      day: Math.floor(day),
      money: Math.round(money),
      learnedCount,
      storeTier: Math.max(1, Math.min(9, Math.floor(storeTier))),
    },
  };
}

export async function onRequestGet({ request, env }) {
  try {
    const code = normalizeAndValidateSyncCode(request.headers.get('x-sync-code'));
    if (!code) {
      return jsonResp({ ok: false, error: 'Invalid sync code format (expected FT-XXXX-XXXX-XXXX)' }, 400);
    }

    if (!env?.SAVE_SYNC_KV || typeof env.SAVE_SYNC_KV.get !== 'function') {
      return jsonResp({ ok: false, mode: 'kv_not_configured' }, 200);
    }

    const kvKey = await hashSyncCodeToKvKey(code);
    const rawRecord = await env.SAVE_SYNC_KV.get(kvKey, 'json');
    if (!rawRecord || typeof rawRecord !== 'object') {
      return jsonResp({ ok: true, exists: false }, 200);
    }

    return jsonResp(
      {
        ok: true,
        exists: true,
        updatedAt: rawRecord.updatedAt || null,
        summary: rawRecord.summary || null,
        payload: rawRecord.payload || null,
      },
      200
    );
  } catch {
    return jsonResp({ ok: false, error: 'Failed to read cloud save' }, 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    const code = normalizeAndValidateSyncCode(request.headers.get('x-sync-code'));
    if (!code) {
      return jsonResp({ ok: false, error: 'Invalid sync code format (expected FT-XXXX-XXXX-XXXX)' }, 400);
    }

    const contentLengthHeader = Number(request.headers.get('content-length') || 0);
    if (Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_CLOUD_SAVE_BYTES) {
      return jsonResp({ ok: false, error: 'Payload exceeds 64 KB limit' }, 413);
    }

    const rawBody = await request.text();
    const byteLen = new TextEncoder().encode(rawBody).length;
    if (byteLen > MAX_CLOUD_SAVE_BYTES) {
      return jsonResp({ ok: false, error: 'Payload exceeds 64 KB limit' }, 413);
    }

    let parsed;
    try {
      parsed = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      return jsonResp({ ok: false, error: 'Invalid JSON body' }, 400);
    }

    const validation = validateSavePayload(parsed);
    if (!validation.ok) {
      return jsonResp({ ok: false, error: validation.error }, 400);
    }

    if (!env?.SAVE_SYNC_KV || typeof env.SAVE_SYNC_KV.put !== 'function') {
      return jsonResp({ ok: false, mode: 'kv_not_configured' }, 200);
    }

    const cleanPayload = stripForbiddenSecretFields(parsed);
    const updatedAt = new Date().toISOString();
    const record = {
      updatedAt,
      summary: validation.summary,
      payload: cleanPayload,
    };

    const kvKey = await hashSyncCodeToKvKey(code);
    await env.SAVE_SYNC_KV.put(kvKey, JSON.stringify(record), {
      expirationTtl: KV_TTL_SECONDS,
    });

    return jsonResp(
      {
        ok: true,
        updatedAt,
        summary: validation.summary,
      },
      200
    );
  } catch {
    return jsonResp({ ok: false, error: 'Failed to store cloud save' }, 500);
  }
}
