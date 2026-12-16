import { DEFAULT_PLAYER_AVATAR } from '../data/avatarOptions.js';
import {
  CHAPTER_MAP,
  checkStageEligibility,
  computeTocflStats,
  getNextStageMeta,
  getTocflLevelMetaForCount,
  getTotalTocflVocabBreakdown as computeTocflVocabBreakdown,
  getTotalTocflVocabCount as computeTocflVocabCount,
  NPC_MAP,
  pickDailyEventForContext,
} from '../data/narrative.js';
import {
  generateDailyQuests,
  normalizeDailyQuest,
  SEASONAL_LUCKY_CHARMS,
} from '../data/quests.js';
import { VOCABULARY, VOCAB_MAP } from '../data/vocabulary.js';
import { getSeasonThemeForDay } from '../themes/themeRegistry.js';
import {
  buildStructuredDb,
  cancelPendingAutoSave,
  extractStatePatch,
  hardResetHybridLocalDb,
  loadFromHybridLocalDb,
  migrateAndSanitizeDatabase,
  scheduleHybridAutoSave,
} from './localDb.js';
import {
  getRealNow,
  getTimePhaseFromDate,
  toLightingDayPhase,
} from './timeSync.js';

export const SECURITY_DAILY_WAGE = 150;
export const SECURITY_DISCOUNT_WAGE = 100;

export const INITIAL_AFFINITIES = {
  zhang_shu: 10,
  wang_nainai: 10,
  hu_ge: 10,
  pang_laoban: 10,
  xiao_mei: 10,
  lin_boshi: 10,
};

function computeTier(correctCount) {
  if (correctCount >= 5) return 'mastered';
  if (correctCount >= 2) return 'recognized';
  return 'seen';
}

function collectUnlockedLore(affinities, existingLore = []) {
  const loreSet = new Set(existingLore);
  for (const npcId of Object.keys(NPC_MAP)) {
    const score = affinities[npcId] ?? 0;
    for (const entry of NPC_MAP[npcId].loreChapters) {
      if (score >= entry.unlockAffinity) {
        loreSet.add(entry.id);
      }
    }
  }
  return Array.from(loreSet);
}

function createInitialPersisted(day1Quests = generateDailyQuests(1)) {
  return {
    money: 0,
    day: 1,
    reputation: 0,
    storeRating: 3.0,
    storeTier: 1,
    currentChapter: 1,
    securityHired: false,
    showZhuyin: true,
    showTranslation: true,
    dayPhase: 'morning',
    timeMode: 'auto',
    phoneticMode: 'both',
    proficiencyLevel: null,
    hasAnsweredProficiencyCheck: false,
    hasCompletedDay0: false,
    hasApprenticeBadge: false,
    hasCreatedCharacter: false,
    hasReceivedStartupGrant: false,
    seenGrammarTips: [],
    playerAvatar: { ...DEFAULT_PLAYER_AVATAR },
    soundEnabled: true,
    bgmVolume: 0.6,
    sfxVolume: 0.8,
    voiceVolume: 1.0,
    vibrationEnabled: true,
    gameSpeed: 1,
    fontScale: 1.0,
    fontWeight: 800,
    customShopName: '',
    currentScreen: 'street',

    npcAffinities: { ...INITIAL_AFFINITIES },
    activeDailyEventId: 'heatwave_drinks',
    liveNews: null,
    completedNewsQuizIds: [],
    morningBriefingSeenToday: false,
    completedQuests: [],
    unlockedLore: [],
    seenChapters: [1],
    uniqueDialoguePhrases: [],
    pendingChapterCutscene: null,

    unlockedCategories: ['fruits', 'drinks'],
    examTakenToday: false,
    hasRestockedToday: false,
    shopOpenCompletedToday: false,

    learnedWords: {},
    inventory: {},
    yesterdaySales: {},
    yesterdayLeftoverIds: [],
    todayNewItems: [],
    todayReport: null,

    // Daily Quests & Fortune Chest + Seasonal Theme
    dailyQuests: day1Quests,
    chestClaimedToday: false,
    dailyStreak: 0,
    unlockedLuckyCharms: [],
    activeThemeId: 'christmas',

    // 3-Layer TOCFL Scaling & High-Tier Commerce (Stage 7 Livestream + Stage 8 B2B Export)
    tocflStats: {
      newsReadCount: 0,
      greetingsCount: 0,
      livestreamsCompleted: 0,
      b2bContractsSigned: 0,
      passiveExportIncomeDaily: 0,
      signedContractIds: [],
      completedLivestreamIds: [],
    },
    newsReadToday: false,
  };
}

const initialPersisted = createInitialPersisted();

let state = {
  ...initialPersisted,
  dbHydrated: false,
  saveStatus: 'idle',
  saveSource: 'none',
  lastSavedAt: null,
  cashierStreakCounter: 0,
  replayingChapterId: null,
};

