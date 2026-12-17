import { escapeHtml, formatNTD } from './core/format.js';
import { refreshLiveNews } from './core/liveNews.js';
import { soundEngine } from './core/soundEngine.js';
import { applyTypographyToDom, initTypographyObserver } from './core/typography.js';
import {
  completeDay0,
  getState,
  hydrateFromLocalDb,
  markNewspaperRead,
  resumeAutoSaveAfterReset,
  setDayPhase,
  setLiveNews,
  setProficiencyLevel,
  subscribeQuestRewards,
  subscribeState,
} from './core/state.js';
import {
  applyTimePhaseToDocument,
  formatRealClockHHMM,
  getRealNow,
  getTimePhaseFromDate,
  syncInternetTime,
  toLightingDayPhase,
} from './core/timeSync.js';
import { applySeasonalTheme, DEFAULT_THEME_ID, onThemeChange } from './themes/themeRegistry.js';
import { renderFutuDrawer, resetFutuDrawerSession } from './ui/futuDrawerView.js';
import { renderHud } from './ui/hudView.js';
import { renderLedgerScreen } from './ui/ledgerView.js';
import { renderMarketScreen, resetMarketViewSession } from './ui/marketView.js';

// Lazy-loaded view modules (Day 0 bootcamp + Stage 7 Livestream + Stage 8 B2B) to keep initial JS chunk < 500 kB
let day0Mod = null;
let day0ModPromise = null;
let livestreamMod = null;
let livestreamModPromise = null;
let b2bMod = null;
let b2bModPromise = null;

function ensureDay0Mod() {
  if (day0Mod) return Promise.resolve(day0Mod);
  if (!day0ModPromise) {
    day0ModPromise = import('./ui/day0View.js')
      .then((m) => {
        day0Mod = m;
        return m;
      })
      .catch((err) => {
        day0ModPromise = null;
        console.warn('[Day0] Lazy chunk load failed, proceeding directly to Day 1:', err);
        return null;
      });
  }
  return day0ModPromise;
}

function ensureLivestreamMod() {
  if (livestreamMod) return Promise.resolve(livestreamMod);
  if (!livestreamModPromise) {
    livestreamModPromise = import('./ui/livestreamView.js')
      .then((m) => {
        livestreamMod = m;
        return m;
      })
      .catch(() => {
        livestreamModPromise = null;
        return null;
      });
  }
  return livestreamModPromise;
}

function ensureB2bMod() {
  if (b2bMod) return Promise.resolve(b2bMod);
  if (!b2bModPromise) {
    b2bModPromise = import('./ui/b2bContractView.js')
      .then((m) => {
        b2bMod = m;
        return m;
      })
      .catch(() => {
        b2bModPromise = null;
        return null;
      });
  }
  return b2bModPromise;
}
import {
  clearActiveModalKey,
  renderModals,
  resetModalTransientState,
  syncOpenModalSaveStatus,
  syncOpenNewspaperModal,
} from './ui/modalsView.js';
import { renderShopScreen, resetShopSession, stopShopTimers } from './ui/shopView.js';
import {
  renderChronicleArchiveModal,
  renderRoadmapModal,
  renderStoryCutsceneModal,
  resetStoryViewSession,
} from './ui/storyCutsceneView.js';
import {
  clearStreetExamState,
  renderLicenseScreen,
  renderPetShopScreen,
  renderStreetScreen,
  renderTeaHouseScreen,
  stopStreetPhysicsLoop,
} from './ui/streetView.js';
import { renderLuckyRabbitSvg } from './ui/svgArt.js';

const hudEl = document.getElementById('app-hud');
const viewportEl = document.getElementById('street-viewport');
const modalEl = document.getElementById('modal-root');
const futuDrawerEl = document.getElementById('futu-drawer-root');

const ui = {
  welcomeOpen: false,
  creatorOpen: false,
  proficiencyOpen: false,
  day0Open: false,
  questsOpen: false,
  notebookOpen: false,
  npcOpen: false,
  briefingOpen: false,
  newspaperOpen: false,
  settingsOpen: false,
  howToPlayOpen: false,
  roadmapOpen: false,
  archiveOpen: false,
  futuDrawerOpen: false,
  futuCoach: null,
  newsLoading: false,
  autoPaused: false,
};

const shownCoachKeys = new Set();

