// js/core/timeSync.js — Real-time Internet clock sync with fast non-blocking fallback

let serverTimeOffsetMs = 0;
let lastSyncSource = 'local';
let hasSyncedOnce = false;

export function computeServerTimeOffsetMs(networkEpochMs, localNowMs = Date.now()) {
  const net = Number(networkEpochMs);
  const loc = Number(localNowMs);
  if (!Number.isFinite(net) || !Number.isFinite(loc)) return 0;
  return Math.round(net - loc);
}

export function getServerTimeOffsetMs() {
  return serverTimeOffsetMs;
}

export function setServerTimeOffsetMs(offsetMs, source = 'manual') {
  serverTimeOffsetMs = Number.isFinite(Number(offsetMs)) ? Math.round(Number(offsetMs)) : 0;
  lastSyncSource = source;
}

export function getTimeSyncSource() {
  return lastSyncSource;
}

export function getRealNow() {
  return new Date(Date.now() + serverTimeOffsetMs);
}

export function formatRealClockHHMM(date = getRealNow()) {
  const d = date instanceof Date ? date : new Date(date);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Maps local real-world time to the 4 lighting phases:
 *  - 05:00 – 10:59 -> 'morning' (🌅 Sáng)
 *  - 11:00 – 14:59 -> 'noon'    (☀️ Trưa)
 *  - 15:00 – 18:29 -> 'evening' (🌆 Chiều)
 *  - 18:30 – 04:59 -> 'night'   (🌙 Tối)
 */
export function getTimePhaseFromDate(date = getRealNow()) {
  const d = date instanceof Date ? date : new Date(date);
  const mins = d.getHours() * 60 + d.getMinutes();
  if (mins >= 5 * 60 && mins < 11 * 60) return 'morning';
  if (mins >= 11 * 60 && mins < 15 * 60) return 'noon';
  if (mins >= 15 * 60 && mins < 18 * 60 + 30) return 'evening';
  return 'night';
}

export function toLightingDayPhase(timePhase) {
  if (timePhase === 'evening') return 'sunset';
  if (timePhase === 'morning' || timePhase === 'noon' || timePhase === 'sunset' || timePhase === 'night') {
    return timePhase;
  }
  return 'morning';
}

export function toSemanticTimePhase(dayPhase) {
  if (dayPhase === 'sunset') return 'evening';
  if (dayPhase === 'morning' || dayPhase === 'noon' || dayPhase === 'evening' || dayPhase === 'night') {
    return dayPhase;
  }
  return 'morning';
}

export function applyTimePhaseToDocument(phase) {
  if (typeof document === 'undefined') return;
  const lightingPhase = toLightingDayPhase(phase);
  const semanticPhase = toSemanticTimePhase(lightingPhase);
  const root = document.documentElement;
  if (root.dataset.dayPhase !== lightingPhase) {
    root.dataset.dayPhase = lightingPhase;
  }
  if (root.dataset.timePhase !== semanticPhase) {
    root.dataset.timePhase = semanticPhase;
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 2500) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      cache: 'no-store',
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timerId);
  }
}

/**
 * Syncs Internet time with a strict 2500ms timeout and silent local-clock fallback
 * (zero console errors when offline, timed out, or CORS-restricted).
 */
export async function syncInternetTime({ timeoutMs = 2500 } = {}) {
  if (typeof fetch !== 'function') {
    serverTimeOffsetMs = 0;
    lastSyncSource = 'local';
    hasSyncedOnce = true;
    return { ok: false, offsetMs: 0, source: 'local' };
  }

  // 1. Same-origin /api/time proxy (fetches Internet time server-side, zero browser CORS errors)
  try {
    const t0 = Date.now();
    const resp = await fetchWithTimeout('/api/time', { method: 'GET' }, timeoutMs);
    if (resp.ok) {
      const t1 = Date.now();
      const ct = resp.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await resp.json();
        if (Number.isFinite(Number(data?.epochMs))) {
          const rttHalf = Math.round((t1 - t0) / 2);
          serverTimeOffsetMs = computeServerTimeOffsetMs(Number(data.epochMs) + rttHalf, t1);
          lastSyncSource = data.source || 'network';
          hasSyncedOnce = true;
          return { ok: true, offsetMs: serverTimeOffsetMs, source: lastSyncSource };
        }
      }
      const dateHeader = resp.headers.get('date');
      if (dateHeader) {
        const parsed = Date.parse(dateHeader);
        if (Number.isFinite(parsed)) {
          serverTimeOffsetMs = computeServerTimeOffsetMs(parsed, t1);
          lastSyncSource = 'http-date';
          hasSyncedOnce = true;
          return { ok: true, offsetMs: serverTimeOffsetMs, source: lastSyncSource };
        }
      }
    }
  } catch {
    // Silent fallback below
  }

  // 2. Fallback: Same-origin HEAD request reading HTTP Date header (zero CORS risk)
  try {
    const resp = await fetchWithTimeout('/', { method: 'HEAD' }, Math.min(1500, timeoutMs));
    const dateHeader = resp.headers.get('date');
    if (dateHeader) {
      const parsed = Date.parse(dateHeader);
      if (Number.isFinite(parsed)) {
        serverTimeOffsetMs = computeServerTimeOffsetMs(parsed, Date.now());
        lastSyncSource = 'http-date';
        hasSyncedOnce = true;
        return { ok: true, offsetMs: serverTimeOffsetMs, source: lastSyncSource };
      }
    }
  } catch {
    // Silent fallback to local device clock
  }

  serverTimeOffsetMs = 0;
  lastSyncSource = 'local';
  hasSyncedOnce = true;
  return { ok: false, offsetMs: 0, source: 'local' };
}

export function hasCompletedTimeSync() {
  return hasSyncedOnce;
}
