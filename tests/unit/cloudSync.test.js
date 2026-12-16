import { beforeEach, describe, expect, it } from 'vitest';
import {
  hashSyncCodeToKvKey,
  KV_TTL_SECONDS,
  MAX_CLOUD_SAVE_BYTES,
  normalizeAndValidateSyncCode,
  onRequestGet as cloudSyncGet,
  onRequestPut as cloudSyncPut,
  stripForbiddenSecretFields,
} from '../../functions/api/cloud-sync.js';
import {
  clearLinkedSyncCode,
  CLOUD_SYNC_AUTO_KEY,
  CLOUD_SYNC_CODE_KEY,
  CLOUD_SYNC_LAST_AT_KEY,
  generateSyncCode,
  getAutoSyncOnDayEnd,
  getLinkedSyncCode,
  isValidSyncCode,
  normalizeSyncCode,
  pullCloudSave,
  pushCloudSave,
  setAutoSyncOnDayEnd,
  setLinkedSyncCode,
  SYNC_CODE_ALPHABET,
  SYNC_CODE_RE,
} from '../../js/core/cloudSync.js';
import { clearUserGeminiKey, FUTU_BYOK_STORAGE_KEY, setUserGeminiKey } from '../../js/core/futuAgent.js';
import { exportSaveDatabase, setIsCloudStaticMode } from '../../js/core/localDb.js';
import { getState, hardResetGame, setState } from '../../js/core/state.js';

function createMockKv() {
  const store = new Map();
  const putCalls = [];
  return {
    store,
    putCalls,
    async get(key, type) {
      const val = store.get(key);
      if (val === undefined) return null;
      return type === 'json' ? JSON.parse(val) : val;
    },
    async put(key, value, opts) {
      store.set(key, value);
      putCalls.push({ key, opts });
    },
  };
}