let lastRenderedDayForNews = -1;
let lastAppliedThemeId = '';
let didInitWelcome = false;
let isApplyingThemeFromRender = false;

function isAnyModalBlockingShop() {
  const s = getState();
  return (
    ui.autoPaused ||
    ui.welcomeOpen ||
    ui.creatorOpen ||
    ui.proficiencyOpen ||
    ui.day0Open ||
    ui.questsOpen ||
    ui.notebookOpen ||
    ui.npcOpen ||
    ui.briefingOpen ||
    ui.newspaperOpen ||
    ui.settingsOpen ||
    ui.howToPlayOpen ||
    ui.roadmapOpen ||
    ui.archiveOpen ||
    ui.futuDrawerOpen ||
    Boolean(ui.futuCoach) ||
    Boolean(s.pendingChapterCutscene) ||
    Boolean(s.replayingChapterId)
  );
}

async function loadNews(forceRefresh = false) {
  ui.newsLoading = true;
  if (ui.newspaperOpen) {
    if (!syncOpenNewspaperModal(modalEl, ui, getState())) {
      renderAll();
    }
  }
  try {
    const bundle = await refreshLiveNews({ forceRefresh });
    setLiveNews(bundle);
  } finally {
    ui.newsLoading = false;
    if (ui.newspaperOpen) {
      if (!syncOpenNewspaperModal(modalEl, ui, getState())) {
        renderAll();
      }
    }
  }
}

function openNewspaperWithLiveRefresh() {
  ui.newspaperOpen = true;
  ui.newsLoading = true;
  markNewspaperRead();
  renderAll();
  void loadNews(true);
}

const modalActions = {
  onResumePause: () => {
    ui.autoPaused = false;
    soundEngine.resumeBGM();
    soundEngine.playSfx('open');
    renderAll();
  },
  onPlayNow: () => {
    resumeAutoSaveAfterReset();
    ui.welcomeOpen = false;
    const s = getState();
    if (!s.hasCreatedCharacter || (s.day === 1 && !s.hasReceivedStartupGrant)) {
      ui.creatorOpen = true;
    }
    renderAll();
  },
  onContinueSave: () => {
    resumeAutoSaveAfterReset();
    ui.welcomeOpen = false;
    renderAll();
  },
  onCreatorDone: () => {
    ui.creatorOpen = false;
    const s = getState();
    if (!s.hasAnsweredProficiencyCheck) {
      ui.proficiencyOpen = true;
    } else if (!s.hasCompletedDay0) {
      day0Mod?.resetDay0Session();
      ui.day0Open = true;
    }
    renderAll();
  },
  onProficiencyPicked: (level) => {
    // Close proficiency modal BEFORE setState() so synchronous subscribeState renders never reopen it
    ui.proficiencyOpen = false;
    const shouldEnterDay0 = !getState().hasCompletedDay0 && (level === 'beginner' || level === 'basic');
    if (shouldEnterDay0) {
      day0Mod?.resetDay0Session();
      ui.day0Open = true;
    }
    setProficiencyLevel(level);
    if (!shouldEnterDay0 && !getState().hasCompletedDay0) {
      completeDay0(false);
    }
    renderAll();
  },
  onDismissFutuCoach: () => {
    ui.futuCoach = null;
    renderAll();
  },
  openDay0: () => {
    resumeAutoSaveAfterReset();
    day0Mod?.resetDay0Session();
    ui.welcomeOpen = false;
    ui.settingsOpen = false;
    ui.day0Open = true;
    renderAll();
  },
  onDay0Finished: () => {
    ui.day0Open = false;
    renderAll();
  },
  closeAllModals: () => {
    ui.questsOpen = false;
    ui.notebookOpen = false;
    ui.npcOpen = false;
    ui.briefingOpen = false;
    ui.newspaperOpen = false;
    ui.settingsOpen = false;
    ui.howToPlayOpen = false;
    ui.roadmapOpen = false;
    ui.archiveOpen = false;
    renderAll();
  },
  openRoadmap: () => {
    ui.settingsOpen = false;
    ui.archiveOpen = false;
    ui.roadmapOpen = true;
    renderAll();
  },
  openArchive: () => {
    ui.settingsOpen = false;
    ui.roadmapOpen = false;
    ui.archiveOpen = true;
    renderAll();
  },
  openBriefing: () => {
    ui.settingsOpen = false;
    ui.briefingOpen = true;
    renderAll();
  },
  openHowToPlay: () => {
    ui.settingsOpen = false;
    ui.howToPlayOpen = true;
    renderAll();
  },
  openCreator: () => {
    ui.settingsOpen = false;
    ui.creatorOpen = true;
    renderAll();
  },
  onRefreshNews: () => {
    void loadNews(true);
  },
  onAfterReset: () => {
    resetShopSession();
    resetMarketViewSession();
    livestreamMod?.resetLivestreamSession();
    b2bMod?.resetB2bSession();
    day0Mod?.resetDay0Session();
    resetStoryViewSession();
    clearStreetExamState();
    resetModalTransientState();
    resetFutuDrawerSession();
    ui.settingsOpen = false;
    ui.proficiencyOpen = false;
    ui.day0Open = false;
    ui.futuDrawerOpen = false;
    ui.futuCoach = null;
    shownCoachKeys.clear();
    ui.welcomeOpen = true;
    applySeasonalTheme(DEFAULT_THEME_ID);
    lastAppliedThemeId = DEFAULT_THEME_ID;
    renderAll();
  },
};

