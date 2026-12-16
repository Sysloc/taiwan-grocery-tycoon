import { clear, del, get, set } from 'idb-keyval';
import { DEFAULT_PLAYER_AVATAR } from '../data/avatarOptions.js';
import { generateDailyQuests, normalizeDailyQuest } from '../data/quests.js';

const IDB_KEY = 'jinlu_local_db_v2';
const LS_BACKUP_KEY = 'jinlu_local_db_v2_backup';
const LEGACY_LS_KEY = 'taiwan-zahuodian-save-v1';
export const FUTU_BYOK_STORAGE_KEY = 'futu_user_gemini_api_key_v1';
export const CLOUD_SYNC_CODE_KEY = 'futu_cloud_sync_code_v1';
export const CLOUD_SYNC_AUTO_KEY = 'futu_cloud_sync_auto_v1';
export const CLOUD_SYNC_LAST_AT_KEY = 'futu_cloud_sync_last_at_v1';

let isCloudStaticMode = false;

export function getIsCloudStaticMode() {
  return isCloudStaticMode;
}

export function setIsCloudStaticMode(val) {
  isCloudStaticMode = Boolean(val);
}

function writeLocalStorageBackup(db) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function readLocalStorageBackup() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LS_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.meta?.version === 2) return parsed;
  } catch {
    // Ignore parse error
  }
  return null;
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripDangerousKeys(value, depth = 0) {
  if (depth > 12 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = Object.create(null);
    for (const key of Object.keys(value)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      clean[key] = stripDangerousKeys(value[key], depth + 1);
    }
    return { ...clean };
  }
  return value;
}

function clampFiniteInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

/**
 * Declarative schema migration & deep sanitization pipeline (invoked on disk/IDB load & JSON import).
 * Strips prototype-polluting keys and clamps storeTier (1..9), npcAffinities (0..100),
 * non-negative integer inventory counts, and non-negative money/reputation/day.
 */