describe('Zero-Login Cloud Save Sync (v1.2.0) — Cloudflare KV + Sync Code', () => {
  beforeEach(() => {
    clearLinkedSyncCode();
    clearUserGeminiKey();
    setIsCloudStaticMode(true);
  });

  it('TC-73: generates unambiguous FT-XXXX-XXXX-XXXX Sync Codes & validates format case-insensitively', () => {
    const generated = new Set();
    for (let i = 0; i < 40; i++) {
      const code = generateSyncCode();
      expect(code).toMatch(SYNC_CODE_RE);
      // Verify every random character comes from unambiguous alphabet (no 0, O, 1, I, L)
      const bodyChars = code.slice(3).replace(/-/g, '');
      expect(bodyChars).toHaveLength(12);
      for (const ch of bodyChars) {
        expect(SYNC_CODE_ALPHABET).toContain(ch);
      }
      generated.add(code);
    }
    expect(generated.size).toBe(40);

    // Case-insensitive normalization & invalid rejection
    expect(normalizeSyncCode('  ft-ab23-cd45-ef67  ')).toBe('FT-AB23-CD45-EF67');
    expect(isValidSyncCode('ft-ab23-cd45-ef67')).toBe(true);
    expect(normalizeAndValidateSyncCode('ft-ab23-cd45-ef67')).toBe('FT-AB23-CD45-EF67');
    expect(isValidSyncCode('')).toBe(false);
    expect(isValidSyncCode('FT-0000-1111-2222')).toBe(false); // 0 and 1 excluded from [A-Z2-9]
    expect(isValidSyncCode('XX-AB23-CD45-EF67')).toBe(false);
    expect(normalizeAndValidateSyncCode('invalid-code')).toBeNull();
  });

  it('TC-74: derives SHA-256 KV key (save:<hex>) so raw sync codes are never stored as plaintext keys', async () => {
    const code = 'FT-AB23-CD45-EF67';
    const key1 = await hashSyncCodeToKvKey(code);
    const key2 = await hashSyncCodeToKvKey(code);
    const keyOther = await hashSyncCodeToKvKey('FT-AB23-CD45-EF68');

    expect(key1).toMatch(/^save:[a-f0-9]{64}$/);
    expect(key1).toBe(key2);
    expect(key1).not.toBe(keyOther);
    expect(key1).not.toContain('FT-AB23');
    expect(key1).not.toContain('EF67');
  });

  it('TC-75: enforces <= 64 KB cap (413), validates save payload (400), strips BYOK secrets & sets 180-day KV TTL', async () => {
    const kv = createMockKv();
    const validCode = generateSyncCode();

    // 1. Invalid sync code -> 400
    const badCodeResp = await cloudSyncGet({
      request: new Request('https://example.pages.dev/api/cloud-sync', {
        method: 'GET',
        headers: { 'x-sync-code': 'BAD-CODE' },
      }),
      env: { SAVE_SYNC_KV: kv },
    });
    expect(badCodeResp.status).toBe(400);

    // 2. Oversized > 64 KB payload -> 413
    const hugeSave = JSON.stringify({
      meta: { version: 2 },
      player: { day: 1, money: 100, storeStage: 1 },
      padding: 'x'.repeat(MAX_CLOUD_SAVE_BYTES + 1024),
    });
    const hugeResp = await cloudSyncPut({
      request: new Request('https://example.pages.dev/api/cloud-sync', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-sync-code': validCode },
        body: hugeSave,
      }),
      env: { SAVE_SYNC_KV: kv },
    });
    expect(hugeResp.status).toBe(413);

    // 3. Valid PUT with injected BYOK secret -> strips forbidden fields & stores under SHA-256 key with 180-day TTL
    const secret = 'AIzaSyNEVER_UPLOAD_TO_CLOUD_KV_999';
    setUserGeminiKey(secret);
    setState(
      {
        day: 4,
        money: 2650,
        reputation: 380,
        storeTier: 1,
        learnedWords: { apple: { itemId: 'apple', encounters: 3, correctCount: 3, tier: 'recognized' } },
      },
      { skipAutoSave: true, skipStageAutoCheck: true }
    );

    const exportedClientJson = exportSaveDatabase(getState());
    expect(exportedClientJson).not.toContain(secret);
    expect(exportedClientJson).not.toContain(FUTU_BYOK_STORAGE_KEY);

    // Even if a hostile client injects BYOK fields directly into PUT body, server strips them
    const poisonedBody = JSON.parse(exportedClientJson);
    poisonedBody.futu_user_gemini_api_key_v1 = secret;
    poisonedBody.nested = { geminiApiKey: secret, byokKey: secret };
    expect(stripForbiddenSecretFields(poisonedBody).futu_user_gemini_api_key_v1).toBeUndefined();

    const putResp = await cloudSyncPut({
      request: new Request('https://example.pages.dev/api/cloud-sync', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-sync-code': validCode.toLowerCase() },
        body: JSON.stringify(poisonedBody),
      }),
      env: { SAVE_SYNC_KV: kv },
    });
    expect(putResp.status).toBe(200);
    const putJson = await putResp.json();
    expect(putJson.ok).toBe(true);
    expect(putJson.summary.day).toBe(4);
    expect(putJson.summary.money).toBe(2650);
    expect(putJson.summary.learnedCount).toBe(1);

    // Verify hashed key & 180-day expirationTtl & zero secret stored in KV
    expect(kv.putCalls).toHaveLength(1);
    expect(kv.putCalls[0].key).toMatch(/^save:[a-f0-9]{64}$/);
    expect(kv.putCalls[0].key).not.toContain(validCode);
    expect(kv.putCalls[0].opts).toEqual({ expirationTtl: KV_TTL_SECONDS });
    const rawStored = kv.store.get(kv.putCalls[0].key);
    expect(rawStored).not.toContain(secret);
    expect(rawStored).not.toContain('geminiApiKey');
  });

  it('TC-76: handles unbound env.SAVE_SYNC_KV gracefully (HTTP 200 kv_not_configured) & full client push/pull + Hard Reset cleanup', async () => {
    const code = generateSyncCode();

    // 1. Server returns HTTP 200 { ok: false, mode: 'kv_not_configured' } on GET & PUT without crashing
    const getUnbound = await cloudSyncGet({
      request: new Request('https://example.pages.dev/api/cloud-sync', {
        method: 'GET',
        headers: { 'x-sync-code': code },
      }),
      env: {},
    });
    expect(getUnbound.status).toBe(200);
    expect(await getUnbound.json()).toEqual({ ok: false, mode: 'kv_not_configured' });

    const validSave = exportSaveDatabase(getState());
    const putUnbound = await cloudSyncPut({
      request: new Request('https://example.pages.dev/api/cloud-sync', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-sync-code': code },
        body: validSave,
      }),
      env: {},
    });
    expect(putUnbound.status).toBe(200);
    expect(await putUnbound.json()).toEqual({ ok: false, mode: 'kv_not_configured' });

    // 2. Full client pushCloudSave -> pullCloudSave round-trip via mocked fetch bridged to Functions + mock KV
    const kv = createMockKv();
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => {
      const req = new Request(`https://example.pages.dev${String(url)}`, init);
      if (String(init.method || 'GET').toUpperCase() === 'PUT') {
        return cloudSyncPut({ request: req, env: { SAVE_SYNC_KV: kv } });
      }
      return cloudSyncGet({ request: req, env: { SAVE_SYNC_KV: kv } });
    };

    try {
      setLinkedSyncCode(code);
      setAutoSyncOnDayEnd(true);
      expect(getLinkedSyncCode()).toBe(code);
      expect(getAutoSyncOnDayEnd()).toBe(true);

      setState(
        {
          day: 6,
          money: 3400,
          reputation: 520,
          storeTier: 1,
          hasCreatedCharacter: true,
          hasReceivedStartupGrant: true,
          learnedWords: {
            bubble_tea: { itemId: 'bubble_tea', learnedOnDay: 1, encounters: 5, correctCount: 5, tier: 'mastered' },
          },
        },
        { skipAutoSave: true, skipStageAutoCheck: true }
      );

      const pushed = await pushCloudSave(getState());
      expect(pushed.ok).toBe(true);
      expect(pushed.summary.day).toBe(6);
      expect(pushed.summary.money).toBe(3400);

      // Wipe in-memory progress & pull from cloud
      setState(
        { day: 1, money: 0, reputation: 0, learnedWords: {} },
        { skipAutoSave: true, skipStageAutoCheck: true }
      );
      const pulled = await pullCloudSave(code);
      expect(pulled.ok).toBe(true);
      expect(pulled.exists).toBe(true);
      expect(getState().day).toBe(6);
      expect(getState().money).toBe(3400);
      expect(getState().reputation).toBe(520);
      expect(Object.keys(getState().learnedWords)).toEqual(['bubble_tea']);
    } finally {
      globalThis.fetch = origFetch;
    }

    // 3. Hard Reset clears all dedicated cloudSync localStorage keys
    await hardResetGame();
    expect(window.localStorage.getItem(CLOUD_SYNC_CODE_KEY)).toBeNull();
    expect(window.localStorage.getItem(CLOUD_SYNC_AUTO_KEY)).toBeNull();
    expect(window.localStorage.getItem(CLOUD_SYNC_LAST_AT_KEY)).toBeNull();
    expect(getLinkedSyncCode()).toBe('');
  });
});