const hudCallbacks = {
  onOpenDay0: () => {
    day0Mod?.resetDay0Session();
    ui.day0Open = true;
    renderAll();
  },
  onOpenBriefing: () => {
    ui.briefingOpen = true;
    renderAll();
  },
  onOpenNewspaper: () => {
    openNewspaperWithLiveRefresh();
  },
  onOpenRoadmap: () => {
    ui.archiveOpen = false;
    ui.roadmapOpen = true;
    renderAll();
  },
  onOpenArchive: () => {
    ui.roadmapOpen = false;
    ui.archiveOpen = true;
    renderAll();
  },
  onOpenQuests: () => {
    ui.questsOpen = true;
    renderAll();
  },
  onOpenFutu: () => {
    ui.futuDrawerOpen = !ui.futuDrawerOpen;
    renderAll();
  },
  onOpenNotebook: () => {
    ui.notebookOpen = true;
    renderAll();
  },
  onOpenNpc: () => {
    ui.npcOpen = true;
    renderAll();
  },
  onOpenSettings: () => {
    ui.settingsOpen = true;
    renderAll();
  },
};

const streetCallbacks = {
  onOpenDay0: () => {
    day0Mod?.resetDay0Session();
    ui.day0Open = true;
    renderAll();
  },
  onOpenBriefing: () => {
    ui.briefingOpen = true;
    renderAll();
  },
  onOpenNewspaper: () => {
    openNewspaperWithLiveRefresh();
  },
};

