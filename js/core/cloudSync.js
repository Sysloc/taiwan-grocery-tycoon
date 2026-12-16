// js/core/cloudSync.js — Zero-Login Cross-Device Cloud Save Sync Client Engine (Cloudflare KV + Sync Code)
import {
  CLOUD_SYNC_AUTO_KEY,
  CLOUD_SYNC_CODE_KEY,
  CLOUD_SYNC_LAST_AT_KEY,
  exportSaveDatabase,
  sanitizeSaveSchema,
  validateSaveJson,
} from './localDb.js';
import { getState, importSaveDatabase, subscribeDayEnd } from './state.js';

export { CLOUD_SYNC_AUTO_KEY, CLOUD_SYNC_CODE_KEY, CLOUD_SYNC_LAST_AT_KEY };

export const SYNC_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SYNC_CODE_RE = /^FT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
export const MAX_CLOUD_SAVE_BYTES = 64 * 1024;

export function normalizeSyncCode(rawCode) {
  return String(rawCode || '').trim().toUpperCase();
}

export function isValidSyncCode(rawCode) {
  return SYNC_CODE_RE.test(normalizeSyncCode(rawCode));
}

/**
 * Cryptographically random human-readable Sync Code: FT-XXXX-XXXX-XXXX
 * Uses 32-character unambiguous alphabet (omits 0, O, 1, I, L); 256 % 32 === 0 (zero modulo bias).
 */