export function migrateAndSanitizeDatabase(rawDb) {
  const safe = stripDangerousKeys(rawDb && typeof rawDb === 'object' && !Array.isArray(rawDb) ? rawDb : {});
  const player = safe.player && typeof safe.player === 'object' ? safe.player : {};
  const narrative = safe.narrative && typeof safe.narrative === 'object' ? safe.narrative : {};
  const rawInventory = safe.inventory && typeof safe.inventory === 'object' && !Array.isArray(safe.inventory) ? safe.inventory : {};
  const rawAffinities =
    narrative.npcAffinities && typeof narrative.npcAffinities === 'object' && !Array.isArray(narrative.npcAffinities)
      ? narrative.npcAffinities
      : {};

  const cleanInventory = {};
  for (const [id, qty] of Object.entries(rawInventory)) {
    if (DANGEROUS_KEYS.has(id)) continue;
    const n = Number(qty);
    cleanInventory[id] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  const cleanAffinities = {};
  for (const [npcId, score] of Object.entries(rawAffinities)) {
    if (DANGEROUS_KEYS.has(npcId)) continue;
    cleanAffinities[npcId] = clampFiniteInt(score, 0, 100, 10);
  }

  const rawSeen = Array.isArray(narrative.seenChapters) ? narrative.seenChapters : [1];
  const seenChapters = Array.from(
    new Set([1, ...rawSeen.map((c) => Number(c)).filter((n) => Number.isFinite(n) && n >= 1 && n <= 9)])
  );
  const uniqueDialoguePhrases = Array.from(
    new Set(
      (Array.isArray(narrative.uniqueDialoguePhrases) ? narrative.uniqueDialoguePhrases : [])
        .map((p) => String(p || '').trim())
        .filter(Boolean)
    )
  );
  const readNewsIds = Array.from(
    new Set(
      (Array.isArray(narrative.readNewsIds) ? narrative.readNewsIds : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean)
    )
  );

  const ratingNum = Number(player.rating);
  const safeRating = Number.isFinite(ratingNum) ? Number(Math.max(3.0, Math.min(5.0, ratingNum)).toFixed(2)) : 3.0;
  const safeStage = clampFiniteInt(player.storeStage, 1, 9, 1);
  const rawSnap = safe.snapshot && typeof safe.snapshot === 'object' && !Array.isArray(safe.snapshot) ? safe.snapshot : {};
  const validProficiencies = new Set(['beginner', 'basic', 'intermediate', 'advanced']);
  const safeProficiencyLevel = validProficiencies.has(rawSnap.proficiencyLevel) ? rawSnap.proficiencyLevel : null;
  const safeHasAnsweredProficiency =
    rawSnap.hasAnsweredProficiencyCheck !== undefined
      ? Boolean(rawSnap.hasAnsweredProficiencyCheck)
      : safeProficiencyLevel !== null || Boolean(player.hasCreatedCharacter);

  return {
    ...safe,
    meta: {
      ...(safe.meta && typeof safe.meta === 'object' ? safe.meta : {}),
      version: 2,
    },
    player: {
      ...player,
      money: Math.max(0, Number.isFinite(Number(player.money)) ? Math.round(Number(player.money)) : 0),
      day: clampFiniteInt(player.day, 1, 99999, 1),
      reputation: Math.max(0, Number.isFinite(Number(player.reputation)) ? Math.round(Number(player.reputation)) : 0),
      rating: safeRating,
      storeStage: safeStage,
    },
    inventory: cleanInventory,
    vocabulary_mastery:
      safe.vocabulary_mastery && typeof safe.vocabulary_mastery === 'object' && !Array.isArray(safe.vocabulary_mastery)
        ? safe.vocabulary_mastery
        : {},
    narrative: {
      ...narrative,
      currentChapter: clampFiniteInt(narrative.currentChapter, 1, 9, safeStage),
      seenChapters,
      uniqueDialoguePhrases,
      readNewsIds,
      npcAffinities: cleanAffinities,
    },
    snapshot: {
      ...rawSnap,
      proficiencyLevel: safeProficiencyLevel,
      hasAnsweredProficiencyCheck: safeHasAnsweredProficiency,
    },
  };
}

export function sanitizeSaveSchema(rawDb) {
  return migrateAndSanitizeDatabase(rawDb);
}

export function exportSaveJson(state) {
  const db = buildStructuredDb(state);
  return JSON.stringify(db, null, 2);
}

export function exportSaveDatabase(state) {
  return exportSaveJson(state);
}

export function validateSaveJson(rawInput) {
  let parsed = rawInput;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch {
      return { ok: false, error: 'File JSON không hợp lệ (lỗi cú pháp).' };
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Cấu trúc file lưu không hợp lệ.' };
  }
  if (!parsed.meta || parsed.meta.version !== 2) {
    return { ok: false, error: 'Phiên bản file lưu không được hỗ trợ (cần meta.version = 2).' };
  }
  if (!parsed.player || typeof parsed.player !== 'object') {
    return { ok: false, error: 'Thiếu dữ liệu người chơi (player).' };
  }
  const day = Number(parsed.player.day);
  const money = Number(parsed.player.money);
  const rep = Number(parsed.player.reputation ?? 0);
  const stage = Number(parsed.player.storeStage ?? 1);
  if (!Number.isFinite(day) || day < 1 || !Number.isFinite(money) || money < 0 || !Number.isFinite(rep) || !Number.isFinite(stage) || stage < 1) {
    return { ok: false, error: 'Chỉ số ngày, tiền tệ NT$ hoặc cấp tiệm không hợp lệ.' };
  }
  if (parsed.inventory !== undefined && (typeof parsed.inventory !== 'object' || Array.isArray(parsed.inventory))) {
    return { ok: false, error: 'Dữ liệu kho hàng (inventory) không hợp lệ.' };
  }
  if (
    parsed.vocabulary_mastery !== undefined &&
    (typeof parsed.vocabulary_mastery !== 'object' || Array.isArray(parsed.vocabulary_mastery))
  ) {
    return { ok: false, error: 'Dữ liệu từ vựng (vocabulary_mastery) không hợp lệ.' };
  }
  return { ok: true, database: migrateAndSanitizeDatabase(parsed) };
}

function tierToMasteryLevel(tier) {
  if (tier === 'mastered') return 'mastered';
  if (tier === 'recognized') return 'familiar';
  return 'new';
}

function masteryLevelToTier(level) {
  if (level === 'mastered') return 'mastered';
  if (level === 'familiar') return 'recognized';
  return 'seen';
}

export function buildStructuredDb(state) {
  const vocabulary_mastery = {};
  for (const [id, wm] of Object.entries(state.learnedWords || {})) {
    vocabulary_mastery[id] = {
      encounterCount: wm.encounters ?? 1,
      correctCount: wm.correctCount ?? 0,
      masteryLevel: tierToMasteryLevel(wm.tier),
      lastReviewedDay: wm.learnedOnDay ?? state.day ?? 1,
    };
  }

  return {
    meta: {
      version: 2,
      lastSavedAt: new Date().toISOString(),
      storeName: (state.customShopName || '').trim() || '台灣雜貨店大亨',
    },
    player: {
      money: state.money,
      day: state.day,
      timeMinutes: 540,
      reputation: state.reputation,
      rating: state.storeRating,
      storeStage: state.storeTier,
      avatar: { ...DEFAULT_PLAYER_AVATAR, ...state.playerAvatar },
      hiredSecurity: state.securityHired,
      hasCreatedCharacter: state.hasCreatedCharacter,
      hasReceivedStartupGrant: state.hasReceivedStartupGrant,
    },
    vocabulary_mastery,
    inventory: { ...state.inventory },
    narrative: {
      currentChapter: state.currentChapter,
      seenChapters: [...(state.seenChapters || [1])],
      uniqueDialoguePhrases: [...(state.uniqueDialoguePhrases || [])],
      npcAffinities: { ...state.npcAffinities },
      completedQuests: [...(state.completedQuests || [])],
      readNewsIds: [...(state.completedNewsQuizIds || [])],
      unlockedLore: [...(state.unlockedLore || [])],
      activeDailyEventId: state.activeDailyEventId,
      seenGrammarTips: [...(state.seenGrammarTips || [])],
    },
    quests: {
      dailyQuests: state.dailyQuests || [],
      chestClaimedToday: Boolean(state.chestClaimedToday),
      dailyStreak: state.dailyStreak ?? 0,
      unlockedLuckyCharms: [...(state.unlockedLuckyCharms || [])],
    },
    theme: {
      activeThemeId: state.activeThemeId || 'christmas',
    },
    tocfl: {
      newsReadCount: state.tocflStats?.newsReadCount ?? 0,
      greetingsCount: state.tocflStats?.greetingsCount ?? 0,
      livestreamsCompleted: state.tocflStats?.livestreamsCompleted ?? 0,
      b2bContractsSigned: state.tocflStats?.b2bContractsSigned ?? 0,
      passiveExportIncomeDaily: state.tocflStats?.passiveExportIncomeDaily ?? 0,
      signedContractIds: [...(state.tocflStats?.signedContractIds || [])],
      completedLivestreamIds: [...(state.tocflStats?.completedLivestreamIds || [])],
    },
    snapshot: {
      showZhuyin: state.showZhuyin,
      showTranslation: state.showTranslation,
      timeMode: state.timeMode || 'auto',
      dayPhase: state.dayPhase || 'morning',
      phoneticMode: state.phoneticMode,
      proficiencyLevel: state.proficiencyLevel ?? null,
      hasAnsweredProficiencyCheck: Boolean(state.hasAnsweredProficiencyCheck),
      hasCompletedDay0: state.hasCompletedDay0,
      hasApprenticeBadge: state.hasApprenticeBadge,
      soundEnabled: state.soundEnabled,
      bgmVolume: state.bgmVolume,
      sfxVolume: state.sfxVolume,
      voiceVolume: state.voiceVolume,
      vibrationEnabled: state.vibrationEnabled,
      gameSpeed: state.gameSpeed,
      fontScale: state.fontScale ?? 1.0,
      fontWeight: state.fontWeight ?? 800,
      customShopName: state.customShopName,
      currentScreen: state.currentScreen,
      morningBriefingSeenToday: state.morningBriefingSeenToday,
      unlockedCategories: [...(state.unlockedCategories || ['fruits', 'drinks'])],
      examTakenToday: state.examTakenToday,
      hasRestockedToday: state.hasRestockedToday,
      shopOpenCompletedToday: state.shopOpenCompletedToday,
      yesterdaySales: { ...(state.yesterdaySales || {}) },
      yesterdayLeftoverIds: [...(state.yesterdayLeftoverIds || [])],
      todayNewItems: [...(state.todayNewItems || [])],
      todayReport: state.todayReport ?? null,
      liveNews: state.liveNews ?? null,
      pendingChapterCutscene: state.pendingChapterCutscene ?? null,
    },
  };
}

export function extractStatePatch(rawDb) {
  const db = migrateAndSanitizeDatabase(rawDb);
  const learnedWords = {};
  for (const [id, row] of Object.entries(db.vocabulary_mastery || {})) {
    learnedWords[id] = {
      itemId: id,
      learnedOnDay: row.lastReviewedDay ?? 1,
      encounters: row.encounterCount ?? 1,
      correctCount: row.correctCount ?? 0,
      tier: masteryLevelToTier(row.masteryLevel ?? 'new'),
    };
  }

  const snap = db.snapshot || {};
  const day = db.player?.day ?? 1;
  const safeScreen = snap.currentScreen === 'shop' ? 'street' : snap.currentScreen ?? 'street';

  return {
    money: db.player?.money ?? 0,
    day,
    reputation: db.player?.reputation ?? 0,
    storeRating: db.player?.rating ?? 3.0,
    storeTier: db.player?.storeStage ?? 1,
    currentChapter: db.narrative?.currentChapter ?? db.player?.storeStage ?? 1,
    seenChapters:
      Array.isArray(db.narrative?.seenChapters) && db.narrative.seenChapters.length > 0
        ? db.narrative.seenChapters
        : [1],
    uniqueDialoguePhrases: Array.isArray(db.narrative?.uniqueDialoguePhrases)
      ? db.narrative.uniqueDialoguePhrases
      : [],
    securityHired: db.player?.hiredSecurity ?? false,
    hasCreatedCharacter: db.player?.hasCreatedCharacter ?? false,
    hasReceivedStartupGrant: db.player?.hasReceivedStartupGrant ?? false,
    playerAvatar: {
      ...DEFAULT_PLAYER_AVATAR,
      ...(db.player?.avatar || {}),
    },
    learnedWords,
    inventory: { ...(db.inventory || {}) },
    npcAffinities: db.narrative?.npcAffinities,
    completedQuests: db.narrative?.completedQuests ?? [],
    completedNewsQuizIds: db.narrative?.readNewsIds ?? [],
    unlockedLore: db.narrative?.unlockedLore ?? [],
    activeDailyEventId: db.narrative?.activeDailyEventId ?? 'heatwave_drinks',
    seenGrammarTips: db.narrative?.seenGrammarTips ?? [],
    dailyQuests:
      Array.isArray(db.quests?.dailyQuests) && db.quests.dailyQuests.length === 3
        ? db.quests.dailyQuests.map(normalizeDailyQuest)
        : generateDailyQuests(day),
    chestClaimedToday: db.quests?.chestClaimedToday ?? false,
    dailyStreak: db.quests?.dailyStreak ?? 0,
    unlockedLuckyCharms: db.quests?.unlockedLuckyCharms ?? [],
    activeThemeId: db.theme?.activeThemeId ?? 'christmas',
    tocflStats: {
      newsReadCount: db.tocfl?.newsReadCount ?? 0,
      greetingsCount: db.tocfl?.greetingsCount ?? 0,
      livestreamsCompleted: db.tocfl?.livestreamsCompleted ?? 0,
      b2bContractsSigned: db.tocfl?.b2bContractsSigned ?? 0,
      passiveExportIncomeDaily: db.tocfl?.passiveExportIncomeDaily ?? 0,
      signedContractIds: Array.isArray(db.tocfl?.signedContractIds) ? db.tocfl.signedContractIds : [],
      completedLivestreamIds: Array.isArray(db.tocfl?.completedLivestreamIds) ? db.tocfl.completedLivestreamIds : [],
    },
    showZhuyin: snap.showZhuyin ?? true,
    showTranslation: snap.showTranslation ?? true,
    timeMode: snap.timeMode === 'manual' ? 'manual' : 'auto',
    dayPhase: snap.dayPhase || 'morning',
    phoneticMode: snap.phoneticMode ?? 'both',
    proficiencyLevel: snap.proficiencyLevel ?? null,
    hasAnsweredProficiencyCheck: snap.hasAnsweredProficiencyCheck ?? Boolean(db.player?.hasCreatedCharacter),
    hasCompletedDay0: snap.hasCompletedDay0 ?? true,
    hasApprenticeBadge: snap.hasApprenticeBadge ?? false,
    soundEnabled: snap.soundEnabled ?? true,
    bgmVolume: snap.bgmVolume ?? 0.6,
    sfxVolume: snap.sfxVolume ?? 0.8,
    voiceVolume: snap.voiceVolume ?? 1.0,
    vibrationEnabled: snap.vibrationEnabled ?? true,
    gameSpeed: snap.gameSpeed ?? 1,
    fontScale: snap.fontScale ?? 1.0,
    fontWeight: snap.fontWeight ?? 800,
    customShopName: snap.customShopName ?? '',
    currentScreen: safeScreen,
    morningBriefingSeenToday: snap.morningBriefingSeenToday ?? false,
    unlockedCategories: snap.unlockedCategories ?? ['fruits', 'drinks'],
    examTakenToday: snap.examTakenToday ?? false,
    hasRestockedToday: snap.hasRestockedToday ?? false,
    shopOpenCompletedToday: snap.shopOpenCompletedToday ?? false,
    yesterdaySales: snap.yesterdaySales ?? {},
    yesterdayLeftoverIds: Array.isArray(snap.yesterdayLeftoverIds) ? snap.yesterdayLeftoverIds : [],
    todayNewItems: snap.todayNewItems ?? [],
    todayReport: snap.todayReport ?? null,
    liveNews: snap.liveNews ?? null,
    pendingChapterCutscene: snap.pendingChapterCutscene ?? null,
  };
}

export async function loadFromHybridLocalDb() {
  if (!isCloudStaticMode) {
    try {
      const resp = await fetch('/api/local-db', { cache: 'no-store' });
      if (resp.status === 404 || resp.status === 405) {
        isCloudStaticMode = true;
      } else if (resp.ok) {
        const ct = resp.headers?.get?.('content-type') || '';
        if (!ct.includes('application/json')) {
          isCloudStaticMode = true;
        } else {
          const json = await resp.json();
          if (json.exists && json.database) {
            const sanitized = migrateAndSanitizeDatabase(json.database);
            try {
              await set(IDB_KEY, sanitized);
            } catch {
              // Ignore IDB mirror failure
            }
            writeLocalStorageBackup(sanitized);
            return { exists: true, database: sanitized, source: 'disk' };
          }
          try {
            const idbDb = await get(IDB_KEY);
            if (idbDb && idbDb.meta?.version === 2) {
              return { exists: true, database: migrateAndSanitizeDatabase(idbDb), source: 'indexeddb' };
            }
          } catch {
            // Ignore IDB read failure
          }
          const lsDb = readLocalStorageBackup();
          if (lsDb) return { exists: true, database: migrateAndSanitizeDatabase(lsDb), source: 'indexeddb' };
          return { exists: false, database: null, source: 'none' };
        }
      }
    } catch {
      // Static cloud host or offline — switch silently to cloud static mode
      isCloudStaticMode = true;
    }
  }

  try {
    const idbDb = await get(IDB_KEY);
    if (idbDb && idbDb.meta?.version === 2) {
      return { exists: true, database: migrateAndSanitizeDatabase(idbDb), source: 'indexeddb' };
    }
  } catch {
    // Ignore IDB failure
  }

  const lsDb = readLocalStorageBackup();
  if (lsDb) {
    return { exists: true, database: migrateAndSanitizeDatabase(lsDb), source: 'indexeddb' };
  }

  return { exists: false, database: null, source: 'none' };
}

let debounceTimer = null;
let saveGeneration = 0;

export function cancelPendingAutoSave() {
  saveGeneration += 1;
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

export function scheduleHybridAutoSave(db, onStatus) {
  cancelPendingAutoSave();
  const myGen = saveGeneration;
  // Write synchronous localStorage mirror immediately so rapid iOS/PWA reloads never lose onboarding progress
  writeLocalStorageBackup(db);
  onStatus('saving', isCloudStaticMode ? 'indexeddb' : 'disk');

  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    if (myGen !== saveGeneration) return;
    void (async () => {
      try {
        await set(IDB_KEY, db);
      } catch {
        // Ignore IDB write error
      }
      if (myGen !== saveGeneration) return;
      writeLocalStorageBackup(db);

      if (!isCloudStaticMode) {
        try {
          if (myGen !== saveGeneration) return;
          const resp = await fetch('/api/local-db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(db),
          });
          if (myGen !== saveGeneration) return;
          if (resp.status === 404 || resp.status === 405) {
            isCloudStaticMode = true;
          } else if (resp.ok) {
            onStatus('saved', 'disk', db.meta.lastSavedAt);
            return;
          }
        } catch {
          isCloudStaticMode = true;
        }
      }

      if (myGen !== saveGeneration) return;
      onStatus('indexeddb', 'indexeddb', db.meta.lastSavedAt);
    })();
  }, 500);
}