function renderAll() {
  const s = getState();

  // Keep SoundEngine synchronized with store
  soundEngine.configure({
    bgmVolume: s.bgmVolume,
    sfxVolume: s.sfxVolume,
    voiceVolume: s.voiceVolume,
    muted: !s.soundEnabled,
    vibrationEnabled: s.vibrationEnabled,
  });

  if (!s.dbHydrated) {
    if (hudEl) hudEl.innerHTML = '';
    if (viewportEl) {
      viewportEl.innerHTML = `
        <div class="page-shell" style="min-height:70vh;display:flex;align-items:center;justify-content:center;">
          <div class="retro-card" style="padding:32px;text-align:center;">
            ${renderLuckyRabbitSvg({ mood: 'reading', size: 'md', showBubble: true, bubbleText: '載入中...' })}
            <div class="font-signboard" style="font-size:20px;font-weight:900;margin-top:8px;">台灣雜貨店大亨</div>
            <div style="font-size:12px;margin-top:4px;">Đang đồng bộ dữ liệu tiệm tạp hoá từ ổ cứng (local_db)...</div>
          </div>
        </div>
      `;
    }
    if (modalEl) modalEl.innerHTML = '';
    return;
  }

  // Sync theme & day-phase sky once hydrated or when changed in DB
  const targetThemeId = s.activeThemeId || DEFAULT_THEME_ID;
  if (lastAppliedThemeId !== targetThemeId) {
    lastAppliedThemeId = targetThemeId;
    isApplyingThemeFromRender = true;
    try {
      applySeasonalTheme(targetThemeId);
    } finally {
      isApplyingThemeFromRender = false;
    }
  }
  applyTimePhaseToDocument(s.dayPhase || 'morning');

  // Decide Welcome visibility on initial DB hydration
  if (!didInitWelcome) {
    didInitWelcome = true;
    if (!s.hasCreatedCharacter) {
      ui.welcomeOpen = true;
    }
  }

  // Auto-load live Taiwan news on Day change
  if (lastRenderedDayForNews !== s.day) {
    lastRenderedDayForNews = s.day;
    void loadNews(false);
  }

  // Auto-trigger 08:30 AM Morning Briefing on Day 2+
  if (
    !ui.welcomeOpen &&
    !ui.creatorOpen &&
    !ui.proficiencyOpen &&
    !ui.day0Open &&
    !(s.day === 1 && !s.hasReceivedStartupGrant) &&
    !s.morningBriefingSeenToday &&
    !s.pendingChapterCutscene &&
    (s.currentScreen === 'street' || s.currentScreen === 'wholesale') &&
    !ui.briefingOpen
  ) {
    ui.briefingOpen = true;
  }

  // Contextual Phúc Thỏ coaching popups at natural non-intrusive checkpoints
  const isGrantBlocking =
    s.day === 1 && s.hasCreatedCharacter && !s.hasReceivedStartupGrant && s.currentScreen === 'street';
  if (!isAnyModalBlockingShop() && !isGrantBlocking && s.hasReceivedStartupGrant) {
    const totalStock = Object.values(s.inventory || {}).reduce((acc, n) => acc + (n > 0 ? n : 0), 0);
    if (s.currentScreen === 'wholesale' && s.day >= 2 && totalStock >= 12 && !s.hasRestockedToday) {
      const k = `market_stock_${s.day}`;
      if (!shownCoachKeys.has(k)) {
        shownCoachKeys.add(k);
        ui.futuCoach = {
          titleHanzi: '福兔小提醒 · Nhập hàng thông minh',
          bubbleText: '慢慢進貨！',
          mood: 'happy',
          messageVi:
            'Kho còn nhiều hàng cũ khách hay hỏi lắm. Hôm nay nhập ít món mới thôi (tối đa 5 món), bán chắc tay hàng cũ đã!',
        };
      }
    } else if (
      (s.currentScreen === 'street' || s.currentScreen === 'wholesale') &&
      s.money < 250 &&
      totalStock < 6 &&
      !s.hasRestockedToday
    ) {
      const k = `low_cash_${s.day}`;
      if (!shownCoachKeys.has(k)) {
        shownCoachKeys.add(k);
        ui.futuCoach = {
          titleHanzi: '福兔小提醒 · Xoay vòng vốn NT$',
          bubbleText: '加油加油！',
          mood: 'cheering',
          messageVi:
            'Vốn đang hơi mỏng một chút nè! Ưu tiên nhập hàng giá mềm hoặc hàng xả kho -30% 清倉 để xoay vòng vốn nhanh nha!',
        };
      }
    } else if (s.currentScreen === 'ledger' && (s.todayReport?.leftoverItemIds?.length || 0) > 0) {
      const k = `ledger_tip_${s.day}`;
      if (!shownCoachKeys.has(k)) {
        shownCoachKeys.add(k);
        ui.futuCoach = {
          titleHanzi: '福兔報喜 · Mẹo sổ cuối ngày',
          bubbleText: '辛苦了！',
          mood: 'cheering',
          messageVi:
            'Hàng còn trên kệ được giữ nguyên cho ngày mai, không bị trừ lỗ đâu! Ngày mai ghé 批發市場 còn có giá 昨日清倉 -30% nữa đó!',
        };
      }
    } else if (s.currentScreen === 'street' && (s.dailyStreak ?? 0) >= 2) {
      const k = `streak_${s.day}`;
      if (!shownCoachKeys.has(k)) {
        shownCoachKeys.add(k);
        ui.futuCoach = {
          titleHanzi: '福兔大讚美 · Chuỗi ngày ấn tượng!',
          bubbleText: '太棒了！',
          mood: 'cheering',
          messageVi: `Giỏi quá đi! Bạn đã giữ chuỗi ${s.dailyStreak} ngày liên tiếp — nhớ mở 福兔開運寶箱 nhận thưởng mỗi ngày nha!`,
        };
      }
    }
  }

  if (hudEl) renderHud(hudEl, hudCallbacks);

  if (viewportEl) {
    if (s.currentScreen !== 'shop') stopShopTimers();
    if (s.currentScreen !== 'street') stopStreetPhysicsLoop();
    if (s.currentScreen !== 'livestream') livestreamMod?.stopLivestreamTimer();

    if (s.currentScreen === 'street') renderStreetScreen(viewportEl, streetCallbacks);
    else if (s.currentScreen === 'license') renderLicenseScreen(viewportEl);
    else if (s.currentScreen === 'teahouse') renderTeaHouseScreen(viewportEl);
    else if (s.currentScreen === 'petshop') renderPetShopScreen(viewportEl);
    else if (s.currentScreen === 'wholesale') renderMarketScreen(viewportEl);
    else if (s.currentScreen === 'livestream') {
      if (livestreamMod) {
        livestreamMod.renderLivestreamScreen(viewportEl);
      } else {
        viewportEl.innerHTML = `<div class="interior-scroll-page"><div class="retro-card" style="padding:24px;margin:auto;">📺 載入直播間中...</div></div>`;
        void ensureLivestreamMod().then(() => {
          if (getState().currentScreen === 'livestream') renderAll();
        });
      }
    } else if (s.currentScreen === 'b2b') {
      if (b2bMod) {
        b2bMod.renderB2bContractScreen(viewportEl);
      } else {
        viewportEl.innerHTML = `<div class="interior-scroll-page"><div class="retro-card" style="padding:24px;margin:auto;">🌐 載入貿易總部中...</div></div>`;
        void ensureB2bMod().then(() => {
          if (getState().currentScreen === 'b2b') renderAll();
        });
      }
    } else if (s.currentScreen === 'shop') {
      renderShopScreen(viewportEl, {
        isModalPaused: isAnyModalBlockingShop,
        onOpenNewspaper: streetCallbacks.onOpenNewspaper,
      });
    } else if (s.currentScreen === 'ledger') renderLedgerScreen(viewportEl);
  }

  if (modalEl) {
    if (s.pendingChapterCutscene || s.replayingChapterId) {
      clearActiveModalKey();
      renderStoryCutsceneModal(modalEl, {
        onRenderAll: renderAll,
        onBackToArchive: () => {
          ui.roadmapOpen = false;
          ui.archiveOpen = true;
          renderAll();
        },
      });
    } else if (ui.roadmapOpen) {
      clearActiveModalKey();
      renderRoadmapModal(modalEl, {
        onClose: () => {
          ui.roadmapOpen = false;
          renderAll();
        },
        onOpenArchive: () => {
          ui.roadmapOpen = false;
          ui.archiveOpen = true;
          renderAll();
        },
      });
    } else if (ui.archiveOpen) {
      clearActiveModalKey();
      renderChronicleArchiveModal(modalEl, {
        onClose: () => {
          ui.archiveOpen = false;
          renderAll();
        },
        onOpenRoadmap: () => {
          ui.archiveOpen = false;
          ui.roadmapOpen = true;
          renderAll();
        },
      });
    } else if (ui.day0Open) {
      clearActiveModalKey();
      if (day0Mod) {
        day0Mod.renderDay0Modal(modalEl, { onComplete: modalActions.onDay0Finished });
      } else {
        modalEl.innerHTML = `
          <div class="modal-backdrop">
            <div class="retro-card modal-card" role="dialog" aria-modal="true" style="padding:26px;text-align:center;">
              ${renderLuckyRabbitSvg({ mood: 'happy', size: 'sm', showBubble: true, bubbleText: '準備中...' })}
              <div class="font-signboard" style="font-size:18px;margin-top:8px;">🎓 Đang mở bài Nhập môn (Ngày 0)...</div>
            </div>
          </div>
        `;
        void ensureDay0Mod().then((mod) => {
          if (!ui.day0Open) return;
          if (!mod) {
            completeDay0(false);
            ui.day0Open = false;
          }
          renderAll();
        });
      }
    } else {
      renderModals(modalEl, ui, modalActions);
    }
  }

  if (futuDrawerEl) {
    renderFutuDrawer(futuDrawerEl, ui, {
      onCloseFutu: () => {
        ui.futuDrawerOpen = false;
        renderAll();
      },
      onRefreshScreen: () => {
        renderAll();
      },
    });
  }

  // Apply saved Font Size Scale & Font Weight globally across all rendered DOM
  applyTypographyToDom(s.fontScale ?? 1.0, s.fontWeight ?? 800);
}

