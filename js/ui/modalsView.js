import {
  ACCESSORY_OPTIONS,
  APRON_OPTIONS,
  FABRIC_COLORS,
  GENDER_OPTIONS,
  getAvatarTagLabels,
  HAIR_COLORS,
  HAIRSTYLE_OPTIONS,
  OUTFIT_OPTIONS,
  randomizePlayerAvatar,
  SKIN_TONES,
} from '../data/avatarOptions.js';
import { CATEGORIES, CATEGORY_MAP } from '../data/categories.js';
import {
  CHAPTER_MAP,
  CORE_NPCS,
  DAILY_EVENT_MAP,
  DAILY_EVENTS,
  getTocflLevelMetaForCount,
  getTotalTocflVocabBreakdown,
} from '../data/narrative.js';
import { SEASONAL_LUCKY_CHARMS } from '../data/quests.js';
import { VOCAB_MAP } from '../data/vocabulary.js';
import {
  generateSyncCode,
  getAutoSyncOnDayEnd,
  getLastCloudSyncAt,
  getLinkedSyncCode,
  isValidSyncCode,
  normalizeSyncCode,
  peekCloudSave,
  pushCloudSave,
  setAutoSyncOnDayEnd,
  setLastCloudSyncAt,
  setLinkedSyncCode,
} from '../core/cloudSync.js';
import { escapeHtml, formatNTD } from '../core/format.js';
import { clearUserGeminiKey, getUserGeminiKey, setUserGeminiKey } from '../core/futuAgent.js';
import { exportSaveJson, getIsCloudStaticMode, validateSaveJson } from '../core/localDb.js';
import { soundEngine } from '../core/soundEngine.js';
import { applyTypographyPreview, applyTypographyToDom, getFontWeightLabel } from '../core/typography.js';
import {
  claimFortuneChest,
  claimNewsQuizReward,
  claimStartupGrant,
  dismissChapterCutscene,
  dismissMorningBriefing,
  getState,
  hardResetGame,
  importSaveDatabase,
  savePlayerAvatar,
  setActiveTheme,
  setBgmVolume,
  setCustomShopName,
  setDayPhase,
  setFontScale,
  setFontWeight,
  setGameSpeed,
  setPhoneticMode,
  setProficiencyLevel,
  setScreen,
  setSfxVolume,
  setTimeMode,
  setVoiceVolume,
  toggleSound,
  toggleTranslation,
  toggleVibration,
  toggleZhuyin,
} from '../core/state.js';
import { applySeasonalTheme, DAY_PHASES, THEMES } from '../themes/themeRegistry.js';
import { formatRealClockHHMM, getRealNow } from '../core/timeSync.js';
import { renderItemIconSvg } from './itemIcons.js';
import { renderCustomerSvg, renderLuckyRabbitSvg, renderPlayerAvatarSvg } from './svgArt.js';

let creatorDraft = null;
let creatorTab = 'appearance';
let creatorActiveVocab = HAIRSTYLE_OPTIONS[5];
let notebookCat = 'all';
let howToIdx = 0;
let renaming = false;
let confirmReset = false;
let noSaveNotice = false;
let newsShowPy = true;
let newsShowVi = true;
let newsQuizPicked = {};
let chestJustOpened = false;
let currentOpenModalKey = '';
let draggingSliderId = null;
let saveIoFeedback = null;
let byokFeedback = null;
let cloudSyncFeedback = null;
let cloudSyncBusy = false;
let pendingCloudPull = null;

export function clearActiveModalKey() {
  currentOpenModalKey = '';
  draggingSliderId = null;
  byokFeedback = null;
  cloudSyncFeedback = null;
  cloudSyncBusy = false;
  pendingCloudPull = null;
}

export function resetModalTransientState() {
  creatorDraft = null;
  creatorTab = 'appearance';
  confirmReset = false;
  renaming = false;
  noSaveNotice = false;
  chestJustOpened = false;
  currentOpenModalKey = '';
  draggingSliderId = null;
  byokFeedback = null;
  cloudSyncFeedback = null;
  cloudSyncBusy = false;
  pendingCloudPull = null;
}

export function syncOpenModalSaveStatus(container, s = getState()) {
  if (!container) return;
  const statusEl = container.querySelector('#set-save-status-text');
  if (statusEl) {
    statusEl.textContent = `💾 ${
      s.saveSource === 'indexeddb' || getIsCloudStaticMode()
        ? 'Cloud Static · Tự động lưu vào IndexedDB + localStorage'
        : 'Đã tự động lưu vào ổ cứng (local_db/jinlu_database.json)'
    }`;
  }
  const timeEl = container.querySelector('#set-save-time-text');
  if (timeEl) {
    timeEl.textContent = s.lastSavedAt
      ? `Cập nhật lúc: ${new Date(s.lastSavedAt).toLocaleTimeString('vi-VN')}`
      : 'Sẵn sàng tự động đồng bộ mỗi thay đổi';
  }
  const ioEl = container.querySelector('#set-save-io-feedback');
  if (ioEl) {
    if (saveIoFeedback) {
      ioEl.style.display = 'block';
      ioEl.style.color = saveIoFeedback.ok ? 'var(--accent-jade)' : 'var(--accent-main)';
      ioEl.textContent = saveIoFeedback.text;
    } else {
      ioEl.style.display = 'none';
      ioEl.textContent = '';
    }
  }
}

function renderNewsStatusText(bundle, newsLoading) {
  if (newsLoading) {
    return '🔄 Đang cập nhật tin mới từ VnExpress...';
  }
  if (bundle?.mode && bundle.mode !== 'offline-fallback') {
    return '🟢 LIVE · Cập nhật từ VnExpress Việt Nam';
  }
  return '📦 Bản tin dự phòng · VnExpress Việt Nam';
}

function renderNewsArticlesListHtml(s) {
  const bundle = s.liveNews;
  const articles = bundle?.articles || [];
  if (articles.length === 0) {
    return `<div style="text-align:center;padding:24px;">🔄 Đang tải tin mới từ VnExpress Việt Nam...</div>`;
  }
  return articles
    .map((art) => {
      const claimed = (s.completedNewsQuizIds || []).includes(art.id);
      const picked = newsQuizPicked[art.id];
      const catId = art.demandCategoryId || art.boostedCategory;
      const cat = CATEGORY_MAP[catId];
      const viLine = art.title_vi
        ? `[VnExpress] ${art.title_vi} — Gợi ý nhập thêm nhóm ${cat?.meaning_vi || 'Bánh kẹo'}.`
        : art.meaning_vi;
      return `
        <div class="retro-card-sm stack-sm" style="padding:14px;background:#FFFDF7;">
          <div class="flex-row-between">
            <span class="badge-pill" style="background:${cat?.bgTint || '#FEF3C7'};color:${cat?.accentColor || '#3B2313'};">Nhu cầu tăng: ${cat?.hanzi || catId} (${escapeHtml(cat?.meaning_vi || '')})</span>
            <button type="button" data-speak-word="${escapeHtml(art.headlineHanzi + '。' + art.bodyHanzi)}" class="btn-3d btn-gold" style="padding:4px 10px;font-size:11px;">🔊 Nghe bản tin</button>
          </div>
          <div class="font-hanzi" style="font-size:18px;font-weight:900;">${escapeHtml(art.headlineHanzi)}</div>
          ${newsShowPy ? `<div style="font-size:11.5px;font-weight:700;color:var(--accent-jade);">${escapeHtml(art.headlinePinyin)}${s.showZhuyin ? ` · ${escapeHtml(art.headlineZhuyin)}` : ''}</div>` : ''}
          <div class="font-hanzi" style="font-size:14px;">${escapeHtml(art.bodyHanzi)}</div>
          ${newsShowVi ? `<div style="font-size:12.5px;color:var(--wood-primary);font-weight:700;">VN ${escapeHtml(viLine)}</div>` : ''}
          <div class="retro-card-sm stack-sm" style="padding:10px;background:var(--panel-bg-alt);">
            <div style="font-size:12px;font-weight:900;">📝 讀理解 (+NT$50 &amp; +15 Uy tín): <span class="font-hanzi">${escapeHtml(art.comprehensionQuestion.questionHanzi)}</span></div>
            <div class="hud-group">
              ${art.comprehensionQuestion.options
                .map((o) => {
                  const isCorr = o.id === art.comprehensionQuestion.correctOptionId;
                  const isP = picked === o.id;
                  return `<button type="button" data-news-quiz="${art.id}:${o.id}" ${claimed ? 'disabled' : ''} class="btn-3d" style="padding:6px 10px;font-size:12px;background:${claimed && isCorr ? '#E6F4EE' : isP && !isCorr ? '#FCECEB' : '#FFFDF7'};">${escapeHtml(o.hanzi)}</button>`;
                })
                .join('')}
            </div>
            ${claimed ? `<div style="font-size:11px;font-weight:800;color:var(--accent-jade);">✓ Đã nhận thưởng +NT$50 &amp; +15 Uy tín!</div>` : ''}
          </div>
        </div>
      `;
    })
    .join('');
}

export function syncOpenNewspaperModal(container, ui, s = getState()) {
  if (!container) return false;
  const card = container.querySelector('#newspaper-modal-card');
  if (!card) return false;
  const scrollBody = card.querySelector('.modal-body-scroll');
  const prevTop = scrollBody ? scrollBody.scrollTop : 0;

  const statusLine = card.querySelector('#news-status-line');
  if (statusLine) {
    statusLine.textContent = renderNewsStatusText(s.liveNews, ui.newsLoading);
  }
  const refreshBtn = card.querySelector('#news-refresh-btn');
  if (refreshBtn) {
    refreshBtn.disabled = Boolean(ui.newsLoading);
    refreshBtn.textContent = ui.newsLoading ? '⏳ Đang cập nhật...' : '🔄 Cập nhật tin mới';
  }
  const pyBtn = card.querySelector('[data-modal-action="toggle-news-py"]');
  if (pyBtn) {
    pyBtn.classList.toggle('btn-gold', newsShowPy);
    pyBtn.classList.toggle('btn-cream', !newsShowPy);
    pyBtn.textContent = `Pinyin / 注音 ${newsShowPy ? 'ON' : 'OFF'}`;
  }
  const viBtn = card.querySelector('[data-modal-action="toggle-news-vi"]');
  if (viBtn) {
    viBtn.classList.toggle('btn-jade', newsShowVi);
    viBtn.classList.toggle('btn-cream', !newsShowVi);
    viBtn.textContent = `Dịch tiếng Việt ${newsShowVi ? 'ON' : 'OFF'}`;
  }
  const listWrap = card.querySelector('#news-articles-list');
  if (listWrap) {
    listWrap.innerHTML = renderNewsArticlesListHtml(s);
  }
  if (scrollBody) {
    scrollBody.scrollTop = prevTop;
  }
  return true;
}

function renderRenameSlotHtml(s) {
  if (!renaming) return '';
  return `<div class="flex-row-between">
    <input id="shop-name-input" type="text" value="${escapeHtml(s.customShopName)}" placeholder="VD: 福兔台灣雜貨店..." style="flex:1;padding:8px 12px;border-radius:10px;border:2px solid var(--ink-outline);"/>
    <button type="button" data-modal-action="save-name" class="btn-3d btn-jade">Lưu</button>
  </div>`;
}

function formatCloudSyncTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderCloudActiveCodeSlotHtml() {
  const code = getLinkedSyncCode();
  if (code) {
    return `
      <div class="cloud-sync-code-row">
        <code id="set-cloud-code-display" class="cloud-sync-code-pill">${escapeHtml(code)}</code>
        <button type="button" data-modal-action="cloud-copy-code" class="btn-3d btn-gold cloud-sync-compact-btn">📋 Sao chép</button>
      </div>
    `;
  }
  return `
    <button type="button" data-modal-action="cloud-generate-code" class="btn-3d btn-gold" style="width:100%;padding:8px 12px;font-size:13.5px;">
      ✨ Tạo mã đồng bộ mới
    </button>
  `;
}

function renderCloudPullConfirmSlotHtml(s) {
  if (!pendingCloudPull) return '';
  const sum = pendingCloudPull.summary || {};
  const cloudTime = formatCloudSyncTime(pendingCloudPull.updatedAt);
  return `
    <div id="set-cloud-pull-confirm" class="cloud-sync-confirm-box stack-sm">
      <div style="font-size:12.5px;font-weight:900;color:#92400E;">⚠️ Xác nhận ghi đè dữ liệu trên máy này?</div>
      <div style="font-size:12px;line-height:1.45;color:#2A180D;">
        <div>☁️ <strong>Đám mây:</strong> Ngày ${sum.day ?? '?'} · ${escapeHtml(formatNTD(sum.money ?? 0))}${cloudTime ? ` · lưu lúc ${escapeHtml(cloudTime)}` : ''}</div>
        <div>📱 <strong>Máy này:</strong> Ngày ${s.day} · ${escapeHtml(formatNTD(s.money))}</div>
      </div>
      <div class="grid-2" style="gap:6px;">
        <button type="button" data-modal-action="cloud-pull-confirm" class="btn-3d btn-jade cloud-sync-compact-btn">✓ Ghi đè máy này</button>
        <button type="button" data-modal-action="cloud-pull-cancel" class="btn-3d btn-cream cloud-sync-compact-btn">Huỷ</button>
      </div>
    </div>
  `;
}