const listeners = new Set();
const questRewardListeners = new Set();
const dayEndListeners = new Set();
const PERSISTED_KEYS = Object.keys(initialPersisted);

export function subscribeDayEnd(fn) {
  dayEndListeners.add(fn);
  return () => dayEndListeners.delete(fn);
}

export function subscribeQuestRewards(fn) {
  questRewardListeners.add(fn);
  return () => questRewardListeners.delete(fn);
}

function emitQuestRewards(rewards) {
  if (!rewards || rewards.length === 0) return;
  for (const fn of questRewardListeners) {
    try {
      fn(rewards);
    } catch {
      // ignore listener errors
    }
  }
}

function pickPersistedSlice(s) {
  const out = {};
  for (const k of PERSISTED_KEYS) {
    out[k] = s[k];
  }
  return out;
}

let lastFingerprint = '';
let autoSaveSuspendedAfterReset = false;

export function resumeAutoSaveAfterReset() {
  autoSaveSuspendedAfterReset = false;
}

export function isAutoSaveSuspended() {
  return autoSaveSuspendedAfterReset;
}

export function getState() {
  return state;
}

export { computeTocflStats };

export function getTotalTocflVocabBreakdown(targetState = state) {
  return computeTocflVocabBreakdown(targetState);
}

export function getTotalTocflVocabCount(targetState = state) {
  return computeTocflVocabCount(targetState);
}

export function getCurrentTocflMeta(targetState = state) {
  return getTocflLevelMetaForCount(computeTocflVocabCount(targetState));
}