export function generateSyncCode() {
  const bytes = new Uint8Array(12);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 12; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => SYNC_CODE_ALPHABET[b % SYNC_CODE_ALPHABET.length]);
  return `FT-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

export function getLinkedSyncCode() {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    const raw = normalizeSyncCode(window.localStorage.getItem(CLOUD_SYNC_CODE_KEY) || '');
    return isValidSyncCode(raw) ? raw : '';
  } catch {
    return '';
  }
}

export function setLinkedSyncCode(rawCode) {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  const normalized = normalizeSyncCode(rawCode);
  if (!isValidSyncCode(normalized)) return false;
  try {
    window.localStorage.setItem(CLOUD_SYNC_CODE_KEY, normalized);
    return true;
  } catch {
    return false;
  }
}

export function clearLinkedSyncCode() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(CLOUD_SYNC_CODE_KEY);
    window.localStorage.removeItem(CLOUD_SYNC_LAST_AT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getAutoSyncOnDayEnd() {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    const val = window.localStorage.getItem(CLOUD_SYNC_AUTO_KEY);
    if (val === null) return true;
    return val === '1' || val === 'true';
  } catch {
    return true;
  }
}

export function setAutoSyncOnDayEnd(enabled) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CLOUD_SYNC_AUTO_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function getLastCloudSyncAt() {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    return String(window.localStorage.getItem(CLOUD_SYNC_LAST_AT_KEY) || '');
  } catch {
    return '';
  }
}

export function setLastCloudSyncAt(isoStr) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!isoStr) window.localStorage.removeItem(CLOUD_SYNC_LAST_AT_KEY);
    else window.localStorage.setItem(CLOUD_SYNC_LAST_AT_KEY, String(isoStr));
  } catch {
    // Ignore storage errors
  }
}

async function fetchCloudWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, { ...options, signal: controller?.signal });
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * Serializes game state via exportSaveDatabase (strictly excluding FUTU_BYOK_STORAGE_KEY)
 * and uploads it to PUT /api/cloud-sync under the linked Sync Code.
 */
export async function pushCloudSave(state = getState(), { code } = {}) {
  const normalized = normalizeSyncCode(code || getLinkedSyncCode());
  if (!isValidSyncCode(normalized)) {
    return { ok: false, error: 'Mã đồng bộ không hợp lệ (cần dạng FT-XXXX-XXXX-XXXX).' };
  }

  let bodyStr = '';
  try {
    bodyStr = exportSaveDatabase(state);
  } catch {
    return { ok: false, error: 'Không thể đóng gói dữ liệu lưu.' };
  }

  const byteLen = new TextEncoder().encode(bodyStr).length;
  if (byteLen > MAX_CLOUD_SAVE_BYTES) {
    return { ok: false, error: 'Dữ liệu lưu vượt quá giới hạn 64 KB.' };
  }

  try {
    const resp = await fetchCloudWithTimeout('/api/cloud-sync', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-sync-code': normalized,
      },
      body: bodyStr,
    });

    const ct = resp.headers?.get?.('content-type') || '';
    if (!ct.includes('application/json')) {
      return { ok: false, mode: 'kv_not_configured', error: 'Máy chủ chưa bật tính năng đồng bộ đám mây.' };
    }

    const json = await resp.json();
    if (json?.mode === 'kv_not_configured') {
      return {
        ok: false,
        mode: 'kv_not_configured',
        error: 'Cloudflare KV (SAVE_SYNC_KV) chưa được gắn — đang dùng lưu cục bộ trên máy.',
      };
    }

    if (!resp.ok || !json?.ok) {
      return { ok: false, error: json?.error || `Lỗi đồng bộ (HTTP ${resp.status}).` };
    }

    if (json.updatedAt) {
      setLastCloudSyncAt(json.updatedAt);
    }
    return {
      ok: true,
      updatedAt: json.updatedAt || new Date().toISOString(),
      summary: json.summary || null,
    };
  } catch {
    return { ok: false, offline: true, error: 'Không thể kết nối đám mây (đang ngoại tuyến).' };
  }
}

/**
 * Fetches & validates the cloud save metadata + payload WITHOUT mutating local state
 * (used for confirmation UI comparing Cloud vs Local before overwriting).
 */
export async function peekCloudSave(rawCode) {
  const normalized = normalizeSyncCode(rawCode || getLinkedSyncCode());
  if (!isValidSyncCode(normalized)) {
    return { ok: false, exists: false, error: 'Mã đồng bộ không hợp lệ (cần dạng FT-XXXX-XXXX-XXXX).' };
  }

  try {
    const resp = await fetchCloudWithTimeout('/api/cloud-sync', {
      method: 'GET',
      headers: {
        'x-sync-code': normalized,
      },
    });

    const ct = resp.headers?.get?.('content-type') || '';
    if (!ct.includes('application/json')) {
      return { ok: false, exists: false, mode: 'kv_not_configured', error: 'Máy chủ chưa bật đồng bộ đám mây.' };
    }

    const json = await resp.json();
    if (json?.mode === 'kv_not_configured') {
      return {
        ok: false,
        exists: false,
        mode: 'kv_not_configured',
        error: 'Cloudflare KV (SAVE_SYNC_KV) chưa được gắn — chỉ dùng lưu cục bộ.',
      };
    }

    if (!resp.ok || !json?.ok) {
      return { ok: false, exists: false, error: json?.error || `Lỗi tải dữ liệu (HTTP ${resp.status}).` };
    }

    if (!json.exists || !json.payload) {
      return { ok: true, exists: false, error: 'Chưa có bản lưu nào trên đám mây với mã này.' };
    }

    const checked = validateSaveJson(json.payload);
    if (!checked.ok) {
      return { ok: false, exists: false, error: `Dữ liệu trên mây không hợp lệ: ${checked.error}` };
    }

    const sanitized = sanitizeSaveSchema(checked.database);
    const summary = json.summary || {
      day: sanitized.player.day,
      money: sanitized.player.money,
      learnedCount: Object.keys(sanitized.vocabulary_mastery || {}).length,
      storeTier: sanitized.player.storeStage,
    };

    return {
      ok: true,
      exists: true,
      code: normalized,
      updatedAt: json.updatedAt || sanitized.meta?.lastSavedAt || null,
      summary,
      database: sanitized,
    };
  } catch {
    return { ok: false, exists: false, offline: true, error: 'Không thể kết nối đám mây (đang ngoại tuyến).' };
  }
}

/**
 * Pulls save from GET /api/cloud-sync, validates & sanitizes via sanitizeSaveSchema,
 * and applies it to state + localDb.
 */
export async function pullCloudSave(rawCode, { apply = true } = {}) {
  const res = await peekCloudSave(rawCode);
  if (!res.ok || !res.exists || !res.database) {
    return res;
  }

  if (apply) {
    setLinkedSyncCode(res.code);
    importSaveDatabase(res.database);
    if (res.updatedAt) {
      setLastCloudSyncAt(res.updatedAt);
    }
  }
  return res;
}

/**
 * Silent, non-blocking auto-push at the end of a shop day when linked & enabled.
 */
export function maybeAutoPushCloudSave(state = getState()) {
  try {
    const code = getLinkedSyncCode();
    if (!code || !getAutoSyncOnDayEnd()) return;
    void pushCloudSave(state, { code }).catch(() => {});
  } catch {
    // Never interrupt gameplay on background cloud sync error
  }
}

// Register non-blocking end-of-day cloud sync hook (acyclic module graph)
subscribeDayEnd((latestState) => {
  maybeAutoPushCloudSave(latestState);
});