function getCloudSyncStatusLine() {
  if (cloudSyncBusy) return { text: '⏳ Đang đồng bộ với đám mây...', color: '#0369A1' };
  if (cloudSyncFeedback) {
    return {
      text: cloudSyncFeedback.text,
      color: cloudSyncFeedback.ok ? 'var(--accent-jade)' : 'var(--accent-main)',
    };
  }
  const code = getLinkedSyncCode();
  const lastAt = getLastCloudSyncAt();
  if (code && lastAt) {
    return {
      text: `✅ Đã liên kết · Đồng bộ gần nhất lúc ${formatCloudSyncTime(lastAt)}`,
      color: 'var(--accent-jade)',
    };
  }
  if (code) {
    return {
      text: '🔗 Đã liên kết mã — bấm "Lưu lên mây" để sao lưu tiến trình hiện tại.',
      color: '#0369A1',
    };
  }
  return {
    text: 'Tạo mã mới hoặc dán mã FT-XXXX-XXXX-XXXX từ thiết bị khác (không cần tài khoản).',
    color: '#4A3525',
  };
}

function syncOpenCloudSyncUi(container, s) {
  const code = getLinkedSyncCode();
  const autoOn = getAutoSyncOnDayEnd();

  const badgeEl = container.querySelector('#set-cloud-sync-badge');
  if (badgeEl) {
    badgeEl.textContent = code ? 'Đã liên kết' : 'Tùy chọn';
  }

  const activeSlot = container.querySelector('#set-cloud-active-slot');
  if (activeSlot) {
    const key = code || '__none__';
    if (activeSlot.dataset.code !== key) {
      activeSlot.dataset.code = key;
      activeSlot.innerHTML = renderCloudActiveCodeSlotHtml();
    }
  }

  const pushBtn = container.querySelector('[data-modal-action="cloud-push"]');
  if (pushBtn) pushBtn.disabled = cloudSyncBusy || !code;
  const pullBtn = container.querySelector('[data-modal-action="cloud-pull-preview"]');
  if (pullBtn) pullBtn.disabled = cloudSyncBusy;

  const autoBtn = container.querySelector('[data-modal-action="cloud-toggle-auto"]');
  if (autoBtn) {
    autoBtn.classList.toggle('btn-jade', autoOn);
    autoBtn.classList.toggle('btn-cream', !autoOn);
    autoBtn.textContent = `🔄 Tự động lưu lên mây sau mỗi ngày bán hàng: ${autoOn ? 'Bật' : 'Tắt'}`;
  }

  const confirmSlot = container.querySelector('#set-cloud-pull-confirm-slot');
  if (confirmSlot) {
    const confirmKey = pendingCloudPull
      ? `${pendingCloudPull.code}:${pendingCloudPull.updatedAt}:${s.day}:${s.money}`
      : 'none';
    if (confirmSlot.dataset.state !== confirmKey) {
      confirmSlot.dataset.state = confirmKey;
      confirmSlot.innerHTML = renderCloudPullConfirmSlotHtml(s);
    }
  }

  const statusEl = container.querySelector('#set-cloud-sync-status');
  if (statusEl) {
    const st = getCloudSyncStatusLine();
    statusEl.textContent = st.text;
    statusEl.style.color = st.color;
  }
}

function renderResetSlotHtml() {
  if (confirmReset) {
    return `<div class="flex-row-between" style="background:var(--accent-main);color:#FFFDF7;padding:8px 12px;border-radius:10px;">
      <span style="font-size:12px;font-weight:800;">Xoá sạch ổ cứng &amp; chơi lại?</span>
      <div class="hud-group">
        <button type="button" data-modal-action="confirm-reset" class="btn-3d btn-cream" style="padding:4px 10px;color:var(--accent-main);">Xoá ngay</button>
        <button type="button" data-modal-action="cancel-reset" class="btn-3d btn-gold" style="padding:4px 10px;">Huỷ</button>
      </div>
    </div>`;
  }
  return `<button type="button" data-modal-action="ask-reset" class="btn-3d btn-red" style="width:100%;">🔄 Xoá dữ liệu, chơi lại từ đầu</button>`;
}

function syncOpenSettingsModal(container, s) {
  const fontScalePct = Math.round((s.fontScale ?? 1.0) * 100);
  const fontWeightVal = s.fontWeight ?? 800;
  const bgmPct = Math.round((s.bgmVolume ?? 0.6) * 100);
  const sfxPct = Math.round((s.sfxVolume ?? 0.8) * 100);
  const voicePct = Math.round((s.voiceVolume ?? 1.0) * 100);

  const syncSlider = (inputId, valId, value, labelText) => {
    const input = container.querySelector(`#${inputId}`);
    if (input && draggingSliderId !== inputId && document.activeElement !== input) {
      input.value = String(value);
    }
    const valEl = container.querySelector(`#${valId}`);
    if (valEl && draggingSliderId !== inputId) {
      valEl.textContent = labelText;
    }
  };

  syncSlider('set-font-scale', 'set-font-scale-val', fontScalePct, `${fontScalePct}%`);
  syncSlider('set-font-weight', 'set-font-weight-val', fontWeightVal, getFontWeightLabel(fontWeightVal));
  syncSlider('set-bgm', 'set-bgm-val', bgmPct, `${bgmPct}%`);
  syncSlider('set-sfx', 'set-sfx-val', sfxPct, `${sfxPct}%`);
  syncSlider('set-voice', 'set-voice-val', voicePct, `${voicePct}%`);

  const bgmOn = s.soundEnabled !== false && (s.bgmVolume ?? 0.6) > 0.01;
  const ttsOn = s.soundEnabled !== false && (s.voiceVolume ?? 1.0) > 0.01;
  const bgmToggleBtn = container.querySelector('[data-modal-action="toggle-bgm-quick"]');
  if (bgmToggleBtn) {
    bgmToggleBtn.classList.toggle('btn-jade', bgmOn);
    bgmToggleBtn.classList.toggle('btn-cream', !bgmOn);
    bgmToggleBtn.textContent = `🎵 Nhạc nền BGM: ${bgmOn ? 'Bật' : 'Tắt'}`;
  }
  const ttsToggleBtn = container.querySelector('[data-modal-action="toggle-tts-quick"]');
  if (ttsToggleBtn) {
    ttsToggleBtn.classList.toggle('btn-gold', ttsOn);
    ttsToggleBtn.classList.toggle('btn-cream', !ttsOn);
    ttsToggleBtn.textContent = `🗣️ Giọng đọc TTS: ${ttsOn ? 'Bật' : 'Tắt'}`;
  }

  container.querySelectorAll('[data-set-theme]').forEach((btn) => {
    const active = btn.getAttribute('data-set-theme') === s.activeThemeId;
    btn.classList.toggle('btn-jade', active);
    btn.classList.toggle('btn-cream', !active);
  });

  const curPhase = s.dayPhase || 'morning';
  const isAutoTime = s.timeMode !== 'manual';
  const autoTimeBtn = container.querySelector('[data-set-time-mode="auto"]');
  if (autoTimeBtn) {
    autoTimeBtn.classList.toggle('btn-jade', isAutoTime);
    autoTimeBtn.classList.toggle('btn-cream', !isAutoTime);
  }
  const clockSpan = container.querySelector('#set-time-auto-clock');
  if (clockSpan) {
    clockSpan.textContent = formatRealClockHHMM(getRealNow());
  }
  container.querySelectorAll('[data-set-day-phase]').forEach((btn) => {
    const active = btn.getAttribute('data-set-day-phase') === curPhase;
    btn.classList.toggle('btn-gold', active);
    btn.classList.toggle('btn-cream', !active);
  });

  container.querySelectorAll('[data-phonetic]').forEach((btn) => {
    const active = btn.getAttribute('data-phonetic') === s.phoneticMode;
    btn.classList.toggle('btn-gold', active);
    btn.classList.toggle('btn-cream', !active);
  });

  const zhBtn = container.querySelector('[data-modal-action="toggle-zhuyin"]');
  if (zhBtn) {
    zhBtn.classList.toggle('btn-gold', Boolean(s.showZhuyin));
    zhBtn.classList.toggle('btn-cream', !s.showZhuyin);
    zhBtn.textContent = `🔤 注音 Chú âm: ${s.showZhuyin ? 'Bật' : 'Tắt'}`;
  }

  const trBtn = container.querySelector('[data-modal-action="toggle-translation"]');
  if (trBtn) {
    const on = s.showTranslation !== false;
    trBtn.classList.toggle('btn-jade', on);
    trBtn.classList.toggle('btn-cream', !on);
    trBtn.textContent = `🇻🇳 Dịch nhanh: ${on ? 'Bật' : 'Tắt'}`;
  }

  const spdBtn = container.querySelector('[data-modal-action="toggle-spd"]');
  if (spdBtn) {
    spdBtn.textContent = `⏩ Tốc độ đồng hồ: ×${s.gameSpeed}`;
  }

  const vibBtn = container.querySelector('[data-modal-action="toggle-vib"]');
  if (vibBtn) {
    vibBtn.textContent = `📳 Rung: ${s.vibrationEnabled ? 'Bật' : 'Tắt'}`;
  }

  const renameSlot = container.querySelector('#set-rename-slot');
  if (renameSlot) {
    const wantRenaming = renaming ? '1' : '0';
    if (renameSlot.dataset.state !== wantRenaming) {
      renameSlot.dataset.state = wantRenaming;
      renameSlot.innerHTML = renderRenameSlotHtml(s);
    }
  }

  const resetSlot = container.querySelector('#set-reset-slot');
  if (resetSlot) {
    const wantReset = confirmReset ? '1' : '0';
    if (resetSlot.dataset.state !== wantReset) {
      resetSlot.dataset.state = wantReset;
      resetSlot.innerHTML = renderResetSlotHtml();
    }
  }

  const byokStatusEl = container.querySelector('#set-byok-status');
  const hasByokKey = Boolean(getUserGeminiKey());
  if (byokStatusEl) {
    byokStatusEl.textContent = byokFeedback
      ? byokFeedback
      : hasByokKey
        ? '✅ Đã lưu khóa Gemini cá nhân cục bộ (không xuất vào file .json).'
        : 'Đang dùng chế độ miễn phí tích hợp / Ngoại tuyến.';
  }
  const byokBadgeEl = container.querySelector('#set-byok-badge');
  if (byokBadgeEl) {
    byokBadgeEl.textContent = hasByokKey ? 'Đã lưu' : 'Tùy chọn';
  }

  syncOpenCloudSyncUi(container, s);
  syncOpenModalSaveStatus(container, s);
}