export function subscribeState(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(meta = {}) {
  for (const fn of listeners) {
    fn(state, meta);
  }
}

export function setState(patchOrUpdater, options = { skipAutoSave: false }) {
  const patch =
    typeof patchOrUpdater === 'function' ? patchOrUpdater(state) : patchOrUpdater;
  if (!patch) return;
  state = { ...state, ...patch };

  // Auto-advance through GĐ2 -> GĐ9 whenever Reputation + NT$ + Words thresholds are met
  if (!options.skipStageAutoCheck && state.storeTier < 9) {
    const elig = checkStageEligibility(state);
    if (elig.canUpgrade && elig.nextStage) {
      const next = elig.nextStage;
      const seen = state.seenChapters || [];
      const shouldShowCutscene = !seen.includes(next.stage);
      state = {
        ...state,
        storeTier: next.stage,
        currentChapter: next.stage,
        money: state.money + (next.milestoneBonus?.money ?? 0),
        reputation: state.reputation + (next.milestoneBonus?.reputation ?? 0),
        storeRating: Math.min(5.0, Number((state.storeRating + 0.1).toFixed(1))),
        pendingChapterCutscene: shouldShowCutscene ? next.stage : state.pendingChapterCutscene,
      };
    }
  }

  if (options.resumeAutoSave) {
    autoSaveSuspendedAfterReset = false;
  }

  if (state.dbHydrated && !options.skipAutoSave && !autoSaveSuspendedAfterReset) {
    const slice = pickPersistedSlice(state);
    const fp = JSON.stringify(slice);
    if (fp !== lastFingerprint) {
      lastFingerprint = fp;
      const dbPayload = buildStructuredDb(slice);
      scheduleHybridAutoSave(dbPayload, (status, source, savedAt) => {
        if (autoSaveSuspendedAfterReset) return;
        state = {
          ...state,
          saveStatus: status,
          saveSource: source,
          lastSavedAt: savedAt ?? state.lastSavedAt,
        };
        notify({ saveStatusOnly: true });
      });
    }
  }

  notify({
    settingsOnly: Boolean(options.settingsOnly),
    timePhaseTickOnly: Boolean(options.timePhaseTickOnly),
  });
}

// ==================== Actions ====================

export async function hydrateFromLocalDb() {
  const res = await loadFromHybridLocalDb();
  if (res.exists && res.database) {
    const patch = extractStatePatch(res.database);
    const fresh = createInitialPersisted();
    const merged = {
      ...fresh,
      ...patch,
      npcAffinities: {
        ...INITIAL_AFFINITIES,
        ...(patch.npcAffinities || {}),
      },
      playerAvatar: {
        ...DEFAULT_PLAYER_AVATAR,
        ...(patch.playerAvatar || {}),
      },
    };
    const liveAutoPhase = toLightingDayPhase(getTimePhaseFromDate(getRealNow()));
    const effectiveMode = merged.timeMode === 'manual' ? 'manual' : 'auto';
    if (effectiveMode === 'auto') {
      merged.dayPhase = liveAutoPhase;
    }
    lastFingerprint = JSON.stringify(pickPersistedSlice(merged));
    state = {
      ...state,
      ...merged,
      dbHydrated: true,
      saveStatus: res.source === 'indexeddb' ? 'indexeddb' : 'saved',
      saveSource: res.source,
      lastSavedAt: res.database.meta?.lastSavedAt ?? null,
    };
  } else {
    const fresh = createInitialPersisted();
    fresh.dayPhase = toLightingDayPhase(getTimePhaseFromDate(getRealNow()));
    lastFingerprint = JSON.stringify(pickPersistedSlice(fresh));
    state = {
      ...state,
      ...fresh,
      dbHydrated: true,
      saveStatus: 'idle',
      saveSource: 'none',
      lastSavedAt: null,
    };
  }
  notify();
  // Auto-claim any completed quests or chest carried over from an older save
  recordQuestEvent({});
}

export async function hardResetGame() {
  autoSaveSuspendedAfterReset = true;
  cancelPendingAutoSave();
  await hardResetHybridLocalDb();
  const fresh = createInitialPersisted(generateDailyQuests(1));
  fresh.dayPhase = toLightingDayPhase(getTimePhaseFromDate(getRealNow()));
  lastFingerprint = JSON.stringify(pickPersistedSlice(fresh));
  state = {
    ...fresh,
    dbHydrated: true,
    saveStatus: 'idle',
    saveSource: 'none',
    lastSavedAt: null,
    cashierStreakCounter: 0,
    replayingChapterId: null,
  };
  notify();
}

export function setScreen(screen) {
  setState({ currentScreen: screen });
}

export function toggleZhuyin() {
  setState((s) => {
    const next = !s.showZhuyin;
    return { showZhuyin: next, phoneticMode: next ? 'both' : 'pinyin' };
  });
}

export function toggleTranslation() {
  setState((s) => ({ showTranslation: !s.showTranslation }));
}

export function setTimeMode(mode) {
  const nextMode = mode === 'manual' ? 'manual' : 'auto';
  if (nextMode === 'auto') {
    const livePhase = toLightingDayPhase(getTimePhaseFromDate(getRealNow()));
    setState({ timeMode: 'auto', dayPhase: livePhase }, { skipStageAutoCheck: true });
  } else {
    setState({ timeMode: 'manual' }, { skipStageAutoCheck: true });
  }
}

export function setDayPhase(phase, options = {}) {
  const normalized = phase === 'evening' ? 'sunset' : phase;
  const valid = ['morning', 'noon', 'sunset', 'night'];
  if (!valid.includes(normalized)) return;
  const isManual = options.manual !== false;
  const patch = isManual
    ? { dayPhase: normalized, timeMode: 'manual' }
    : { dayPhase: normalized };
  setState(patch, {
    skipAutoSave: Boolean(options.skipAutoSave),
    skipStageAutoCheck: true,
    settingsOnly: Boolean(options.settingsOnly),
    timePhaseTickOnly: Boolean(options.timePhaseTickOnly),
  });
}

export function cycleDayPhase() {
  const order = ['morning', 'noon', 'sunset', 'night'];
  setState((s) => {
    const idx = order.indexOf(s.dayPhase || 'morning');
    return { dayPhase: order[(idx + 1) % order.length], timeMode: 'manual' };
  });
}

export function setPhoneticMode(mode) {
  setState({ phoneticMode: mode, showZhuyin: mode !== 'pinyin' });
}

export function setProficiencyLevel(level) {
  const valid = ['beginner', 'basic', 'intermediate', 'advanced'];
  const picked = valid.includes(level) ? level : 'beginner';
  const showZhuyin = picked !== 'advanced';
  const showTranslation = picked === 'beginner' || picked === 'basic';
  const phoneticMode = picked === 'beginner' || picked === 'basic' ? 'both' : 'pinyin';
  setState(
    {
      proficiencyLevel: picked,
      hasAnsweredProficiencyCheck: true,
      showZhuyin,
      showTranslation,
      phoneticMode,
    },
    { resumeAutoSave: true }
  );
}

export function completeDay0(earnedBadge) {
  setState(
    (s) => ({
      hasCompletedDay0: true,
      hasApprenticeBadge: s.hasApprenticeBadge || earnedBadge,
    }),
    { resumeAutoSave: true }
  );
}

export function savePlayerAvatar(avatar) {
  setState({ playerAvatar: { ...avatar }, hasCreatedCharacter: true }, { resumeAutoSave: true });
}

export function claimStartupGrant() {
  setState(
    (s) => {
      if (s.hasReceivedStartupGrant) return null;
      return {
        money: s.money + 1500,
        hasReceivedStartupGrant: true,
        morningBriefingSeenToday: s.day === 1 ? true : s.morningBriefingSeenToday,
        pendingChapterCutscene: 1,
      };
    },
    { resumeAutoSave: true }
  );
}

export function markGrammarTipSeen(tipId) {
  setState((s) =>
    s.seenGrammarTips.includes(tipId)
      ? null
      : { seenGrammarTips: [...s.seenGrammarTips, tipId] }
  );
}

export function toggleSound() {
  setState((s) => ({ soundEnabled: !s.soundEnabled }));
}

export function setBgmVolume(val) {
  setState({ bgmVolume: Math.max(0, Math.min(1, val)) }, { settingsOnly: true, skipStageAutoCheck: true });
}

export function setSfxVolume(val) {
  setState({ sfxVolume: Math.max(0, Math.min(1, val)) }, { settingsOnly: true, skipStageAutoCheck: true });
}

export function setVoiceVolume(val) {
  setState({ voiceVolume: Math.max(0, Math.min(1, val)) }, { settingsOnly: true, skipStageAutoCheck: true });
}

export function toggleVibration() {
  setState((s) => ({ vibrationEnabled: !s.vibrationEnabled }), { settingsOnly: true, skipStageAutoCheck: true });
}

export function setGameSpeed(speed) {
  setState({ gameSpeed: speed }, { settingsOnly: true, skipStageAutoCheck: true });
}

export function setCustomShopName(name) {
  setState({ customShopName: String(name || '').trim().slice(0, 18) });
}

export function setFontScale(scale) {
  const clamped = Math.max(0.85, Math.min(1.5, Math.round(Number(scale) * 20) / 20));
  setState({ fontScale: clamped }, { settingsOnly: true, skipStageAutoCheck: true });
}

export function setFontWeight(weight) {
  const clamped = Math.max(500, Math.min(900, Math.round(Number(weight) / 100) * 100));
  setState({ fontWeight: clamped }, { settingsOnly: true, skipStageAutoCheck: true });
}

export function setActiveTheme(themeId) {
  setState({ activeThemeId: themeId });
}

function settleCompletedQuests(s, quests) {
  let moneyDelta = 0;
  let repDelta = 0;
  let claimedAny = false;
  const rewards = [];

  const settledQuests = (quests || []).map((rawQ) => {
    const q = normalizeDailyQuest(rawQ);
    if (q.completed && !q.rewardClaimed) {
      claimedAny = true;
      moneyDelta += q.rewardMoney;
      repDelta += q.rewardRep;
      rewards.push({
        kind: 'quest',
        questId: q.id,
        titleHanzi: q.titleHanzi,
        money: q.rewardMoney,
        rep: q.rewardRep,
      });
      return { ...q, rewardClaimed: true };
    }
    return q;
  });

  let chestClaimedToday = Boolean(s.chestClaimedToday);
  let dailyStreak = s.dailyStreak ?? 0;
  let unlockedLuckyCharms = s.unlockedLuckyCharms || [];

  const allDone =
    settledQuests.length === 3 && settledQuests.every((q) => q.completed);

  if (allDone && !chestClaimedToday) {
    claimedAny = true;
    const charmId = s.activeThemeId || 'christmas';
    const charm = SEASONAL_LUCKY_CHARMS[charmId] || SEASONAL_LUCKY_CHARMS.christmas;
    unlockedLuckyCharms = unlockedLuckyCharms.includes(charmId)
      ? unlockedLuckyCharms
      : [...unlockedLuckyCharms, charmId];
    moneyDelta += 200;
    repDelta += 30;
    dailyStreak += 1;
    chestClaimedToday = true;
    rewards.push({
      kind: 'chest',
      money: 200,
      rep: 30,
      charm,
    });
  }

  return {
    settledQuests,
    claimedAny,
    moneyDelta,
    repDelta,
    chestClaimedToday,
    dailyStreak,
    unlockedLuckyCharms,
    rewards,
  };
}

export function recordQuestEvent(eventMap = {}) {
  let rewardsToEmit = [];
  setState((s) => {
    let progressChanged = false;
    const updated = (s.dailyQuests || []).map((rawQ) => {
      const q = normalizeDailyQuest(rawQ);
      if (q.completed) return q;
      let nextProgress = q.progress;
      if (q.metric === 'cashier_streak') {
        const streakVal = eventMap.cashier_streak ?? 0;
        if (streakVal > q.progress) {
          nextProgress = Math.min(q.target, streakVal);
        }
      } else {
        const delta = eventMap[q.metric] ?? 0;
        if (delta > 0) {
          nextProgress = Math.min(q.target, q.progress + delta);
        }
      }
      if (nextProgress !== q.progress) {
        progressChanged = true;
        return {
          ...q,
          progress: nextProgress,
          completed: nextProgress >= q.target,
        };
      }
      return q;
    });

    const settled = settleCompletedQuests(s, updated);
    if (!progressChanged && !settled.claimedAny) return null;

    rewardsToEmit = settled.rewards;
    return {
      dailyQuests: settled.settledQuests,
      money: s.money + settled.moneyDelta,
      reputation: s.reputation + settled.repDelta,
      chestClaimedToday: settled.chestClaimedToday,
      dailyStreak: settled.dailyStreak,
      unlockedLuckyCharms: settled.unlockedLuckyCharms,
    };
  });

  if (rewardsToEmit.length > 0) {
    emitQuestRewards(rewardsToEmit);
  }
  return rewardsToEmit;
}

export function claimFortuneChest() {
  const s = getState();
  const allDone =
    (s.dailyQuests || []).length === 3 &&
    s.dailyQuests.every((q) => q.completed);
  if (!allDone || s.chestClaimedToday) return false;

  const rewards = recordQuestEvent({});
  return rewards.some((r) => r.kind === 'chest') || getState().chestClaimedToday;
}

export function payExamFee(amount) {
  if (state.money < amount) return false;
  setState({ money: state.money - amount });
  return true;
}

export function grantCategoryLicense(categoryId) {
  setState((s) => ({
    unlockedCategories: s.unlockedCategories.includes(categoryId)
      ? s.unlockedCategories
      : [...s.unlockedCategories, categoryId],
    examTakenToday: true,
    reputation: s.reputation + 30,
  }));
}

export function recordWordPractice(itemId, isCorrect) {
  const isBrandNew = !state.learnedWords[itemId];
  setState((s) => {
    const existing = s.learnedWords[itemId] ?? {
      itemId,
      learnedOnDay: s.day,
      encounters: 0,
      correctCount: 0,
      tier: 'seen',
    };
    const encounters = existing.encounters + 1;
    const correctCount = existing.correctCount + (isCorrect ? 1 : 0);
    return {
      learnedWords: {
        ...s.learnedWords,
        [itemId]: {
          ...existing,
          encounters,
          correctCount,
          tier: computeTier(correctCount),
        },
      },
    };
  });
  if (isBrandNew) {
    recordQuestEvent({ words_learned: 1 });
  }
}

export function completeWholesalePurchase({ newItemIds, cartQuantities, totalCost }) {
  if (state.money < totalCost) return false;

  const nextLearned = { ...state.learnedWords };
  let newlyAdded = 0;
  for (const id of newItemIds) {
    if (!nextLearned[id]) {
      newlyAdded += 1;
      nextLearned[id] = {
        itemId: id,
        learnedOnDay: state.day,
        encounters: 1,
        correctCount: 1,
        tier: 'seen',
      };
    }
  }

  const nextInventory = { ...state.inventory };
  for (const [id, qty] of Object.entries(cartQuantities)) {
    if (qty > 0) {
      nextInventory[id] = (nextInventory[id] ?? 0) + qty;
    }
  }

  setState({
    money: state.money - totalCost,
    learnedWords: nextLearned,
    inventory: nextInventory,
    todayNewItems: Array.from(new Set([...state.todayNewItems, ...newItemIds])),
    hasRestockedToday: true,
    dayPhase: state.timeMode === 'auto' ? toLightingDayPhase(getTimePhaseFromDate(getRealNow())) : 'morning',
    currentScreen: 'shop',
  });

  if (newlyAdded > 0) {
    recordQuestEvent({ words_learned: newlyAdded });
  }
  return true;
}

export function deductInventory(itemId, qty) {
  setState((s) => {
    const current = s.inventory[itemId] ?? 0;
    return {
      inventory: {
        ...s.inventory,
        [itemId]: Math.max(0, current - qty),
      },
    };
  });
}

export function restoreInventory(itemId, qty) {
  if (qty <= 0) return;
  setState((s) => {
    const current = s.inventory[itemId] ?? 0;
    return {
      inventory: {
        ...s.inventory,
        [itemId]: current + qty,
      },
    };
  });
}

export function toggleSecurityGuard() {
  if (state.storeTier < 2) return false;
  setState({ securityHired: !state.securityHired });
  return true;
}

export function purchasePetItem(itemId, qty) {
  if (state.storeTier < 2 || qty <= 0) return false;
  const item = VOCAB_MAP[itemId];
  if (!item) return false;
  const cost = item.buy_price * qty;
  if (state.money < cost) return false;

  const nextLearned = { ...state.learnedWords };
  const isBrandNew = !nextLearned[itemId];
  if (isBrandNew) {
    nextLearned[itemId] = {
      itemId,
      learnedOnDay: state.day,
      encounters: 1,
      correctCount: 1,
      tier: 'seen',
    };
  }

  setState({
    money: state.money - cost,
    learnedWords: nextLearned,
    inventory: {
      ...state.inventory,
      [itemId]: (state.inventory[itemId] ?? 0) + qty,
    },
    todayNewItems: isBrandNew
      ? Array.from(new Set([...state.todayNewItems, itemId]))
      : state.todayNewItems,
  });

  if (isBrandNew) {
    recordQuestEvent({ words_learned: 1 });
  }
  return true;
}

export function dismissMorningBriefing() {
  setState({ morningBriefingSeenToday: true });
}

export function setLiveNews(bundle) {
  const isFreshIdle =
    !state.hasCreatedCharacter &&
    !state.hasReceivedStartupGrant &&
    state.day === 1 &&
    Object.keys(state.learnedWords || {}).length === 0;
  setState(
    { liveNews: bundle },
    {
      skipAutoSave: autoSaveSuspendedAfterReset || isFreshIdle,
      skipStageAutoCheck: true,
      newsOnly: true,
    }
  );
}

export function importSaveDatabase(database) {
  const sanitized = migrateAndSanitizeDatabase(database);
  const patch = extractStatePatch(sanitized);
  setState(
    {
      ...createInitialPersisted(),
      ...patch,
      npcAffinities: {
        ...INITIAL_AFFINITIES,
        ...(patch.npcAffinities || {}),
      },
      dbHydrated: true,
    },
    { resumeAutoSave: true, skipStageAutoCheck: true }
  );
  return true;
}

export function markNewspaperRead() {
  setState((s) => {
    if (s.newsReadToday) return null;
    return { newsReadToday: true };
  });
  recordQuestEvent({ news_quiz_passed: 1 });
}

export function recordDialoguePhrase(phraseId) {
  const cleanId = String(phraseId || '').trim();
  if (!cleanId) return false;
  if (!state.hasCreatedCharacter && !state.hasReceivedStartupGrant) return false;
  const existing = state.uniqueDialoguePhrases || [];
  if (existing.includes(cleanId)) return false;
  // Cap Stage 1 dialogue patterns naturally around 20 unique patterns
  if ((state.storeTier ?? 1) === 1 && existing.length >= 20) return false;
  setState(
    (s) => {
      const prevList = s.uniqueDialoguePhrases || [];
      if (prevList.includes(cleanId)) return null;
      const nextList = [...prevList, cleanId];
      const prevStats = s.tocflStats || {};
      return {
        uniqueDialoguePhrases: nextList,
        tocflStats: {
          ...prevStats,
          greetingsCount: nextList.length,
        },
      };
    },
    { skipStageAutoCheck: false }
  );
  return true;
}

export function recordStreetGreeting(phraseId = 'street_greeting_default') {
  return recordDialoguePhrase(phraseId);
}

export function completeLivestreamSession({ scenarioId, payout, repGain, trust }) {
  const safePayout = Math.max(0, Math.round(Number(payout) || 0));
  const safeRep = Math.max(0, Math.round(Number(repGain) || 0));
  setState((s) => {
    const prev = s.tocflStats || {};
    const prevIds = prev.completedLivestreamIds || [];
    return {
      money: s.money + safePayout,
      reputation: s.reputation + safeRep,
      storeRating:
        trust >= 75
          ? Math.min(5.0, Number((s.storeRating + 0.05).toFixed(2)))
          : s.storeRating,
      tocflStats: {
        ...prev,
        livestreamsCompleted: (prev.livestreamsCompleted ?? 0) + 1,
        completedLivestreamIds:
          scenarioId && !prevIds.includes(scenarioId) ? [...prevIds, scenarioId] : prevIds,
      },
    };
  });
  if (safePayout > 0) {
    recordQuestEvent({ ntd_earned: safePayout });
  }
}

export function completeB2bContract({ contractId, payout, repGain = 80, passiveDailyGain = 25000 }) {
  const safePayout = Math.max(0, Math.round(Number(payout) || 0));
  const safeRep = Math.max(0, Math.round(Number(repGain) || 0));
  const safePassive = Math.max(0, Math.round(Number(passiveDailyGain) || 0));
  setState((s) => {
    const prev = s.tocflStats || {};
    const prevIds = prev.signedContractIds || [];
    const isNewContract = contractId ? !prevIds.includes(contractId) : true;
    return {
      money: s.money + safePayout,
      reputation: s.reputation + safeRep,
      tocflStats: {
        ...prev,
        b2bContractsSigned: (prev.b2bContractsSigned ?? 0) + 1,
        passiveExportIncomeDaily:
          (prev.passiveExportIncomeDaily ?? 0) + (isNewContract ? safePassive : 0),
        signedContractIds:
          contractId && isNewContract ? [...prevIds, contractId] : prevIds,
      },
    };
  });
  if (safePayout > 0) {
    recordQuestEvent({ ntd_earned: safePayout });
  }
}

export function claimNewsQuizReward(articleId) {
  const done = state.completedNewsQuizIds || [];
  if (done.includes(articleId)) {
    recordQuestEvent({ news_quiz_passed: 1 });
    return false;
  }
  const prev = state.tocflStats || {};
  setState({
    money: state.money + 50,
    reputation: state.reputation + 15,
    completedNewsQuizIds: [...done, articleId],
    tocflStats: {
      ...prev,
      newsReadCount: (prev.newsReadCount ?? 0) + 1,
    },
  });
  recordQuestEvent({ news_quiz_passed: 1 });
  return true;
}

export function completeStoryQuest({ questId, npcId, affinityGain, bonusMoney, bonusReputation }) {
  setState((s) => {
    const baseAffinities = s.npcAffinities || INITIAL_AFFINITIES;
    const nextScore = Math.max(0, Math.min(100, (baseAffinities[npcId] ?? 0) + affinityGain));
    const nextAffinities = { ...baseAffinities, [npcId]: nextScore };
    const completed = s.completedQuests || [];
    return {
      money: s.money + bonusMoney,
      reputation: s.reputation + bonusReputation,
      npcAffinities: nextAffinities,
      completedQuests: completed.includes(questId) ? completed : [...completed, questId],
      unlockedLore: collectUnlockedLore(nextAffinities, s.unlockedLore || []),
    };
  });
}

export function dismissChapterCutscene() {
  setState(
    (s) => {
      const activeId = s.pendingChapterCutscene;
      const seen = s.seenChapters || [];
      const nextSeen = activeId && !seen.includes(activeId) ? [...seen, activeId] : seen;
      return {
        seenChapters: nextSeen,
        pendingChapterCutscene: null,
        replayingChapterId: null,
      };
    },
    { skipAutoSave: false, skipStageAutoCheck: true }
  );
}

export function openStoryChapter(chapterId) {
  const s = getState();
  const id = Number(chapterId);
  if (!CHAPTER_MAP[id] || id > s.storeTier) return false;
  setState({ replayingChapterId: id }, { skipAutoSave: true, skipStageAutoCheck: true });
  return true;
}

export function closeStoryReplay() {
  setState({ replayingChapterId: null }, { skipAutoSave: true, skipStageAutoCheck: true });
}

export function computeEndOfDayProfit({ revenue = 0, tips = 0, loyalBonus = 0, cogs = 0 } = {}) {
  const totalRevenue = Math.max(0, Number(revenue) || 0);
  const totalTips = Math.max(0, Number(tips) || 0) + Math.max(0, Number(loyalBonus) || 0);
  const soldCogs = Math.max(0, Number(cogs) || 0);
  return {
    revenue: totalRevenue,
    tips: totalTips,
    cogs: soldCogs,
    netProfit: totalRevenue + totalTips - soldCogs,
  };
}

export function finishShopDay(stats) {
  const s = getState();
  const stolenItems = stats.stolenItems || [];
  const shrinkageItemId = stolenItems[0]?.itemId ?? null;
  const shrinkageLoss = stolenItems.reduce((sum, entry) => sum + entry.loss, 0);
  const huAffinity = s.npcAffinities?.hu_ge ?? 0;
  const wageRate = huAffinity >= 60 ? SECURITY_DISCOUNT_WAGE : SECURITY_DAILY_WAGE;
  const securityWage = s.storeTier >= 2 && s.securityHired ? wageRate : 0;

  const walkaways = Math.max(
    0,
    Number(stats.walkaways ?? Math.max(0, (stats.customersTotal || 0) - (stats.customersServed || 0)))
  );
  const zhangAffinity = s.npcAffinities?.zhang_shu ?? 0;
  const rawRep = Math.max(0, (stats.reputationEarned || 0) - walkaways * 2);
  const finalRepGain = zhangAffinity >= 60 ? Math.round(rawRep * 1.1) : rawRep;

  // Strict COGS-on-sold-goods profit formula: Lãi = Doanh thu + Tip - Giá vốn hàng đã bán
  // Unsold shelf inventory carries over intact; walkaways forfeit revenue & minor rep only (zero cash penalty)
  const pnl = computeEndOfDayProfit({
    revenue: stats.revenue,
    tips: stats.tips,
    loyalBonus: stats.loyalBonus,
    cogs: stats.cogs,
  });
  const totalCashIn = pnl.revenue + pnl.tips;

  const oosPenalty = (stats.outOfStockCount || 0) * 0.05;
  const accuracyBoost =
    stats.cashierTotal > 0 ? (stats.cashierCorrect / stats.cashierTotal) * 0.15 : 0.05;
  const nextRating = Number(
    Math.max(3.0, Math.min(5.0, s.storeRating + accuracyBoost - oosPenalty)).toFixed(1)
  );

  const scratchReward =
    Math.random() < 0.65
      ? {
          type: 'money',
          amount: 50,
          labelHanzi: '現金紅包 +NT$50',
          labelVi: 'Lì xì tiền mặt +NT$50',
        }
      : {
          type: 'reputation',
          amount: 20,
          labelHanzi: '人氣口碑 +20 聲望',
          labelVi: 'Uy tín cửa hàng +20',
        };

  const leftoverItemIds = Object.entries(s.inventory || {})
    .filter(([, qty]) => qty > 0)
    .map(([id]) => id);

  const report = {
    day: s.day,
    revenue: pnl.revenue,
    tips: pnl.tips,
    loyalBonus: 0,
    loyalSatisfied: stats.loyalSatisfied ?? 0,
    loyalTotal: stats.loyalTotal ?? 0,
    cogs: pnl.cogs,
    walkaways,
    shrinkageItemId,
    shrinkageLoss,
    securityWage,
    thievesStopped: stats.thievesStopped || 0,
    stolenCount: stolenItems.length,
    netProfit: pnl.netProfit,
    leftoverItemIds,
    customersServed: stats.customersServed || 0,
    customersTotal: stats.customersTotal || 0,
    outOfStockCount: stats.outOfStockCount || 0,
    cashierCorrect: stats.cashierCorrect || 0,
    cashierTotal: stats.cashierTotal || 0,
    reputationEarned: finalRepGain,
    newWordsLearnedIds: [...s.todayNewItems],
    salesByItem: stats.salesByItem || {},
    scratchReward,
    scratchClaimed: false,
  };

  setState({
    money: Math.max(0, s.money + totalCashIn - securityWage),
    reputation: s.reputation + finalRepGain,
    storeRating: nextRating,
    todayReport: report,
    shopOpenCompletedToday: true,
    dayPhase: s.timeMode === 'auto' ? toLightingDayPhase(getTimePhaseFromDate(getRealNow())) : 'night',
    currentScreen: 'ledger',
  });

  // Notify optional non-blocking day-end listeners (e.g., silent Cloud Save Sync)
  for (const fn of dayEndListeners) {
    try {
      fn(getState());
    } catch {
      // Never block end-of-day ledger on side-effect failure
    }
  }
}

export function claimScratchReward() {
  setState((s) => {
    if (!s.todayReport || s.todayReport.scratchClaimed) return null;
    const reward = s.todayReport.scratchReward;
    return {
      money: reward.type === 'money' ? s.money + reward.amount : s.money,
      reputation: reward.type === 'reputation' ? s.reputation + reward.amount : s.reputation,
      todayReport: { ...s.todayReport, scratchClaimed: true },
    };
  });
}

export function startNextDay() {
  // Safety net: settle any completed quests / Fortune Chest before rolling over the day
  recordQuestEvent({});
  setState((s) => {
    const nextDay = s.day + 1;
    const nextEvent = pickDailyEventForContext(
      s.unlockedCategories,
      nextDay,
      s.currentChapter ?? s.storeTier,
      s.activeDailyEventId
    );
    const unlockedSet = new Set(s.unlockedCategories || ['fruits', 'drinks']);
    const unlearnedCount = VOCABULARY.filter(
      (v) => unlockedSet.has(v.category) && !s.learnedWords?.[v.id]
    ).length;
    const passiveIncome = Math.max(0, Number(s.tocflStats?.passiveExportIncomeDaily ?? 0));
    const leftoverIds = Object.entries(s.inventory || {})
      .filter(([, qty]) => qty > 0)
      .map(([id]) => id);
    return {
      day: nextDay,
      money: s.money + passiveIncome,
      yesterdaySales: s.todayReport?.salesByItem ?? s.yesterdaySales,
      yesterdayLeftoverIds: leftoverIds,
      examTakenToday: false,
      hasRestockedToday: false,
      shopOpenCompletedToday: false,
      todayNewItems: [],
      todayReport: null,
      activeDailyEventId: nextEvent.id,
      completedNewsQuizIds: [],
      newsReadToday: false,
      morningBriefingSeenToday: false,
      dayPhase: s.timeMode === 'auto' ? toLightingDayPhase(getTimePhaseFromDate(getRealNow())) : 'morning',
      activeThemeId: getSeasonThemeForDay(nextDay),
      currentScreen: 'street',
      dailyQuests: generateDailyQuests(nextDay, { unlearnedCount }),
      chestClaimedToday: false,
      cashierStreakCounter: 0,
    };
  });
}

export function upgradeStore() {
  const s = getState();
  const elig = checkStageEligibility(s);
  if (!elig.canUpgrade || !elig.nextStage) return false;
  const next = elig.nextStage;
  const seen = s.seenChapters || [];
  setState(
    {
      storeTier: next.stage,
      currentChapter: next.stage,
      money: s.money + (next.milestoneBonus?.money ?? 0),
      reputation: s.reputation + (next.milestoneBonus?.reputation ?? 0),
      storeRating: Math.min(5.0, Number((s.storeRating + 0.1).toFixed(1))),
      pendingChapterCutscene: seen.includes(next.stage) ? s.pendingChapterCutscene : next.stage,
    },
    { skipAutoSave: false, skipStageAutoCheck: true }
  );
  return true;
}