// Re-render live when state changes or seasonal theme changes
subscribeState((s, meta = {}) => {
  if (meta.saveStatusOnly) {
    // Patch save timestamp/status in-place without tearing down any active screen or modal
    syncOpenModalSaveStatus(modalEl, s);
    return;
  }
  if (meta.newsOnly) {
    // Patch open Newspaper modal in-place (preserves scrollTop & answered quizzes during live VnExpress refresh)
    if (ui.newspaperOpen && modalEl) {
      if (!syncOpenNewspaperModal(modalEl, ui, s)) {
        renderModals(modalEl, ui, modalActions);
      }
    }
    return;
  }
  if (meta.timePhaseTickOnly) {
    // No-jitter real-time transition: update root attributes & Settings pill in-place without full DOM teardown
    applyTimePhaseToDocument(s.dayPhase || 'morning');
    const stage = viewportEl?.querySelector('.fullscreen-street-stage');
    if (stage) stage.dataset.dayPhase = s.dayPhase || 'morning';
    if (ui.settingsOpen && modalEl) renderModals(modalEl, ui, modalActions);
    return;
  }
  if (meta.settingsOnly && ui.settingsOpen) {
    soundEngine.configure({
      bgmVolume: s.bgmVolume,
      sfxVolume: s.sfxVolume,
      voiceVolume: s.voiceVolume,
      muted: !s.soundEnabled,
      vibrationEnabled: s.vibrationEnabled,
    });
    if (modalEl) renderModals(modalEl, ui, modalActions);
    applyTypographyToDom(s.fontScale ?? 1.0, s.fontWeight ?? 800);
    return;
  }
  renderAll();
});
onThemeChange(() => {
  if (!isApplyingThemeFromRender && getState().dbHydrated) renderAll();
});