export function renderModals(container, ui, actions) {
  const s = getState();
  let html = '';

  const isGrantOpen =
    s.day === 1 &&
    s.hasCreatedCharacter &&
    !s.hasReceivedStartupGrant &&
    s.currentScreen === 'street';

  let nextModalKey = '';
  if (ui.autoPaused) nextModalKey = 'autoPaused';
  else if (ui.welcomeOpen) nextModalKey = 'welcome';
  else if (ui.creatorOpen) nextModalKey = 'creator';
  else if (ui.proficiencyOpen) nextModalKey = 'proficiency';
  else if (isGrantOpen) nextModalKey = 'grant';
  else if (ui.questsOpen) nextModalKey = 'quests';
  else if (ui.notebookOpen) nextModalKey = 'notebook';
  else if (ui.newspaperOpen) nextModalKey = 'newspaper';
  else if (ui.npcOpen) nextModalKey = 'npc';
  else if (ui.briefingOpen) nextModalKey = 'briefing';
  else if (ui.howToPlayOpen) nextModalKey = 'howto';
  else if (ui.settingsOpen) nextModalKey = 'settings';
  else if (ui.futuCoach) nextModalKey = 'futuCoach';

  // Fast-path: never tear down Settings modal DOM while already open (zero flicker / scroll jump!)
  if (
    nextModalKey === 'settings' &&
    currentOpenModalKey === 'settings' &&
    container.querySelector('#settings-modal-card')
  ) {
    syncOpenSettingsModal(container, s);
    return;
  }

  // Fast-path: patch open Newspaper modal in-place (preserves scrollTop & answered quizzes during live VnExpress refresh!)
  if (
    nextModalKey === 'newspaper' &&
    currentOpenModalKey === 'newspaper' &&
    container.querySelector('#newspaper-modal-card')
  ) {
    syncOpenNewspaperModal(container, ui, s);
    return;
  }

  const isSameModal = nextModalKey !== '' && nextModalKey === currentOpenModalKey;
  const popCls = !isSameModal && nextModalKey !== '' ? 'animate-pop-in' : '';
  const prevScrollTop = isSameModal
    ? container.querySelector('.modal-body-scroll')?.scrollTop ?? 0
    : 0;
  currentOpenModalKey = nextModalKey;
  if (nextModalKey !== 'settings') {
    draggingSliderId = null;
  }

  // 1. Auto-Pause Overlay
  if (ui.autoPaused) {
    html = `
      <div class="modal-backdrop" style="z-index:80;">
        <div class="retro-card modal-card ${popCls}" style="text-align:center;padding:28px;">
          <div style="font-size:40px;margin-bottom:8px;">⏸️</div>
          <h2 class="font-signboard" style="margin:0;font-size:22px;">暫停 Tạm dừng</h2>
          <p style="font-size:13px;margin:8px 0 18px;">Tiệm tạp hoá đang nghỉ chờ bạn quay lại~</p>
          <button type="button" data-modal-action="resume-pause" class="btn-3d btn-jade" style="width:100%;padding:12px;">▶ Chơi tiếp</button>
        </div>
      </div>
    `;
  }
  // 2. Welcome Modal Overlay
  else if (ui.welcomeOpen) {
    const hasExisting =
      s.hasCreatedCharacter ||
      s.hasReceivedStartupGrant ||
      s.day > 1 ||
      Object.keys(s.learnedWords || {}).length > 0;

    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card ${popCls}">
          <div class="modal-header" style="justify-content:center;text-align:center;flex-direction:column;">
            <div class="font-signboard" style="font-size:22px;font-weight:900;color:var(--accent-gold);">✨ 台灣雜貨店大亨 ✨</div>
            <div style="font-size:12px;">Học từ vựng tiếng Hoa Phồn thể miễn phí</div>
          </div>
          <div class="modal-body-scroll stack-md" style="text-align:center;">
            <div class="seasonal-street-container" style="padding:20px 14px;border-radius:18px;border:2.5px solid #3B2313;background:linear-gradient(180deg,var(--sky-top),var(--sky-mid),var(--sky-bottom));">
              <div style="display:flex;align-items:flex-end;justify-content:center;gap:20px;">
                ${renderPlayerAvatarSvg(s.playerAvatar, { size: 100 })}
                ${renderLuckyRabbitSvg({ mood: 'cheering', size: 'md', showBubble: true, bubbleText: '歡迎光臨！' })}
              </div>
            </div>
            <div>
              <h2 class="font-signboard" style="margin:0;font-size:26px;">Mở tiệm tạp hoá ở phố Đài</h2>
              <p style="font-size:15px;margin:8px 0;">“Mỗi món hàng là một từ tiếng Hoa Phồn thể.”</p>
              <span class="badge-pill" style="background:#E6F4EE;border-color:var(--accent-jade);color:var(--accent-jade);padding:6px 16px;font-size:14px;">
                Chưa biết tiếng Hoa? Không sao, chơi là biết!
              </span>
            </div>
            <button type="button" data-modal-action="play-now" class="btn-3d btn-jade" style="width:100%;padding:14px;font-size:17px;">
              Chơi ngay ▶
            </button>
            <button type="button" data-modal-action="open-day0" class="btn-3d btn-gold" style="width:100%;padding:11px;font-size:15px;">
              🎓 Học Nhập Môn (Cho người mới từ số 0)
            </button>
            <div>
              <button type="button" data-modal-action="continue-save" style="background:none;border:none;font-size:14px;font-weight:800;text-decoration:underline;color:var(--wood-primary);">
                Đã có tiệm? Chơi tiếp
              </button>
              ${noSaveNotice ? `<div style="font-size:13px;color:var(--accent-main);margin-top:4px;font-weight:800;">Chưa có dữ liệu lưu sẵn — hãy bấm “Chơi ngay ▶” nhé!</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  }
  // 3. Interactive Vocabulary Character Creator
  else if (ui.creatorOpen) {
    if (!creatorDraft) creatorDraft = { ...s.playerAvatar };
    const tags = getAvatarTagLabels(creatorDraft);

    const optBtn = (opt, selected, attrName) => `
      <button type="button" data-creator-pick="${attrName}:${opt.id}" class="retro-card-sm" style="padding:10px 12px;text-align:left;${selected ? 'background:#E6F4EE;border-color:var(--accent-jade);box-shadow:0 0 0 2px var(--accent-jade);' : 'background:#FFFDF7;'}">
        <div class="flex-row-between"><span class="font-hanzi" style="font-weight:900;font-size:18px;">${opt.hanzi}</span><span>🔊</span></div>
        <div style="font-size:13px;font-weight:800;color:var(--accent-jade);">${opt.pinyin}</div>
        ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:12px;">${opt.zhuyin}</div>` : ''}
        <div style="font-size:13px;font-weight:800;">${escapeHtml(opt.vi)}</div>
      </button>
    `;

    let rightTabHtml = '';
    if (creatorTab === 'appearance') {
      rightTabHtml = `
        <div class="stack-md">
          <div>
            <div style="font-size:12px;font-weight:800;margin-bottom:6px;">膚色 · Màu da</div>
            <div class="hud-group">
              ${SKIN_TONES.map((sk) => `<button type="button" data-creator-pick="skin:${sk.id}" class="badge-pill" style="padding:5px 10px;background:${creatorDraft.skinColor === sk.hex ? '#E6F4EE' : '#FFFDF7'};"><span style="width:16px;height:16px;border-radius:50%;border:2px solid #3B2313;background:${sk.hex};display:inline-block;"></span><span class="font-hanzi">${sk.hanzi}</span></button>`).join('')}
            </div>
          </div>
          <div>
            <div style="font-size:12px;font-weight:800;margin-bottom:6px;">髮型 · Kiểu tóc</div>
            <div class="grid-3">${HAIRSTYLE_OPTIONS.map((h) => optBtn(h, creatorDraft.hairStyle === h.id, 'hair')).join('')}</div>
          </div>
          <div>
            <div style="font-size:12px;font-weight:800;margin-bottom:6px;">髮色 · Màu tóc</div>
            <div class="hud-group">
              ${HAIR_COLORS.map((hc) => `<button type="button" data-creator-pick="hairColor:${hc.id}" class="badge-pill" style="padding:5px 10px;background:${creatorDraft.hairColor === hc.hex ? '#E6F4EE' : '#FFFDF7'};"><span style="width:16px;height:16px;border-radius:50%;border:2px solid #3B2313;background:${hc.hex};display:inline-block;"></span><span class="font-hanzi">${hc.hanzi}</span> (${hc.vi})</button>`).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (creatorTab === 'outfit') {
      rightTabHtml = `
        <div class="stack-md">
          <div>
            <div style="font-size:12px;font-weight:800;margin-bottom:6px;">服裝 · Trang phục</div>
            <div class="grid-3">${OUTFIT_OPTIONS.map((o) => optBtn(o, creatorDraft.outfit === o.id, 'outfit')).join('')}</div>
          </div>
          <div>
            <div style="font-size:12px;font-weight:800;margin-bottom:6px;">布料顏色 · Màu vải</div>
            <div class="hud-group">
              ${FABRIC_COLORS.map((f) => `<button type="button" data-creator-pick="fabric:${f.id}" class="badge-pill" style="padding:5px 10px;background:${creatorDraft.fabricColor === f.hex ? '#E6F4EE' : '#FFFDF7'};"><span style="width:16px;height:16px;border-radius:50%;border:2px solid #3B2313;background:${f.hex};display:inline-block;"></span><span class="font-hanzi">${f.hanzi}</span></button>`).join('')}
            </div>
          </div>
          <div>
            <div style="font-size:12px;font-weight:800;margin-bottom:6px;">圍裙 · Tạp dề bán hàng</div>
            <div class="grid-4">${APRON_OPTIONS.map((ap) => optBtn(ap, creatorDraft.apron === ap.id, 'apron')).join('')}</div>
          </div>
        </div>
      `;
    } else {
      rightTabHtml = `
        <div class="stack-md">
          <div class="badge-pill" style="width:100%;justify-content:center;padding:8px;background:#FEF3C7;">“Mỗi món là một từ tiếng Hoa · chạm để nghe đọc.”</div>
          <div class="grid-3">${ACCESSORY_OPTIONS.map((acc) => optBtn(acc, creatorDraft.accessory === acc.id, 'acc')).join('')}</div>
        </div>
      `;
    }

    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card modal-card-xl ${popCls}">
          <div class="modal-header">
            <span class="font-signboard" style="font-size:20px;font-weight:900;color:var(--accent-gold);">✨ 創建角色 · Tạo nhân vật</span>
            <span style="font-size:12px;">Chạm từng lựa chọn để nghe phát âm zh-TW</span>
          </div>
          <div class="modal-body-scroll creator-split-grid">
            <div class="retro-card-sm stack-md" style="padding:14px;background:var(--panel-bg-alt);">
              <div class="flex-row-between">
                <span class="badge-pill font-hanzi" style="background:var(--accent-gold);">我的樣子</span>
                <div class="hud-group" style="gap:4px;">
                  ${GENDER_OPTIONS.map((g) => `<button type="button" data-creator-pick="gender:${g.id}" class="btn-3d ${creatorDraft.gender === g.id ? 'btn-jade' : 'btn-cream'}" style="padding:4px 10px;font-size:12px;">${g.hanzi} ${g.vi}</button>`).join('')}
                </div>
              </div>
              <div class="retro-card-sm" style="padding:18px 10px;text-align:center;background:#FFFDF7;">
                <div style="display:flex;align-items:flex-end;justify-content:center;gap:12px;">
                  <div style="display:flex;flex-direction:column;align-items:center;">
                    ${renderPlayerAvatarSvg(creatorDraft, { size: 112, showShadow: false, applySeasonalWear: false })}
                    <svg width="130" height="24" viewBox="0 0 130 24" style="margin-top:-10px;">
                      <ellipse cx="65" cy="12" rx="60" ry="9.5" fill="var(--accent-main)" stroke="#3B2313" stroke-width="2.2"/>
                      <ellipse cx="65" cy="12" rx="46" ry="5.5" fill="none" stroke="#F2B749" stroke-width="1.6" stroke-dasharray="4 3"/>
                    </svg>
                  </div>
                  ${renderLuckyRabbitSvg({ mood: 'happy', size: 'sm', showBubble: true, bubbleText: '真好看！' })}
                </div>
              </div>
              <div class="hud-group">
                ${tags.map((t) => `<span class="badge-pill" style="background:#FFFDF7;"><span class="font-hanzi">${t.hanzi}</span> · ${t.vi}</span>`).join('')}
              </div>
              <div class="retro-card-sm flex-row-between" style="padding:8px 12px;background:#FEF3C7;">
                <div>
                  <span class="font-hanzi" style="font-size:17px;font-weight:900;color:var(--accent-main);">${creatorActiveVocab.hanzi}</span>
                  <span style="font-size:12px;font-weight:800;color:var(--accent-jade);margin-left:6px;">${creatorActiveVocab.pinyin}</span>
                  ${s.showZhuyin ? `<span class="font-hanzi" style="font-size:11px;margin-left:6px;">${creatorActiveVocab.zhuyin}</span>` : ''}
                  <div style="font-size:11px;font-weight:700;">${escapeHtml(creatorActiveVocab.vi)}</div>
                </div>
                <button type="button" data-modal-action="speak-creator-vocab" class="btn-3d btn-gold">🔊</button>
              </div>
            </div>

            <div class="stack-md">
              <div class="grid-3">
                ${[
                  { id: 'appearance', hz: '外貌', vi: 'Ngoại hình' },
                  { id: 'outfit', hz: '服飾', vi: 'Trang phục' },
                  { id: 'accessories', hz: '配飾', vi: 'Phụ kiện' },
                ]
                  .map(
                    (t) => `<button type="button" data-creator-tab="${t.id}" class="btn-3d ${creatorTab === t.id ? 'btn-gold' : 'btn-cream'}"><span class="font-hanzi">${t.hz}</span> ${t.vi}</button>`
                  )
                  .join('')}
              </div>
              ${rightTabHtml}
            </div>
          </div>
          <div class="flex-row-between" style="padding:12px 18px;border-top:2.5px solid var(--ink-outline);background:var(--panel-bg-alt);">
            <button type="button" data-modal-action="creator-random" class="btn-3d btn-cream">🎲 Ngẫu nhiên</button>
            <button type="button" data-modal-action="creator-done" class="btn-3d btn-jade" style="padding:10px 22px;">Xong · ra phố →</button>
          </div>
        </div>
      </div>
    `;
  }
  // 3b. Day 1 Chinese Proficiency Check Popup (福兔 · Phúc Thỏ)
  else if (ui.proficiencyOpen) {
    const levelOptions = [
      { id: 'beginner', title: 'Chưa biết gì', sub: 'Mới tò mò thôi · TOCFL Pre-A1', emoji: '🌱', bg: '#E6F4EE', border: '#1B7A56' },
      { id: 'basic', title: 'Biết chút chút', sub: 'Cơ bản · TOCFL A1', emoji: '🍵', bg: '#FEF3C7', border: '#D97706' },
      { id: 'intermediate', title: 'Biết kha khá', sub: 'Giao tiếp tốt · TOCFL A2–B1', emoji: '🏮', bg: '#E0F2FE', border: '#0284C7' },
      { id: 'advanced', title: 'Cũng được', sub: 'Thành thạo · TOCFL B2+', emoji: '👑', bg: '#F3E8FF', border: '#7C3AED' },
    ];
    html = `
      <div class="modal-backdrop">
        <div id="futu-proficiency-modal" class="retro-card modal-card modal-card-lg ${popCls}">
          <div class="modal-header" style="background:var(--accent-jade);justify-content:center;">
            <span class="font-signboard" style="font-size:21px;color:#FDE68A;">🐰 福兔 · Phúc Thỏ Hỏi Thăm Một Chút!</span>
          </div>
          <div class="modal-body-scroll stack-md" style="text-align:center;">
            <div style="display:flex;align-items:center;justify-content:center;gap:16px;text-align:left;background:var(--panel-bg-alt);padding:14px 16px;border-radius:18px;border:2.5px solid #4A3525;">
              ${renderLuckyRabbitSvg({ mood: 'happy', size: 'md', showBubble: true, bubbleText: '你好呀！' })}
              <div style="font-size:16px;line-height:1.55;color:#2A180D;">
                Phúc Thỏ quên hỏi bạn nè: bạn có biết <strong>tiếng Hoa Phồn thể (繁體中文)</strong> chưa? Để Phúc Thỏ cầm tay chỉ việc nha 🐰
              </div>
            </div>
            <div class="grid-2" style="gap:12px;">
              ${levelOptions
                .map(
                  (opt) => `
                <button type="button" data-proficiency="${opt.id}" class="btn-3d proficiency-option-btn" style="background:${opt.bg};border-color:${opt.border};color:#1F1108;flex-direction:column;align-items:flex-start;text-align:left;padding:16px 18px;gap:4px;">
                  <div style="font-size:20px;line-height:1.2;pointer-events:none;">${opt.emoji} <span>${opt.title}</span></div>
                  <div style="font-size:13.5px;color:#4A3525;opacity:0.9;pointer-events:none;">${opt.sub}</div>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }
  // 4. Day 1 Startup Grant Popup (Phúc Thỏ gifts NT$1,500)
  else if (
    s.day === 1 &&
    s.hasCreatedCharacter &&
    !s.hasReceivedStartupGrant &&
    s.currentScreen === 'street'
  ) {
    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card ${popCls}">
          <div class="modal-header" style="justify-content:center;">
            <span class="font-signboard" style="font-size:19px;font-weight:900;color:var(--accent-gold);">🧧 開業大吉 · Lì Xì Khai Trương Ngày 1</span>
          </div>
          <div class="modal-body-scroll stack-md" style="text-align:center;">
            <div class="flex-row-center" style="gap:16px;">
              ${renderLuckyRabbitSvg({ mood: 'cheering', size: 'lg', showBubble: true, bubbleText: '開業大吉！' })}
              <div class="retro-card-sm" style="padding:14px 20px;background:#FCECEB;">
                <div class="font-hanzi" style="font-size:13px;font-weight:900;color:var(--accent-main);">開業紅包</div>
                <div class="font-signboard" style="font-size:26px;font-weight:900;color:var(--accent-jade);">+NT$1,500</div>
                <div style="font-size:11px;font-weight:700;">Vốn khởi nghiệp</div>
              </div>
            </div>
            <div class="retro-card-sm" style="padding:14px;font-size:14px;line-height:1.6;">
              Biển tiệm treo rồi! Phúc Thỏ lì xì <strong style="color:var(--accent-jade);">NT$1,500</strong> vốn khởi nghiệp <strong class="font-hanzi" style="color:var(--accent-main);">開業紅包</strong> nè. Sáng ra chợ sỉ nhập hàng, chiều về bán cho khách nha!
            </div>
            <button type="button" data-modal-action="grant-go-market" class="btn-3d btn-jade" style="width:100%;padding:13px;font-size:16px;">Đi chợ →</button>
            <button type="button" data-modal-action="grant-stay-street" style="background:none;border:none;font-size:12px;font-weight:800;text-decoration:underline;color:var(--wood-primary);">Nhận lì xì &amp; dạo phố trước</button>
          </div>
        </div>
      </div>
    `;
  }
  // 5. Daily Quests & Phúc Thỏ Fortune Chest Modal (Auto-Claim Rewards)
  else if (ui.questsOpen) {
    const quests = s.dailyQuests || [];
    const doneCount = quests.filter((q) => q.completed).length;
    const allDone = quests.length === 3 && doneCount === 3;
    const charm = SEASONAL_LUCKY_CHARMS[s.activeThemeId] || SEASONAL_LUCKY_CHARMS.christmas;

    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card modal-card-lg ${popCls}">
          <div class="modal-header" style="background:#6D28D9;">
            <span class="font-signboard" style="font-size:21px;font-weight:900;color:var(--accent-gold);">📋 今日任務 · Nhiệm Vụ Ngày ${s.day} (${doneCount}/3)</span>
            <button type="button" data-modal-action="close-modal" class="btn-3d btn-cream" style="padding:5px 12px;">✕</button>
          </div>
          <div class="modal-body-scroll stack-md">
            <div class="flex-row-between" style="flex-wrap:wrap;gap:8px;">
              <span class="badge-pill" style="background:#FEF3C7;font-size:14px;">🔥 連勝天數 · Chuỗi ngày: ${s.dailyStreak ?? 0}</span>
              <span class="badge-pill" style="background:#E6F4EE;color:var(--accent-jade);font-size:13px;">⚡ Tự động cộng thưởng ngay khi xong — không sợ quên!</span>
            </div>

            ${quests
              .map((q) => {
                const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
                const rewardMoney = q.rewardMoney ?? 50;
                const rewardRep = q.rewardRep ?? 10;
                return `
                  <div class="retro-card-sm stack-sm" style="padding:13px 15px;${q.completed ? 'background:#E6F4EE;border-color:var(--accent-jade);' : 'background:#FFFDF7;'}">
                    <div class="flex-row-between" style="gap:10px;">
                      <div>
                        <div class="font-hanzi" style="font-size:19px;font-weight:900;">${q.completed ? '✅ ' : '🔸 '}${escapeHtml(q.titleHanzi)}</div>
                        <div style="font-size:13px;font-weight:800;color:var(--accent-jade);">${escapeHtml(q.pinyin || q.titlePinyin)} ${s.showZhuyin ? `· ${escapeHtml(q.titleZhuyin)}` : ''}</div>
                        <div style="font-size:14px;font-weight:700;opacity:0.9;">${escapeHtml(q.descVi)}</div>
                      </div>
                      <div style="text-align:right;flex-shrink:0;">
                        <strong style="font-size:17px;color:${q.completed ? 'var(--accent-jade)' : 'var(--ink-outline)'};">${q.progress}/${q.target}</strong>
                        <div style="font-size:13px;font-weight:900;color:${q.completed ? 'var(--accent-jade)' : '#B45309'};margin-top:2px;">
                          ${q.completed ? `✓ Đã tự nhận +${formatNTD(rewardMoney)} · +${rewardRep} Uy tín` : `Thưởng: +${formatNTD(rewardMoney)} · +${rewardRep} Uy tín`}
                        </div>
                      </div>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
                  </div>
                `;
              })
              .join('')}

            <!-- Phúc Thỏ Fortune Chest (福兔開運寶箱 — Auto-Opens at 3/3) -->
            <div class="retro-card-sm stack-sm" style="padding:15px;text-align:center;background:#FEF3C7;border-color:var(--accent-gold);">
              <div style="display:flex;align-items:center;justify-content:center;gap:14px;">
                ${renderLuckyRabbitSvg({ mood: allDone ? 'cheering' : 'idle', size: 'sm', showBubble: true, bubbleText: s.chestClaimedToday || chestJustOpened ? '開運大吉！' : allDone ? '自動領獎！' : '加油加油！' })}
                <div style="text-align:left;">
                  <div class="font-signboard" style="font-size:20px;font-weight:900;color:var(--accent-main);">🎁 福兔開運寶箱 · Rương Báu Phúc Thỏ (3/3)</div>
                  <div style="font-size:14px;font-weight:800;">Thưởng thêm: <strong>+NT$200</strong> · <strong>+30 Uy tín</strong> · <strong>+1 Chuỗi ngày</strong></div>
                  <div style="font-size:14px;font-weight:800;color:var(--accent-jade);">Đặc biệt: Tự mở khoá ${charm.emoji} <span class="font-hanzi">${charm.hanzi}</span> (+5% Tip vĩnh viễn)</div>
                </div>
              </div>
              ${
                s.chestClaimedToday
                  ? `<div class="badge-pill" style="justify-content:center;padding:9px 14px;background:#E6F4EE;color:var(--accent-jade);font-size:14px;">🎉 Đã tự động nhận Rương Phúc Thỏ hôm nay! (+NT$200 · +30 Uy tín · ${charm.emoji} ${charm.hanzi})</div>`
                  : allDone
                    ? `<button type="button" data-modal-action="claim-chest" class="btn-3d btn-jade" style="width:100%;padding:11px;font-size:15px;">🎁 Nhận Rương Phúc Thỏ Ngay!</button>`
                    : `<div class="badge-pill" style="justify-content:center;padding:8px 14px;background:#FFFDF7;color:#4A3525;font-size:14px;">⚡ Hoàn thành đủ 3/3 sẽ tự động mở &amp; cộng thưởng ngay (${doneCount}/3)</div>`
              }
            </div>
          </div>
        </div>
      </div>
    `;
  }
  // 6. Vocabulary Notebook (生詞本 — 3-Layer TOCFL Scaling + 派生詞網 Compound Web)
  else if (ui.notebookOpen) {
    const learnedList = Object.values(s.learnedWords || {})
      .map((wm) => ({ wm, item: VOCAB_MAP[wm.itemId] }))
      .filter((x) => Boolean(x.item));
    const tocflBreakdown = getTotalTocflVocabBreakdown(s);
    const tocflMeta = getTocflLevelMetaForCount(tocflBreakdown.total);
    const isCompoundTab = notebookCat === 'compounds';
    const isWeakTab = notebookCat === 'weak';
    const weakSorted = [...learnedList]
      .map(({ wm, item }) => {
        const enc = Math.max(1, Number(wm.encounters) || 1);
        const corr = Math.max(0, Number(wm.correctCount) || 0);
        const acc = Math.min(1, corr / enc);
        return { wm, item, acc, isWeak: wm.tier === 'seen' || acc < 0.65 };
      })
      .sort((a, b) => Number(b.isWeak) - Number(a.isWeak) || a.acc - b.acc);
    const weakList = weakSorted.filter((x) => x.isWeak);
    const weakDisplayList = weakList.length > 0 ? weakList : weakSorted;
    const filtered =
      notebookCat === 'all' ? learnedList : learnedList.filter((x) => x.item.category === notebookCat);

    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card modal-card-xl ${popCls}">
          <div class="modal-header" style="background:var(--accent-jade);">
            <span class="font-signboard" style="font-size:20px;font-weight:900;">📖 生詞本 · Sổ Từ Vựng (${escapeHtml(tocflMeta.tocflLabel)} · ${tocflBreakdown.total.toLocaleString()} 字)</span>
            <button type="button" data-modal-action="close-modal" class="btn-3d btn-cream" style="padding:5px 12px;">✕</button>
          </div>
          <div class="modal-body-scroll stack-md">
            <div class="retro-card-sm" style="padding:10px 14px;background:#FFF9EB;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
              <div class="hud-group" style="gap:6px;">
                <span class="badge-pill" style="background:#DBEAFE;color:#1E3A8A;font-size:13px;">🎓 ${escapeHtml(tocflMeta.tocflCode)} (${escapeHtml(tocflMeta.tocflBand)})</span>
                <span class="badge-pill" style="background:#FEF3C7;font-size:13px;">Tầng 1: +${tocflBreakdown.activeWords} (Gặp ${tocflBreakdown.seenCount} · Nhận ${tocflBreakdown.recognizedCount} · Thuộc ${tocflBreakdown.masteredCount})</span>
                <span class="badge-pill" style="background:#EDE9FE;color:#6D28D9;font-size:13px;">Tầng 2: +${tocflBreakdown.compoundWords} (${tocflBreakdown.compoundCount} từ ghép 派生詞網)</span>
                <span class="badge-pill" style="background:#E6F4EE;color:#145A3E;font-size:13px;">Tầng 3: +${tocflBreakdown.readingWords} (Hội thoại ${tocflBreakdown.uniqueDialogueCount} · Báo ${tocflBreakdown.solvedNewsCount} · Chương ${tocflBreakdown.bonusChaptersCount} · Live ${tocflBreakdown.livestreamsCompleted} · B2B ${tocflBreakdown.b2bContractsSigned})</span>
              </div>
            </div>
            <div class="hud-group">
              <button type="button" data-nb-cat="all" class="btn-3d ${notebookCat === 'all' ? 'btn-gold' : 'btn-cream'}" style="padding:5px 11px;font-size:12px;">Tất cả (${learnedList.length})</button>
              <button type="button" data-nb-cat="weak" class="btn-3d ${isWeakTab ? 'btn-red' : 'btn-cream'}" style="padding:5px 11px;font-size:12px;">🎯 Ôn từ hay nhầm (${weakList.length})</button>
              <button type="button" data-nb-cat="compounds" class="btn-3d ${isCompoundTab ? 'btn-jade' : 'btn-cream'} font-hanzi" style="padding:5px 11px;font-size:12px;">🕸️ 派生詞網 (${tocflBreakdown.compoundCount})</button>
              ${CATEGORIES.map((c) => `<button type="button" data-nb-cat="${c.id}" class="btn-3d ${notebookCat === c.id ? 'btn-gold' : 'btn-cream'} font-hanzi" style="padding:5px 10px;font-size:11.5px;">${c.hanzi}</button>`).join('')}
            </div>
            ${
              isWeakTab
                ? weakDisplayList.length === 0
                  ? `<div class="retro-card-sm" style="padding:28px;text-align:center;">Chưa có từ đã học để ôn — hãy ghé 批發市場 nhập hàng trước nhé!</div>`
                  : `<div class="grid-3">${weakDisplayList
                      .map(
                        ({ wm, item, acc }) => `
                        <button type="button" data-speak-word="${escapeHtml(item.hanzi)}" class="retro-card-sm" style="padding:12px;text-align:left;background:#FFF7ED;border-color:#EA580C;display:flex;flex-direction:column;gap:4px;">
                          <div class="flex-row-between" style="font-size:11.5px;">
                            <span class="badge-pill" style="background:${acc < 0.65 ? '#FCECEB' : '#FEF3C7'};color:${acc < 0.65 ? '#C83E37' : '#92400E'};">🎯 ${Math.round(acc * 100)}% đúng (${wm.correctCount ?? 0}/${Math.max(1, wm.encounters ?? 1)})</span>
                            <span>🔊 Nghe</span>
                          </div>
                          <div style="display:flex;align-items:center;gap:10px;">
                            ${renderItemIconSvg(item.id, 42)}
                            <div>
                              <div class="font-hanzi" style="font-size:21px;font-weight:900;color:#1F1108;">${item.hanzi}</div>
                              <div style="font-size:12.5px;font-weight:800;color:var(--accent-jade);">${item.pinyin} ${s.showZhuyin ? `· ${item.zhuyin}` : ''}</div>
                              <div style="font-size:12.5px;font-weight:700;">${escapeHtml(item.meaning_vi)}</div>
                            </div>
                          </div>
                          ${
                            (item.radicals && item.radicals.length > 0) || item.mnemonic_vi
                              ? `<div style="font-size:11.5px;color:#5C3A21;background:#FFFDF7;padding:5px 8px;border-radius:8px;border:1.5px solid #E5D4B3;">
                                  ${(item.radicals || []).map((r) => `<strong class="font-hanzi">${r.char}</strong> (${escapeHtml(r.name_vi)})`).join(' · ')}
                                  ${item.mnemonic_vi ? `<div style="margin-top:2px;">💡 ${escapeHtml(item.mnemonic_vi)}</div>` : ''}
                                </div>`
                              : ''
                          }
                        </button>
                      `
                      )
                      .join('')}</div>`
                : isCompoundTab
                ? tocflBreakdown.unlockedCompounds.length === 0
                  ? `<div class="retro-card-sm" style="padding:28px;text-align:center;">Hãy học và làm chủ các từ gốc như 電, 茶, 水, 果, 商, 貿 để mở khoá Mạng từ ghép 派生詞網 (+1 từ TOCFL/từ ghép)!</div>`
                  : `<div class="grid-4">${tocflBreakdown.unlockedCompounds
                      .map(
                        (c) => `
                        <button type="button" data-speak-word="${escapeHtml(c.hanzi)}" class="retro-card-sm" style="padding:12px;text-align:center;background:#F5F3FF;border-color:#6D28D9;">
                          <div class="flex-row-between" style="font-size:11.5px;margin-bottom:4px;">
                            <span class="badge-pill font-hanzi" style="background:#EDE9FE;color:#5B21B6;">Gốc: ${escapeHtml(c.root)} · ${escapeHtml(c.tocfl)}</span>
                            <span>🔊</span>
                          </div>
                          <div class="font-hanzi" style="font-size:22px;font-weight:900;color:#1F1108;">${escapeHtml(c.hanzi)}</div>
                          <div style="font-size:13px;font-weight:800;color:var(--accent-jade);">${escapeHtml(c.pinyin)}</div>
                          ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:12px;">${escapeHtml(c.zhuyin)}</div>` : ''}
                          <div style="font-size:13px;font-weight:700;">${escapeHtml(c.vi)}</div>
                        </button>
                      `
                      )
                      .join('')}</div>`
                : filtered.length === 0
                  ? `<div class="retro-card-sm" style="padding:28px;text-align:center;">Chưa có từ nào trong nhóm này — hãy ghé 批發市場 nhập hàng nhé!</div>`
                  : `<div class="grid-4">${filtered
                      .map(
                        ({ wm, item }) => `
                      <button type="button" data-speak-word="${escapeHtml(item.hanzi)}" class="retro-card-sm" style="padding:12px;text-align:center;background:#FFFDF7;">
                        <div class="flex-row-between" style="font-size:12px;margin-bottom:4px;">
                          <span class="badge-pill" style="background:${wm.tier === 'mastered' ? '#E6F4EE' : wm.tier === 'recognized' ? '#E0F2FE' : '#FEF3C7'};">${wm.tier === 'mastered' ? 'Thuộc' : wm.tier === 'recognized' ? 'Nhận ra' : 'Gặp'} (+1)</span>
                          <span>🔊</span>
                        </div>
                        <div style="display:flex;justify-content:center;">${renderItemIconSvg(item.id, 46)}</div>
                        <div class="font-hanzi" style="font-size:21px;font-weight:900;">${item.hanzi}</div>
                        <div style="font-size:13px;font-weight:800;color:var(--accent-jade);">${item.pinyin}</div>
                        ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:12px;">${item.zhuyin}</div>` : ''}
                        <div style="font-size:13px;font-weight:700;">${escapeHtml(item.meaning_vi)}</div>
                      </button>
                    `
                      )
                      .join('')}</div>`
            }
          </div>
        </div>
      </div>
    `;
  }
  // 7. Live VnExpress Vietnam News Modal (老街日報 · Tin Việt Nam Trực Tiếp)
  else if (ui.newspaperOpen) {
    const bundle = s.liveNews;
    html = `
      <div class="modal-backdrop">
        <div id="newspaper-modal-card" class="retro-card modal-card modal-card-xl ${popCls}">
          <div class="modal-header" style="background:var(--wood-dark);">
            <div>
              <div class="font-signboard" style="font-size:20px;font-weight:900;color:var(--accent-gold);">📰 老街日報 · Tin Việt Nam Trực Tiếp</div>
              <div id="news-status-line" style="font-size:11.5px;">
                ${escapeHtml(renderNewsStatusText(bundle, ui.newsLoading))}
              </div>
            </div>
            <div class="hud-group">
              <button id="news-refresh-btn" type="button" data-modal-action="refresh-news" ${ui.newsLoading ? 'disabled' : ''} class="btn-3d btn-gold" style="padding:5px 10px;font-size:11.5px;">
                ${ui.newsLoading ? '⏳ Đang cập nhật...' : '🔄 Cập nhật tin mới'}
              </button>
              <button type="button" data-modal-action="close-modal" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
            </div>
          </div>
          <div class="modal-body-scroll stack-md">
            <div class="hud-group">
              <button type="button" data-modal-action="toggle-news-py" class="btn-3d ${newsShowPy ? 'btn-gold' : 'btn-cream'}" style="padding:5px 10px;font-size:11.5px;">Pinyin / 注音 ${newsShowPy ? 'ON' : 'OFF'}</button>
              <button type="button" data-modal-action="toggle-news-vi" class="btn-3d ${newsShowVi ? 'btn-jade' : 'btn-cream'}" style="padding:5px 10px;font-size:11.5px;">Dịch tiếng Việt ${newsShowVi ? 'ON' : 'OFF'}</button>
            </div>
            <div id="news-articles-list" class="stack-md">
              ${renderNewsArticlesListHtml(s)}
            </div>
          </div>
        </div>
      </div>
    `;
  }
  // 8. NPC Affinity Modal (熟客與任務)
  else if (ui.npcOpen) {
    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card modal-card-lg ${popCls}">
          <div class="modal-header">
            <span class="font-signboard" style="font-size:19px;font-weight:900;color:var(--accent-gold);">💛 熟客與任務 · Hàng xóm Phố Cổ</span>
            <button type="button" data-modal-action="close-modal" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
          </div>
          <div class="modal-body-scroll stack-sm">
            ${CORE_NPCS.map((npc) => {
              const aff = s.npcAffinities?.[npc.id] ?? 10;
              const hearts = Math.max(1, Math.min(5, Math.ceil(aff / 20)));
              return `
                <div class="retro-card-sm flex-row-between" style="padding:12px;background:#FFFDF7;">
                  <div style="display:flex;align-items:center;gap:12px;">
                    ${renderCustomerSvg(npc, 58)}
                    <div>
                      <div class="font-hanzi" style="font-size:16px;font-weight:900;">${npc.hanzi} <span style="font-size:12px;font-weight:700;color:var(--accent-jade);">(${npc.pinyin})</span></div>
                      <div style="font-size:12px;font-weight:700;">${escapeHtml(npc.roleVi)}</div>
                      <div style="font-size:11px;opacity:0.8;">${escapeHtml(npc.bio_vi)}</div>
                    </div>
                  </div>
                  <div style="text-align:right;">
                    <div style="color:var(--accent-main);font-size:14px;">${'♥'.repeat(hearts)}${'♡'.repeat(5 - hearts)}</div>
                    <div style="font-size:11px;font-weight:800;">${aff}/100</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }
  // 9. Morning Briefing Modal (08:30 AM)
  else if (ui.briefingOpen) {
    const ev = DAILY_EVENT_MAP[s.activeDailyEventId] || DAILY_EVENTS[0];
    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card modal-card-lg ${popCls}">
          <div class="modal-header" style="background:var(--accent-gold);color:#3B2313;">
            <span class="font-signboard" style="font-size:19px;font-weight:900;">☀️ 早安老街 · 08:30 AM · Bản Tin Ngày ${s.day}</span>
            <button type="button" data-modal-action="close-briefing" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
          </div>
          <div class="modal-body-scroll stack-md">
            <div style="display:flex;align-items:center;gap:16px;">
              ${renderLuckyRabbitSvg({ mood: 'reading', size: 'md', showBubble: true, bubbleText: '蹦蹦~' })}
              <div class="stack-sm" style="flex:1;">
                <span class="badge-pill font-hanzi" style="background:#FCECEB;color:var(--accent-main);">📢 ${escapeHtml(ev.titleHanzi)}</span>
                <div class="font-hanzi" style="font-size:19px;font-weight:900;">${escapeHtml(ev.briefingHanzi)}</div>
                <div style="font-size:12px;font-weight:700;color:var(--accent-jade);">${escapeHtml(ev.briefingPinyin)}</div>
                ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:11px;">${escapeHtml(ev.briefingZhuyin)}</div>` : ''}
                <div style="font-size:12px;">🇻🇳 ${escapeHtml(ev.briefingVi)}</div>
              </div>
            </div>
            <div class="badge-pill" style="width:100%;justify-content:center;padding:8px;background:#E6F4EE;color:var(--accent-jade);">${escapeHtml(ev.hintSummaryVi)}</div>
            <div class="flex-row-between">
              <button type="button" data-speak-word="${escapeHtml(ev.briefingHanzi)}" class="btn-3d btn-gold">🔊 Nghe bản tin</button>
              <button type="button" data-modal-action="briefing-go-market" class="btn-3d btn-jade">Đi 批發市場 nhập hàng →</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }
  // 10. 3-Step Illustrated Guide
  else if (ui.howToPlayOpen) {
    const slides = [
      { step: 'Bước 1/3', title: 'Sáng ra chợ sỉ nhập hàng', hz: '早上去批發市場進貨', desc: 'Đọc bản tin 08:30 AM của Phúc Thỏ (福兔), rồi vào 批發市場 học từ mới (Flashcard, Quiz 4 dạng, Lượng từ) và nhập hàng.' },
      { step: 'Bước 2/3', title: 'Mở tiệm đón khách & đọc giá NT$', hz: '開店營業 · 收銀台報價', desc: 'Giao từng món theo câu gọi Phồn thể trên kệ, xử lý hết hàng bằng 「賣完了」, rồi tính tiền dùng 塊 ở 收銀台 để kiếm Tip!' },
      { step: 'Bước 3/3', title: 'Nhiệm vụ ngày & Thẻ cào Phúc Thỏ', hz: '今日任務 · 刮刮樂', desc: 'Hoàn thành 3 Nhiệm vụ ngày mở 福兔開運寶箱 (+NT$200 & Vật phẩm may mắn), kiểm tra 今日帳本 và cào 刮刮樂!' },
    ];
    const sl = slides[howToIdx];
    html = `
      <div class="modal-backdrop">
        <div class="retro-card modal-card ${popCls}">
          <div class="modal-header" style="background:var(--accent-jade);">
            <span class="font-signboard" style="font-size:18px;font-weight:900;">📖 新手 · Hướng Dẫn Chơi</span>
            <button type="button" data-modal-action="close-modal" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
          </div>
          <div class="modal-body-scroll stack-md" style="text-align:center;">
            <span class="badge-pill" style="background:#FEF3C7;">${sl.step}</span>
            <div>${renderLuckyRabbitSvg({ mood: 'cheering', size: 'md', showBubble: false })}</div>
            <div class="font-signboard" style="font-size:20px;font-weight:900;">${sl.title}</div>
            <div class="font-hanzi" style="font-weight:800;color:var(--accent-jade);">${sl.hz}</div>
            <p style="font-size:13px;line-height:1.6;">${sl.desc}</p>
            <div class="flex-row-between">
              <button type="button" data-modal-action="close-modal" class="btn-3d btn-cream">Bỏ qua</button>
              <button type="button" data-modal-action="next-howto" class="btn-3d btn-jade">${howToIdx < 2 ? 'Tiếp →' : 'Bắt đầu ngay!'}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }
  // 11. Settings Modal (Seasonal Theme Engine + 3 Audio Sliders + Local Disk DB Status)
  else if (ui.settingsOpen) {
    html = `
      <div class="modal-backdrop">
        <div id="settings-modal-card" class="retro-card modal-card modal-card-lg ${popCls}">
          <div class="modal-header" style="background:var(--wood-dark);">
            <span class="font-signboard" style="font-size:19px;font-weight:900;color:var(--accent-gold);">⚙️ 設置 · Cài Đặt &amp; Giao Diện Mùa</span>
            <button type="button" data-modal-action="close-modal" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
          </div>
          <div class="modal-body-scroll stack-md">
            <!-- Typography Sliders: Font Size Scale & Font Weight (Cỡ chữ & Độ đậm nét) -->
            <div class="retro-card-sm stack-sm" style="padding:12px 14px;background:#FFF9EB;border-color:var(--accent-jade);">
              <div class="flex-row-between">
                <span style="font-size:15px;font-weight:900;color:var(--accent-jade);">🔤 Chỉnh Cỡ chữ &amp; Độ đậm nét (字體大小與粗細)</span>
                <button type="button" data-modal-action="reset-typography" class="btn-3d btn-cream" style="padding:4px 10px;font-size:12px;">↺ Mặc định</button>
              </div>
              <div>
                <div class="flex-row-between" style="font-size:14px;font-weight:800;">
                  <span>🔎 Kích cỡ chữ (字體大小)</span>
                  <span id="set-font-scale-val" style="color:var(--accent-main);">${Math.round((s.fontScale ?? 1.0) * 100)}%</span>
                </div>
                <input id="set-font-scale" type="range" min="85" max="150" step="5" value="${Math.round((s.fontScale ?? 1.0) * 100)}" class="retro-slider"/>
              </div>
              <div>
                <div class="flex-row-between" style="font-size:14px;font-weight:800;">
                  <span>✒️ Độ đậm nét chữ (Font Weight)</span>
                  <span id="set-font-weight-val" style="color:var(--accent-jade);">${escapeHtml(getFontWeightLabel(s.fontWeight ?? 800))}</span>
                </div>
                <input id="set-font-weight" type="range" min="500" max="900" step="100" value="${s.fontWeight ?? 800}" class="retro-slider"/>
              </div>
              <div id="set-typography-preview" class="retro-card-sm" style="padding:8px 12px;background:#FFFDF7;text-align:center;">
                <span class="font-hanzi" style="font-size:20px;color:#1F1108;">珍珠奶茶</span>
                <span style="font-size:14px;color:var(--accent-jade);"> · zhēnzhū nǎichá</span>
                <span style="font-size:15px;color:#3B2313;"> · Trà sữa trân châu · NT$45</span>
              </div>
            </div>

            <!-- Pluggable Seasonal Theme Switcher & Day/Night Sky Selector -->
            <div class="retro-card-sm stack-sm" style="padding:12px;background:var(--panel-bg-alt);">
              <div style="font-size:13px;font-weight:900;">🎨 Mùa &amp; Thời tiết (季節切換 — Tự động đổi sau mỗi 7 ngày):</div>
              <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;">
                ${THEMES.map((t) => {
                  const active = s.activeThemeId === t.id;
                  return `
                    <button type="button" data-set-theme="${t.id}" class="btn-3d ${active ? 'btn-jade' : 'btn-cream'}" style="flex-direction:column;padding:8px 4px;font-size:12px;">
                      <span style="font-size:18px;">${t.badgeEmoji}</span>
                      <span class="font-hanzi">${t.labelHanzi}</span>
                    </button>
                  `;
                }).join('')}
              </div>
              <div style="font-size:13px;font-weight:900;margin-top:6px;">🌤️ Thời gian trong ngày (Sáng · Trưa · Chiều · Tối):</div>
              <div style="display:grid;grid-template-columns:1.5fr repeat(4,minmax(0,1fr));gap:6px;">
                <button type="button" data-set-time-mode="auto" class="btn-3d ${s.timeMode !== 'manual' ? 'btn-jade' : 'btn-cream'}" style="padding:7px 8px;font-size:12.5px;white-space:nowrap;">
                  ⏰ Tự động (<span id="set-time-auto-clock">${formatRealClockHHMM(getRealNow())}</span>)
                </button>
                ${DAY_PHASES.map((p) => {
                  const active = (s.dayPhase || 'morning') === p.id;
                  return `<button type="button" data-set-day-phase="${p.id}" class="btn-3d ${active ? 'btn-gold' : 'btn-cream'}" style="padding:7px 6px;font-size:13px;white-space:nowrap;">${p.emoji} ${p.vi}</button>`;
                }).join('')}
              </div>
            </div>

            <!-- 3 Audio Sliders + Quick BGM/TTS Mobile Toggles + iOS Silent Switch Hint -->
            <div class="retro-card-sm stack-sm" style="padding:12px;background:var(--panel-bg-alt);">
              <div style="font-size:12px;font-weight:900;">🎵 Âm thanh 3 lớp (Web Audio + zh-TW TTS)</div>
              <div class="grid-2" style="gap:8px;">
                <button type="button" data-modal-action="toggle-bgm-quick" class="btn-3d ${s.soundEnabled !== false && s.bgmVolume > 0.01 ? 'btn-jade' : 'btn-cream'}" style="padding:7px 10px;font-size:13px;">🎵 Nhạc nền BGM: ${s.soundEnabled !== false && s.bgmVolume > 0.01 ? 'Bật' : 'Tắt'}</button>
                <button type="button" data-modal-action="toggle-tts-quick" class="btn-3d ${s.soundEnabled !== false && s.voiceVolume > 0.01 ? 'btn-gold' : 'btn-cream'}" style="padding:7px 10px;font-size:13px;">🗣️ Giọng đọc TTS: ${s.soundEnabled !== false && s.voiceVolume > 0.01 ? 'Bật' : 'Tắt'}</button>
              </div>
              <div>
                <div class="flex-row-between" style="font-size:12px;font-weight:800;"><span>Nhạc nền (BGM Ngũ cung)</span><span id="set-bgm-val">${Math.round(s.bgmVolume * 100)}%</span></div>
                <input id="set-bgm" type="range" min="0" max="100" value="${Math.round(s.bgmVolume * 100)}" class="retro-slider"/>
              </div>
              <div>
                <div class="flex-row-between" style="font-size:12px;font-weight:800;"><span>Hiệu ứng (SFX Gỗ &amp; Chuông)</span><span id="set-sfx-val">${Math.round(s.sfxVolume * 100)}%</span></div>
                <input id="set-sfx" type="range" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" class="retro-slider"/>
              </div>
              <div>
                <div class="flex-row-between" style="font-size:12px;font-weight:800;"><span>Giọng đọc (zh-TW TTS)</span><span id="set-voice-val">${Math.round(s.voiceVolume * 100)}%</span></div>
                <input id="set-voice" type="range" min="0" max="100" value="${Math.round(s.voiceVolume * 100)}" class="retro-slider"/>
              </div>
              <div style="font-size:11.5px;line-height:1.4;color:#5C3A21;opacity:0.9;background:rgba(255,253,247,0.72);padding:6px 9px;border-radius:10px;border:1.5px dashed rgba(74,53,37,0.28);">
                💡 <strong>Mẹo iPhone / iPad:</strong> Công tắc gạt im lặng (Silent Switch) bên hông máy sẽ tắt nhạc nền Web Audio BGM — hãy bật chuông để nghe nhạc Lo-Fi rõ nhất; nhạc nền sẽ tự hạ nhỏ khi giọng đọc tiếng Hoa phát lên.
              </div>
            </div>

            <!-- Toggles & Quick Tools (All secondary HUD items live neatly here) -->
            <div class="grid-2">
              <button type="button" data-modal-action="toggle-zhuyin" class="btn-3d ${s.showZhuyin ? 'btn-gold' : 'btn-cream'}" style="font-size:15px;">🔤 注音 Chú âm: ${s.showZhuyin ? 'Bật' : 'Tắt'}</button>
              <button type="button" data-modal-action="toggle-translation" class="btn-3d ${s.showTranslation !== false ? 'btn-jade' : 'btn-cream'}" style="font-size:15px;">🇻🇳 Dịch nhanh: ${s.showTranslation !== false ? 'Bật' : 'Tắt'}</button>
              <button type="button" data-modal-action="toggle-spd" class="btn-3d btn-cream" style="font-size:15px;">⏩ Tốc độ đồng hồ: ×${s.gameSpeed}</button>
              <button type="button" data-modal-action="toggle-vib" class="btn-3d btn-cream" style="font-size:15px;">📳 Rung: ${s.vibrationEnabled ? 'Bật' : 'Tắt'}</button>
              <button type="button" data-modal-action="open-day0" class="btn-3d btn-jade" style="font-size:15px;">🎓 Học lại Nhập môn (Ngày 0)</button>
              <button type="button" data-modal-action="open-briefing" class="btn-3d btn-gold" style="font-size:15px;">☀️ Bản tin sáng 08:30 早報</button>
              <button type="button" data-modal-action="open-archive" class="btn-3d btn-cream" style="font-size:15px;">📖 Cốt truyện (老街編年史)</button>
              <button type="button" data-modal-action="open-roadmap" class="btn-3d btn-cream" style="font-size:15px;">🏛️ Lộ trình 9 Giai Đoạn</button>
              <button type="button" data-modal-action="open-howto" class="btn-3d btn-cream" style="font-size:15px;">📘 Hướng dẫn nhanh</button>
              <button type="button" data-modal-action="open-creator" class="btn-3d btn-cream" style="font-size:15px;">🧑 Tạo lại nhân vật</button>
              <button type="button" data-modal-action="toggle-rename" class="btn-3d btn-cream" style="font-size:15px;grid-column:span 2;">✏️ Đổi tên tiệm</button>
            </div>

            <div class="hud-group" style="justify-content:center;">
              ${['pinyin', 'zhuyin', 'both'].map((m) => `<button type="button" data-phonetic="${m}" class="btn-3d ${s.phoneticMode === m ? 'btn-gold' : 'btn-cream'}" style="padding:5px 12px;font-size:11px;">${m === 'pinyin' ? 'Chỉ Pinyin' : m === 'zhuyin' ? 'Chỉ 注音' : 'Pinyin + 注音'}</button>`).join('')}
            </div>

            <div id="set-rename-slot" data-state="${renaming ? '1' : '0'}">
              ${renderRenameSlotHtml(s)}
            </div>

            <!-- Optional Collapsible BYOK Gemini API Key (Isolated in its own localStorage key, never exported to .json) -->
            <details id="set-byok-details" class="retro-card-sm" style="padding:10px 12px;background:#FFF9EB;border-color:#D97706;">
              <summary style="cursor:pointer;font-size:13.5px;font-weight:900;color:#92400E;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span>🔑 Khóa API Gemini cá nhân (Tùy chọn · BYOK)</span>
                <span id="set-byok-badge" class="badge-pill" style="background:#FEF3C7;color:#92400E;font-size:11px;padding:1px 8px;">${getUserGeminiKey() ? 'Đã lưu' : 'Tùy chọn'}</span>
              </summary>
              <div class="stack-sm" style="margin-top:10px;">
                <div style="font-size:12px;line-height:1.45;color:#4A3525;">
                  Chỉ lưu trong trình duyệt này để gọi trực tiếp Gemini cho trợ lý <strong class="font-hanzi">福兔</strong>. <strong>Không bao giờ</strong> xuất vào file sao lưu <code>.json</code> và sẽ tự xóa khi Chơi lại từ đầu.
                </div>
                <div class="flex-row-between" style="gap:6px;">
                  <input
                    id="set-futu-byok-input"
                    type="password"
                    autocomplete="off"
                    placeholder="Dán khóa AIza... (để trống nếu dùng mặc định)"
                    value="${escapeHtml(getUserGeminiKey())}"
                    style="flex:1;min-width:0;padding:7px 10px;border-radius:10px;border:2px solid var(--ink-outline);background:#FFFDF7;font-size:13px;"
                  />
                  <button type="button" data-modal-action="save-byok" class="btn-3d btn-jade" style="padding:6px 12px;font-size:12.5px;">Lưu khóa</button>
                  <button type="button" data-modal-action="clear-byok" class="btn-3d btn-cream" style="padding:6px 10px;font-size:12.5px;">Xóa</button>
                </div>
                <div id="set-byok-status" style="font-size:11.5px;font-weight:800;color:var(--accent-jade);">
                  ${escapeHtml(
                    byokFeedback ||
                      (getUserGeminiKey()
                        ? '✅ Đã lưu khóa Gemini cá nhân cục bộ (không xuất vào file .json).'
                        : 'Đang dùng chế độ miễn phí tích hợp / Ngoại tuyến.')
                  )}
                </div>
              </div>
            </details>

            <!-- Collapsible Zero-Login Cloud Save Sync (Điện thoại <-> Máy tính via Cloudflare KV) -->
            <details id="set-cloud-sync-details" class="retro-card-sm cloud-sync-details">
              <summary class="cloud-sync-summary">
                <span>☁️ Đồng bộ đám mây (Điện thoại ↔ Máy tính)</span>
                <span id="set-cloud-sync-badge" class="badge-pill" style="background:#E0F2FE;color:#0369A1;font-size:11px;padding:1px 8px;">${getLinkedSyncCode() ? 'Đã liên kết' : 'Tùy chọn'}</span>
              </summary>
              <div class="stack-sm" style="margin-top:10px;">
                <div id="set-cloud-active-slot" data-code="${escapeHtml(getLinkedSyncCode() || '__none__')}">
                  ${renderCloudActiveCodeSlotHtml()}
                </div>
                <div class="cloud-sync-link-row">
                  <input
                    id="set-cloud-code-input"
                    type="text"
                    maxlength="20"
                    autocomplete="off"
                    placeholder="Dán mã FT-XXXX-XXXX-XXXX..."
                    class="cloud-sync-input"
                  />
                  <button type="button" data-modal-action="cloud-link-code" class="btn-3d btn-cream cloud-sync-compact-btn">🔗 Liên kết mã</button>
                </div>
                <div class="grid-2" style="gap:8px;">
                  <button type="button" data-modal-action="cloud-push" ${cloudSyncBusy || !getLinkedSyncCode() ? 'disabled' : ''} class="btn-3d btn-jade cloud-sync-compact-btn">⬆️ Lưu lên mây</button>
                  <button type="button" data-modal-action="cloud-pull-preview" ${cloudSyncBusy ? 'disabled' : ''} class="btn-3d btn-gold cloud-sync-compact-btn">⬇️ Tải từ mây về</button>
                </div>
                <div id="set-cloud-pull-confirm-slot" data-state="${pendingCloudPull ? 'open' : 'none'}">
                  ${renderCloudPullConfirmSlotHtml(s)}
                </div>
                <button type="button" data-modal-action="cloud-toggle-auto" class="btn-3d ${getAutoSyncOnDayEnd() ? 'btn-jade' : 'btn-cream'}" style="width:100%;padding:7px 10px;font-size:12.5px;">
                  🔄 Tự động lưu lên mây sau mỗi ngày bán hàng: ${getAutoSyncOnDayEnd() ? 'Bật' : 'Tắt'}
                </button>
                <div id="set-cloud-sync-status" style="font-size:11.5px;font-weight:800;color:${getCloudSyncStatusLine().color};">
                  ${escapeHtml(getCloudSyncStatusLine().text)}
                </div>
              </div>
            </details>

            <!-- Local Disk / Cloud Static Storage, Save Export/Import & Hard Reset -->
            <div class="retro-card-sm stack-sm" style="padding:12px;background:#E6F4EE;border-color:var(--accent-jade);">
              <div id="set-save-status-text" style="font-size:12px;font-weight:900;color:var(--accent-jade);">
                💾 ${s.saveSource === 'indexeddb' || getIsCloudStaticMode() ? 'Cloud Static · Tự động lưu vào IndexedDB + localStorage' : 'Đã tự động lưu vào ổ cứng (local_db/jinlu_database.json)'}
              </div>
              <div id="set-save-time-text" style="font-size:11px;">
                ${s.lastSavedAt ? `Cập nhật lúc: ${new Date(s.lastSavedAt).toLocaleTimeString('vi-VN')}` : 'Sẵn sàng tự động đồng bộ mỗi thay đổi'}
              </div>
              <div class="grid-2" style="gap:8px;">
                <button type="button" data-modal-action="export-save" class="btn-3d btn-jade" style="font-size:13.5px;padding:8px 10px;">📤 <span class="font-hanzi">匯出存檔</span> (Xuất .json)</button>
                <button type="button" data-modal-action="import-save" class="btn-3d btn-gold" style="font-size:13.5px;padding:8px 10px;">📥 <span class="font-hanzi">匯入存檔</span> (Nhập .json)</button>
              </div>
              <input id="import-save-file-input" type="file" accept=".json,application/json" style="display:none;" />
              <div id="set-save-io-feedback" style="display:${saveIoFeedback ? 'block' : 'none'};font-size:12px;font-weight:800;color:${saveIoFeedback?.ok ? 'var(--accent-jade)' : 'var(--accent-main)'};">
                ${saveIoFeedback ? escapeHtml(saveIoFeedback.text) : ''}
              </div>
              <div id="set-reset-slot" data-state="${confirmReset ? '1' : '0'}">
                ${renderResetSlotHtml()}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
  // 12. Random Contextual Phúc Thỏ Coaching Popup
  else if (ui.futuCoach) {
    const coach = ui.futuCoach;
    html = `
      <div class="modal-backdrop">
        <div id="futu-coach-modal" class="retro-card modal-card ${popCls}">
          <div class="modal-header" style="background:var(--accent-jade);justify-content:center;">
            <span class="font-signboard" style="font-size:20px;color:#FDE68A;">🐰 ${escapeHtml(coach.titleHanzi || '福兔小提醒 · Mẹo từ Phúc Thỏ')}</span>
          </div>
          <div class="modal-body-scroll stack-md" style="text-align:center;">
            <div style="display:flex;align-items:center;justify-content:center;gap:14px;text-align:left;">
              ${renderLuckyRabbitSvg({ mood: coach.mood || 'cheering', size: 'md', showBubble: true, bubbleText: coach.bubbleText || '加油喔！' })}
              <div class="retro-card-sm" style="flex:1;padding:14px 16px;background:#FFFDF7;font-size:15.5px;line-height:1.55;color:#2A180D;">
                ${escapeHtml(coach.messageVi)}
              </div>
            </div>
            <button type="button" data-modal-action="dismiss-futu-coach" class="btn-3d btn-jade" style="width:100%;padding:13px 20px;font-size:17px;">
              Hiểu rồi · 知道了
            </button>
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = html;

  // Accessibility: ensure rendered modal cards expose role="dialog" aria-modal="true"
  const dialogCard = container.querySelector('.modal-card');
  if (dialogCard) {
    dialogCard.setAttribute('role', 'dialog');
    dialogCard.setAttribute('aria-modal', 'true');
  }

  // Restore scroll position when partially updating an already-open modal
  if (prevScrollTop > 0) {
    const scrollBody = container.querySelector('.modal-body-scroll');
    if (scrollBody) scrollBody.scrollTop = prevScrollTop;
  }

  // Bind all 5 sliders cleanly: lightweight direct DOM / GainNode on `input`, commit to store on `change`/`pointerup`
  const fontScaleInput = container.querySelector('#set-font-scale');
  const fontWeightInput = container.querySelector('#set-font-weight');
  const previewEl = container.querySelector('#set-typography-preview');

  if (fontScaleInput) {
    const commitFontScale = () => {
      if (draggingSliderId === 'set-font-scale') draggingSliderId = null;
      const nextScale = Number(fontScaleInput.value) / 100;
      const nextWeight = Number(fontWeightInput?.value || getState().fontWeight || 800);
      applyTypographyToDom(nextScale, nextWeight);
      if (Math.abs((getState().fontScale ?? 1.0) - nextScale) > 0.001) {
        setFontScale(nextScale);
      }
    };
    fontScaleInput.onpointerdown = () => {
      draggingSliderId = 'set-font-scale';
    };
    fontScaleInput.oninput = (e) => {
      const pct = Number(e.target.value);
      const valEl = container.querySelector('#set-font-scale-val');
      if (valEl) valEl.textContent = `${pct}%`;
      applyTypographyPreview(pct / 100, Number(fontWeightInput?.value || getState().fontWeight || 800), previewEl);
    };
    fontScaleInput.onchange = commitFontScale;
    fontScaleInput.onpointerup = commitFontScale;
  }

  if (fontWeightInput) {
    const commitFontWeight = () => {
      if (draggingSliderId === 'set-font-weight') draggingSliderId = null;
      const nextWeight = Number(fontWeightInput.value);
      const nextScale = Number(fontScaleInput?.value || (getState().fontScale ?? 1) * 100) / 100;
      applyTypographyToDom(nextScale, nextWeight);
      if ((getState().fontWeight ?? 800) !== nextWeight) {
        setFontWeight(nextWeight);
      }
    };
    fontWeightInput.onpointerdown = () => {
      draggingSliderId = 'set-font-weight';
    };
    fontWeightInput.oninput = (e) => {
      const w = Number(e.target.value);
      const valEl = container.querySelector('#set-font-weight-val');
      if (valEl) valEl.textContent = getFontWeightLabel(w);
      applyTypographyPreview(Number(fontScaleInput?.value || (getState().fontScale ?? 1) * 100) / 100, w, previewEl);
    };
    fontWeightInput.onchange = commitFontWeight;
    fontWeightInput.onpointerup = commitFontWeight;
  }

  const bindAudioSlider = (inputId, valId, getCurVal, setLive, commitVal) => {
    const input = container.querySelector(`#${inputId}`);
    if (!input) return;
    const commit = () => {
      if (draggingSliderId === inputId) draggingSliderId = null;
      const next = Number(input.value) / 100;
      setLive(next);
      if (Math.abs((getCurVal() ?? 0) - next) > 0.001) {
        commitVal(next);
      }
    };
    input.onpointerdown = () => {
      draggingSliderId = inputId;
    };
    input.oninput = (e) => {
      const pct = Number(e.target.value);
      const valEl = container.querySelector(`#${valId}`);
      if (valEl) valEl.textContent = `${pct}%`;
      setLive(pct / 100);
    };
    input.onchange = commit;
    input.onpointerup = commit;
  };

  bindAudioSlider(
    'set-bgm',
    'set-bgm-val',
    () => getState().bgmVolume,
    (v) => soundEngine.setLiveBgmVolume(v),
    setBgmVolume
  );
  bindAudioSlider(
    'set-sfx',
    'set-sfx-val',
    () => getState().sfxVolume,
    (v) => soundEngine.setLiveSfxVolume(v),
    setSfxVolume
  );
  bindAudioSlider(
    'set-voice',
    'set-voice-val',
    () => getState().voiceVolume,
    (v) => soundEngine.setLiveVoiceVolume(v),
    setVoiceVolume
  );

  const importFileInput = container.querySelector('#import-save-file-input');
  if (importFileInput) {
    importFileInput.onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = validateSaveJson(String(reader.result || ''));
        if (!res.ok) {
          saveIoFeedback = { ok: false, text: `⚠️ ${res.error}` };
          soundEngine.playSfx('error');
          syncOpenModalSaveStatus(container, getState());
          return;
        }
        importSaveDatabase(res.database);
        saveIoFeedback = {
          ok: true,
          text: `✅ Đã khôi phục存檔 thành công (Ngày ${res.database.player.day} · ${formatNTD(res.database.player.money)})!`,
        };
        soundEngine.playSfx('coin');
        syncOpenModalSaveStatus(container, getState());
      };
      reader.onerror = () => {
        saveIoFeedback = { ok: false, text: '⚠️ Không thể đọc file lưu đã chọn.' };
        syncOpenModalSaveStatus(container, getState());
      };
      reader.readAsText(file);
      importFileInput.value = '';
    };
  }

  // Direct iOS-safe listeners on proficiency option buttons (never blocked by audio/TTS failures)
  let proficiencyDispatched = false;
  const triggerProficiencySelection = (lvl) => {
    if (!lvl || proficiencyDispatched) return;
    proficiencyDispatched = true;
    try {
      soundEngine.playSfx('coin');
    } catch {
      // Never block onboarding dismissal if iOS AudioContext is restricted
    }
    try {
      void soundEngine.enqueueSpeech('太好了！我們一起開始吧！', { rate: 0.84, fallbackDurationMs: 1200 });
    } catch {
      // Never block onboarding dismissal if iOS SpeechSynthesis throws
    }
    actions.onProficiencyPicked?.(lvl);
  };

  container.querySelectorAll('button[data-proficiency]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      triggerProficiencySelection(btn.getAttribute('data-proficiency'));
    });
  });

  container.onclick = (e) => {
    const curS = getState();
    const targetEl = e.target instanceof Element ? e.target : e.target?.parentElement;
    if (!targetEl) return;

    const profBtn = targetEl.closest('button[data-proficiency]');
    if (profBtn) {
      triggerProficiencySelection(profBtn.getAttribute('data-proficiency'));
      return;
    }

    const speakEl = targetEl.closest('[data-speak-word]');
    if (speakEl) {
      soundEngine.speakChinese(speakEl.getAttribute('data-speak-word'));
      return;
    }

    const themeBtn = targetEl.closest('[data-set-theme]');
    if (themeBtn) {
      const tid = themeBtn.getAttribute('data-set-theme');
      setActiveTheme(tid);
      soundEngine.playSfx('coin');
      return;
    }

    const timeModeBtn = targetEl.closest('[data-set-time-mode]');
    if (timeModeBtn) {
      setTimeMode(timeModeBtn.getAttribute('data-set-time-mode'));
      soundEngine.playSfx('click');
      return;
    }

    const phaseBtn = targetEl.closest('[data-set-day-phase]');
    if (phaseBtn) {
      setDayPhase(phaseBtn.getAttribute('data-set-day-phase'), { manual: true });
      soundEngine.playSfx('click');
      return;
    }

    const phBtn = targetEl.closest('[data-phonetic]');
    if (phBtn) {
      setPhoneticMode(phBtn.getAttribute('data-phonetic'));
      return;
    }

    const nbCatBtn = targetEl.closest('[data-nb-cat]');
    if (nbCatBtn) {
      notebookCat = nbCatBtn.getAttribute('data-nb-cat');
      renderModals(container, ui, actions);
      return;
    }

    const nQuiz = targetEl.closest('[data-news-quiz]');
    if (nQuiz && !nQuiz.hasAttribute('disabled')) {
      const [artId, optId] = nQuiz.getAttribute('data-news-quiz').split(':');
      const art = (curS.liveNews?.articles || []).find((a) => a.id === artId);
      if (art) {
        newsQuizPicked[artId] = optId;
        if (optId === art.comprehensionQuestion.correctOptionId) {
          claimNewsQuizReward(artId);
          soundEngine.playSfx('coin');
        } else {
          soundEngine.playSfx('error');
        }
        renderModals(container, ui, actions);
      }
      return;
    }

    const cTab = targetEl.closest('[data-creator-tab]');
    if (cTab) {
      creatorTab = cTab.getAttribute('data-creator-tab');
      soundEngine.speakChinese(creatorTab === 'appearance' ? '外貌' : creatorTab === 'outfit' ? '服飾' : '配飾');
      renderModals(container, ui, actions);
      return;
    }

    const cPick = targetEl.closest('[data-creator-pick]');
    if (cPick && creatorDraft) {
      const [kind, val] = cPick.getAttribute('data-creator-pick').split(':');
      let optObj = null;
      if (kind === 'gender') {
        creatorDraft.gender = val;
        optObj = GENDER_OPTIONS.find((x) => x.id === val);
      } else if (kind === 'skin') {
        optObj = SKIN_TONES.find((x) => x.id === val);
        if (optObj) creatorDraft.skinColor = optObj.hex;
      } else if (kind === 'hair') {
        creatorDraft.hairStyle = val;
        optObj = HAIRSTYLE_OPTIONS.find((x) => x.id === val);
      } else if (kind === 'hairColor') {
        optObj = HAIR_COLORS.find((x) => x.id === val);
        if (optObj) creatorDraft.hairColor = optObj.hex;
      } else if (kind === 'outfit') {
        creatorDraft.outfit = val;
        optObj = OUTFIT_OPTIONS.find((x) => x.id === val);
      } else if (kind === 'fabric') {
        optObj = FABRIC_COLORS.find((x) => x.id === val);
        if (optObj) creatorDraft.fabricColor = optObj.hex;
      } else if (kind === 'apron') {
        creatorDraft.apron = val;
        optObj = APRON_OPTIONS.find((x) => x.id === val);
      } else if (kind === 'acc') {
        creatorDraft.accessory = val;
        optObj = ACCESSORY_OPTIONS.find((x) => x.id === val);
      }
      if (optObj) {
        creatorActiveVocab = optObj;
        soundEngine.speakChinese(optObj.hanzi);
      }
      renderModals(container, ui, actions);
      return;
    }

    const act = targetEl.closest('[data-modal-action]')?.getAttribute('data-modal-action');
    if (!act) return;

    if (act === 'resume-pause') actions.onResumePause();
    else if (act === 'play-now') actions.onPlayNow();
    else if (act === 'continue-save') {
      const hasAny =
        curS.hasCreatedCharacter ||
        curS.hasReceivedStartupGrant ||
        curS.day > 1 ||
        Object.keys(curS.learnedWords || {}).length > 0;
      if (hasAny) actions.onContinueSave();
      else {
        noSaveNotice = true;
        renderModals(container, ui, actions);
      }
    } else if (act === 'speak-creator-vocab') {
      soundEngine.speakChinese(creatorActiveVocab.hanzi);
    } else if (act === 'creator-random') {
      creatorDraft = randomizePlayerAvatar();
      const h = HAIRSTYLE_OPTIONS.find((x) => x.id === creatorDraft.hairStyle) || HAIRSTYLE_OPTIONS[0];
      creatorActiveVocab = h;
      soundEngine.speakChinese(h.hanzi);
      renderModals(container, ui, actions);
    } else if (act === 'creator-done') {
      soundEngine.playSfx('coin');
      savePlayerAvatar(creatorDraft);
      creatorDraft = null;
      actions.onCreatorDone();
    } else if (act === 'grant-go-market') {
      soundEngine.playSfx('coin');
      claimStartupGrant();
      soundEngine.speakChinese('開業大吉！去批發市場進貨吧！');
      setScreen('wholesale');
    } else if (act === 'grant-stay-street') {
      soundEngine.playSfx('coin');
      claimStartupGrant();
      soundEngine.speakChinese('開業大吉！');
    } else if (act === 'claim-chest') {
      if (claimFortuneChest()) {
        chestJustOpened = true;
        soundEngine.playSfx('coin');
        soundEngine.speakChinese('恭喜！福兔開運寶箱大吉！');
        renderModals(container, ui, actions);
      }
    } else if (act === 'close-modal') {
      soundEngine.playSfx('close');
      actions.closeAllModals();
    } else if (act === 'close-briefing') {
      dismissMorningBriefing();
      actions.closeAllModals();
    } else if (act === 'briefing-go-market') {
      dismissMorningBriefing();
      actions.closeAllModals();
      setScreen('wholesale');
    } else if (act === 'refresh-news') {
      actions.onRefreshNews();
    } else if (act === 'toggle-news-py') {
      newsShowPy = !newsShowPy;
      renderModals(container, ui, actions);
    } else if (act === 'toggle-news-vi') {
      newsShowVi = !newsShowVi;
      renderModals(container, ui, actions);
    } else if (act === 'next-howto') {
      if (howToIdx < 2) {
        howToIdx += 1;
        renderModals(container, ui, actions);
      } else {
        howToIdx = 0;
        actions.closeAllModals();
      }
    } else if (act === 'toggle-bgm-quick') {
      if (curS.soundEnabled === false) toggleSound();
      const nextBgm = curS.soundEnabled !== false && curS.bgmVolume > 0.01 ? 0 : 0.6;
      soundEngine.setLiveBgmVolume(nextBgm);
      setBgmVolume(nextBgm);
      if (nextBgm > 0) soundEngine.unlockAndStartBGM(e);
    } else if (act === 'toggle-tts-quick') {
      if (curS.soundEnabled === false) toggleSound();
      const nextVoice = curS.soundEnabled !== false && curS.voiceVolume > 0.01 ? 0 : 1.0;
      soundEngine.setLiveVoiceVolume(nextVoice);
      setVoiceVolume(nextVoice);
      if (nextVoice > 0) soundEngine.speakChinese('你好！');
    } else if (act === 'toggle-vib') toggleVibration();
    else if (act === 'reset-typography') {
      applyTypographyToDom(1.0, 800);
      setFontScale(1.0);
      setFontWeight(800);
    }
    else if (act === 'toggle-spd') setGameSpeed(curS.gameSpeed === 1 ? 2 : 1);
    else if (act === 'toggle-zhuyin') toggleZhuyin();
    else if (act === 'toggle-translation') toggleTranslation();
    else if (act === 'open-day0') actions.openDay0();
    else if (act === 'open-briefing') actions.openBriefing?.();
    else if (act === 'open-roadmap') actions.openRoadmap();
    else if (act === 'open-archive') actions.openArchive();
    else if (act === 'open-howto') actions.openHowToPlay();
    else if (act === 'open-creator') {
      creatorDraft = { ...curS.playerAvatar };
      actions.openCreator();
    } else if (act === 'toggle-rename') {
      renaming = !renaming;
      renderModals(container, ui, actions);
    } else if (act === 'save-name') {
      const inp = container.querySelector('#shop-name-input');
      if (inp) setCustomShopName(inp.value);
      renaming = false;
      renderModals(container, ui, actions);
    } else if (act === 'save-byok') {
      const inp = container.querySelector('#set-futu-byok-input');
      const val = inp ? inp.value.trim() : '';
      setUserGeminiKey(val);
      byokFeedback = val
        ? '✅ Đã lưu khóa Gemini cá nhân cục bộ (không xuất vào file .json).'
        : 'Đã xóa khóa cá nhân — dùng chế độ mặc định.';
      soundEngine.playSfx('coin');
      syncOpenSettingsModal(container, getState());
    } else if (act === 'clear-byok') {
      clearUserGeminiKey();
      const inp = container.querySelector('#set-futu-byok-input');
      if (inp) inp.value = '';
      byokFeedback = '🧹 Đã xóa khóa Gemini cá nhân khỏi trình duyệt.';
      soundEngine.playSfx('click');
      syncOpenSettingsModal(container, getState());
    } else if (act === 'cloud-generate-code') {
      const nextCode = generateSyncCode();
      setLinkedSyncCode(nextCode);
      pendingCloudPull = null;
      cloudSyncFeedback = { ok: true, text: `✨ Đã tạo mã ${nextCode} — hãy sao chép lại và bấm "Lưu lên mây"!` };
      soundEngine.playSfx('coin');
      syncOpenSettingsModal(container, getState());
    } else if (act === 'cloud-copy-code') {
      const code = getLinkedSyncCode();
      if (code) {
        try {
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText(code).catch(() => {});
          }
        } catch {
          // Ignore clipboard permission errors
        }
        cloudSyncFeedback = { ok: true, text: `📋 Đã sao chép mã ${code}!` };
        soundEngine.playSfx('click');
        syncOpenSettingsModal(container, getState());
      }
    } else if (act === 'cloud-link-code') {
      const inp = container.querySelector('#set-cloud-code-input');
      const raw = normalizeSyncCode(inp?.value || '');
      if (!isValidSyncCode(raw)) {
        cloudSyncFeedback = { ok: false, text: '⚠️ Mã không hợp lệ — cần đúng dạng FT-XXXX-XXXX-XXXX.' };
        soundEngine.playSfx('error');
      } else {
        setLinkedSyncCode(raw);
        pendingCloudPull = null;
        if (inp) inp.value = '';
        cloudSyncFeedback = { ok: true, text: `🔗 Đã liên kết mã ${raw}! Bấm "Tải từ mây về" hoặc "Lưu lên mây".` };
        soundEngine.playSfx('coin');
      }
      syncOpenSettingsModal(container, getState());
    } else if (act === 'cloud-toggle-auto') {
      const next = !getAutoSyncOnDayEnd();
      setAutoSyncOnDayEnd(next);
      cloudSyncFeedback = {
        ok: true,
        text: next
          ? '🔄 Đã bật tự động lưu lên mây sau mỗi ngày bán hàng.'
          : '⏸ Đã tắt tự động lưu lên mây — bạn vẫn có thể bấm lưu thủ công.',
      };
      soundEngine.playSfx('click');
      syncOpenSettingsModal(container, getState());
    } else if (act === 'cloud-push') {
      const code = getLinkedSyncCode();
      if (!code || cloudSyncBusy) return;
      cloudSyncBusy = true;
      pendingCloudPull = null;
      syncOpenSettingsModal(container, getState());
      void pushCloudSave(getState(), { code }).then((res) => {
        cloudSyncBusy = false;
        if (res.ok) {
          cloudSyncFeedback = {
            ok: true,
            text: `✅ Đã lưu lên mây thành công lúc ${formatCloudSyncTime(res.updatedAt)} (Ngày ${res.summary?.day ?? getState().day})!`,
          };
          soundEngine.playSfx('coin');
        } else {
          cloudSyncFeedback = { ok: false, text: `⚠️ ${res.error || 'Không thể lưu lên mây.'}` };
          soundEngine.playSfx('error');
        }
        if (container.querySelector('#settings-modal-card')) {
          syncOpenSettingsModal(container, getState());
        }
      });
    } else if (act === 'cloud-pull-preview') {
      if (cloudSyncBusy) return;
      const inp = container.querySelector('#set-cloud-code-input');
      const candidate = normalizeSyncCode(inp?.value || '') || getLinkedSyncCode();
      if (!isValidSyncCode(candidate)) {
        cloudSyncFeedback = { ok: false, text: '⚠️ Hãy tạo mã hoặc nhập mã FT-XXXX-XXXX-XXXX hợp lệ trước khi tải.' };
        soundEngine.playSfx('error');
        syncOpenSettingsModal(container, getState());
        return;
      }
      cloudSyncBusy = true;
      pendingCloudPull = null;
      syncOpenSettingsModal(container, getState());
      void peekCloudSave(candidate).then((res) => {
        cloudSyncBusy = false;
        if (!res.ok) {
          cloudSyncFeedback = { ok: false, text: `⚠️ ${res.error || 'Không thể kiểm tra bản lưu trên mây.'}` };
          soundEngine.playSfx('error');
        } else if (!res.exists) {
          cloudSyncFeedback = { ok: false, text: `ℹ️ ${res.error || 'Chưa có bản lưu nào trên mây cho mã này.'}` };
          soundEngine.playSfx('click');
        } else {
          pendingCloudPull = res;
          cloudSyncFeedback = { ok: true, text: '☁️ Đã tìm thấy bản lưu trên mây — hãy xác nhận trước khi ghi đè.' };
          soundEngine.playSfx('click');
        }
        if (container.querySelector('#settings-modal-card')) {
          syncOpenSettingsModal(container, getState());
        }
      });
    } else if (act === 'cloud-pull-cancel') {
      pendingCloudPull = null;
      cloudSyncFeedback = { ok: true, text: 'Đã huỷ tải từ mây — dữ liệu trên máy giữ nguyên.' };
      soundEngine.playSfx('click');
      syncOpenSettingsModal(container, getState());
    } else if (act === 'cloud-pull-confirm') {
      if (!pendingCloudPull?.database) return;
      const pulled = pendingCloudPull;
      pendingCloudPull = null;
      setLinkedSyncCode(pulled.code);
      if (pulled.updatedAt) setLastCloudSyncAt(pulled.updatedAt);
      importSaveDatabase(pulled.database);
      cloudSyncFeedback = {
        ok: true,
        text: `✅ Đã khôi phục từ mây thành công (Ngày ${pulled.summary?.day ?? getState().day} · ${formatNTD(pulled.summary?.money ?? getState().money)})!`,
      };
      soundEngine.playSfx('coin');
      syncOpenSettingsModal(container, getState());
    } else if (act === 'export-save') {
      try {
        const jsonStr = exportSaveJson(curS);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `taiwan-zahuodian-day${curS.day}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        saveIoFeedback = { ok: true, text: `✅ Đã xuất file lưu taiwan-zahuodian-day${curS.day}.json!` };
        soundEngine.playSfx('coin');
      } catch {
        saveIoFeedback = { ok: false, text: '⚠️ Không thể xuất file lưu trên trình duyệt này.' };
        soundEngine.playSfx('error');
      }
      syncOpenModalSaveStatus(container, getState());
    } else if (act === 'import-save') {
      const fileInput = container.querySelector('#import-save-file-input');
      if (fileInput) fileInput.click();
    } else if (act === 'ask-reset') {
      confirmReset = true;
      renderModals(container, ui, actions);
    } else if (act === 'cancel-reset') {
      confirmReset = false;
      renderModals(container, ui, actions);
    } else if (act === 'confirm-reset') {
      void (async () => {
        confirmReset = false;
        resetModalTransientState();
        await hardResetGame();
        actions.onAfterReset();
      })();
    } else if (act === 'close-chapter') {
      dismissChapterCutscene();
    } else if (act === 'dismiss-futu-coach') {
      soundEngine.playSfx('click');
      actions.onDismissFutuCoach?.();
    }
  };
}