export async function hardResetHybridLocalDb() {
  cancelPendingAutoSave();
  // Layer 2: Wipe ALL game save keys in browser IndexedDB (idb-keyval)
  try {
    await clear();
  } catch {
    // Fallback to deleting primary key if clear() is unsupported
    try {
      await del(IDB_KEY);
    } catch {
      // Ignore
    }
  }
  // Layer 3: Wipe ALL game save & cache keys in browser localStorage
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const keysToRemove = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (
          k &&
          (k === IDB_KEY ||
            k === LS_BACKUP_KEY ||
            k === LEGACY_LS_KEY ||
            k === FUTU_BYOK_STORAGE_KEY ||
            k === CLOUD_SYNC_CODE_KEY ||
            k === CLOUD_SYNC_AUTO_KEY ||
            k === CLOUD_SYNC_LAST_AT_KEY ||
            k.startsWith('jinlu_') ||
            k.startsWith('taiwan-zahuodian-') ||
            k.startsWith('futu_user_') ||
            k.startsWith('futu_cloud_sync_'))
        ) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        window.localStorage.removeItem(k);
      }
      window.localStorage.removeItem(LS_BACKUP_KEY);
      window.localStorage.removeItem(LEGACY_LS_KEY);
      window.localStorage.removeItem(FUTU_BYOK_STORAGE_KEY);
      window.localStorage.removeItem(CLOUD_SYNC_CODE_KEY);
      window.localStorage.removeItem(CLOUD_SYNC_AUTO_KEY);
      window.localStorage.removeItem(CLOUD_SYNC_LAST_AT_KEY);
    }
  } catch {
    // Ignore
  }
  // Layer 1: Wipe Disk DB via DELETE /api/local-db
  if (!isCloudStaticMode) {
    try {
      const resp = await fetch('/api/local-db', { method: 'DELETE' });
      if (resp.status === 404 || resp.status === 405) {
        isCloudStaticMode = true;
      }
    } catch {
      isCloudStaticMode = true;
    }
  }
}