// Instant non-blocking toast + chime whenever a daily quest or 3/3 Fortune Chest auto-claims
function showQuestAutoClaimToasts(rewards) {
  if (typeof document === 'undefined' || !rewards?.length) return;
  let stack = document.getElementById('quest-auto-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'quest-auto-toast-stack';
    stack.className = 'quest-auto-toast-stack';
    document.body.appendChild(stack);
  }
  soundEngine.playSfx('coin');
  for (const r of rewards) {
    const item = document.createElement('div');
    item.className = `quest-auto-toast-item ${r.kind === 'chest' ? 'chest' : 'quest'}`;
    if (r.kind === 'chest') {
      item.innerHTML = `🎁 <strong>Đủ 3/3 nhiệm vụ!</strong> Tự động nhận Rương Phúc Thỏ: <strong>+${escapeHtml(formatNTD(r.money))}</strong> · <strong>+${r.rep} Uy tín</strong> · ${r.charm?.emoji || '🔔'} <span class="font-hanzi">${escapeHtml(r.charm?.hanzi || '')}</span>`;
    } else {
      item.innerHTML = `✅ <strong>Xong nhiệm vụ:</strong> <span class="font-hanzi">${escapeHtml(r.titleHanzi)}</span> · Tự động nhận <strong>+${escapeHtml(formatNTD(r.money))}</strong> &amp; <strong>+${r.rep} Uy tín</strong>`;
    }
    stack.appendChild(item);
    window.setTimeout(() => {
      item.classList.add('fade-out');
      window.setTimeout(() => item.remove(), 350);
    }, 4200);
  }
}

subscribeQuestRewards(showQuestAutoClaimToasts);

// Global scroll lock guard & preventScroll button focus (eliminates 100vw x 100dvh vertical jerk on click)
window.addEventListener(
  'scroll',
  () => {
    if (window.scrollX !== 0 || window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }
  },
  { passive: true }
);
// Desktop-only preventScroll focus guard (never intercept synthesized mousedown on iOS/touch devices!)
const isCoarseTouchDevice = () =>
  typeof window !== 'undefined' &&
  (Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) || 'ontouchstart' in window);

document.addEventListener(
  'mousedown',
  (e) => {
    if (isCoarseTouchDevice()) return;
    const targetEl = e.target instanceof Element ? e.target : e.target?.parentElement;
    const btn = targetEl?.closest('button');
    if (!btn || btn.hasAttribute('disabled')) return;
    e.preventDefault();
    try {
      btn.focus({ preventScroll: true });
    } catch {
      // ignore focus restrictions
    }
  },
  true
);

// Global Escape key handler to close dismissible modals cleanly (P2.2 Accessibility)
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (ui.futuDrawerOpen) {
    e.preventDefault();
    soundEngine.playSfx('close');
    ui.futuDrawerOpen = false;
    renderAll();
    return;
  }
  const hasDismissibleModal =
    ui.settingsOpen ||
    ui.notebookOpen ||
    ui.questsOpen ||
    ui.newspaperOpen ||
    ui.roadmapOpen ||
    ui.archiveOpen ||
    ui.npcOpen ||
    ui.howToPlayOpen ||
    ui.briefingOpen;
  if (!hasDismissibleModal) return;
  e.preventDefault();
  soundEngine.playSfx('close');
  modalActions.closeAllModals();
});

// Global mobile AudioContext + zh-TW SpeechSynthesis unlock + tactile click SFX on buttons
soundEngine.initMobileAudioUnlock();
window.addEventListener('keydown', (e) => soundEngine.unlockAndStartBGM(e), { once: true });
document.addEventListener(
  'click',
  (e) => {
    try {
      soundEngine.unlockMobileAudio(e);
      soundEngine.unlockAndStartBGM(e);
      const targetEl = e.target instanceof Element ? e.target : e.target?.parentElement;
      const btn = targetEl?.closest('button');
      if (!btn || btn.hasAttribute('disabled')) return;
      soundEngine.playSfx('click');
    } catch {
      // Never abort click propagation if mobile Web Audio is restricted
    }
  },
  true
);

// Mobile virtual keyboard positioning guard using window.visualViewport
if (typeof window !== 'undefined' && window.visualViewport) {
  const syncVisualViewport = () => {
    const vv = window.visualViewport;
    if (!vv) return;
    const keyboardDelta = Math.max(0, Math.round(window.innerHeight - vv.height));
    document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    document.documentElement.style.setProperty('--keyboard-offset', `${keyboardDelta}px`);
    document.documentElement.classList.toggle('mobile-keyboard-open', keyboardDelta > 110);
  };
  window.visualViewport.addEventListener('resize', syncVisualViewport);
  window.visualViewport.addEventListener('scroll', syncVisualViewport);
  syncVisualViewport();
}

function syncAutoTimePhaseTick() {
  const clockSpan = modalEl?.querySelector('#set-time-auto-clock');
  if (clockSpan) {
    clockSpan.textContent = formatRealClockHHMM(getRealNow());
  }
  const s = getState();
  if (s.timeMode !== 'auto') return;
  const realTimePhase = getTimePhaseFromDate(getRealNow());
  const nextLighting = toLightingDayPhase(realTimePhase);
  if (s.dayPhase !== nextLighting) {
    applyTimePhaseToDocument(realTimePhase);
    setDayPhase(nextLighting, { manual: false, skipAutoSave: true, timePhaseTickOnly: true });
  }
}

// Auto-Pause when tab hidden; refresh real-time clock phase when returning to tab
document.addEventListener('visibilitychange', () => {
  if (document.hidden && getState().dbHydrated) {
    ui.autoPaused = true;
    soundEngine.pauseBGM();
    renderAll();
  } else if (!document.hidden) {
    syncAutoTimePhaseTick();
  }
});

// Immediate pre-render real-world time evaluation (zero daytime flash when opening at night!)
const initialTimePhase = getTimePhaseFromDate(new Date());
applyTimePhaseToDocument(initialTimePhase);
setDayPhase(toLightingDayPhase(initialTimePhase), { manual: false, skipAutoSave: true });

// Boot application: apply default Christmas theme immediately, render loading, hydrate DB
initTypographyObserver();
applySeasonalTheme(DEFAULT_THEME_ID);
renderAll();
void hydrateFromLocalDb();

// Non-blocking Internet clock sync + 60-second automatic real-time transition ticker
void syncInternetTime({ timeoutMs: 2500 }).then(() => {
  syncAutoTimePhaseTick();
});
window.setInterval(syncAutoTimePhaseTick, 60_000);
