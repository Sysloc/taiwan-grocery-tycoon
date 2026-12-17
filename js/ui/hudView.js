import { checkStageEligibility, getStageMeta } from '../data/narrative.js';
import { escapeHtml, formatNTD } from '../core/format.js';
import { soundEngine } from '../core/soundEngine.js';
import {
  cycleDayPhase,
  getCurrentTocflMeta,
  getState,
  getTotalTocflVocabCount,
  setScreen,
  toggleSound,
  upgradeStore,
} from '../core/state.js';
import { getDayPhaseMeta, getThemeById } from '../themes/themeRegistry.js';
import { renderCalendarIconSvg, renderEmbossedNtdCoinSvg } from './svgArt.js';

export function renderHud(container, callbacks) {
  const s = getState();
  const tocflTotal = getTotalTocflVocabCount(s);
  const tocflMeta = getCurrentTocflMeta(s);
  const stageMeta = getStageMeta(s.storeTier);
  const elig = checkStageEligibility(s);
  const tierSignLabel = (s.customShopName || '').trim() || stageMeta.storeTypeHanzi;
  const completedQuestsCount = (s.dailyQuests || []).filter((q) => q.completed).length;
  const allQuestsDone = completedQuestsCount === 3;
  const allQuestsReady = allQuestsDone && !s.chestClaimedToday;
  const theme = getThemeById(s.activeThemeId);
  const phaseMeta = getDayPhaseMeta(s.dayPhase || 'morning');
  const seasonShort =
    theme.seasonShort ||
    (theme.id === 'christmas' ? '冬季' : theme.id === 'lunar-new-year' ? '春季' : '老街');

  const canUpgrade = elig.canUpgrade;
  const nextStage = elig.nextStage;
  const repTarget = stageMeta.targetRep ?? stageMeta.repGoal ?? 700;
  const wordsTarget = stageMeta.targetWords ?? stageMeta.wordsGoal ?? 150;

  container.className = 'app-header-floating';
  container.innerHTML = `
    <div class="hud-inner">
      <!-- Clean Single-Row Floating HUD (Zero overlap on all screens) -->
      <div class="hud-row-single">
        <div class="hud-group-nowrap">
          <div class="wood-frame-pill hud-interactive">
            ${renderEmbossedNtdCoinSvg()}
            <div class="wood-parchment-well" style="font-size:15px;">${escapeHtml(formatNTD(s.money))}</div>
          </div>

          ${
            s.currentScreen !== 'street' && s.currentScreen !== 'shop'
              ? `<button type="button" data-action="go-street" aria-label="Về Phố Cổ 老街" class="hud-soft-pill hud-home-pill" style="background:#FFF9EB;color:#2A180D;font-size:14px;">🏠 <span class="font-hanzi hud-home-label">老街</span></button>`
              : ''
          }
        </div>

        <div class="hud-group-nowrap">
          <div class="scroll-day-banner hud-interactive" title="Ngày hiện tại">
            <div class="scroll-cylinder"></div>
            <div class="scroll-paper" style="font-size:15px;">
              ${renderCalendarIconSvg()}
              <span class="font-hanzi">第 ${s.day} 天</span>
            </div>
            <div class="scroll-cylinder"></div>
          </div>

          <button type="button" data-action="cycle-day-phase" aria-label="Đổi mùa và thời gian sáng tối" class="hud-soft-pill hud-hide-portrait-xs" style="background:#E0F2FE;color:#0369A1;font-size:14px;" title="Mùa & Trời sáng/tối (${escapeHtml(theme.labelVi)} · ${phaseMeta.range}) — Bấm để đổi sáng/tối">
            <span>${theme.badgeEmoji}</span>
            <span class="font-hanzi hud-label-desktop">${seasonShort}</span>
            <span>${phaseMeta.emoji}</span>
          </button>

          <button type="button" data-action="open-quests" aria-label="Mở Nhiệm vụ ngày" class="hud-soft-pill ${allQuestsReady ? 'animate-chest-pulse' : ''}" style="background:${allQuestsReady ? '#F2B749' : allQuestsDone ? '#E6F7EF' : '#FFF9EB'};color:${allQuestsDone && !allQuestsReady ? '#145A3E' : '#2A180D'};font-size:14px;" title="Nhiệm vụ ngày (今日任務) — Tự động cộng thưởng ngay khi hoàn thành">
            <span>${allQuestsReady ? '🎁' : allQuestsDone ? '✅' : '📋'}</span>
            <span>${completedQuestsCount}/3</span>
          </button>

          <button type="button" data-action="open-futu" aria-label="Hỏi trợ lý AI Phúc Thỏ 問福兔" class="hud-soft-pill futu-hud-trigger" style="background:#FEF3C7;color:#7C2D12;border-color:#B45309;font-size:14px;" title="Hỏi trợ lý AI Phúc Thỏ (問福兔) — Gia sư TOCFL &amp; Cố vấn tiệm">
            <span>🐰</span>
            <span class="font-hanzi hud-label-desktop">問福兔</span>
          </button>

          <button type="button" data-action="open-notebook" aria-label="Mở Sổ từ vựng 生詞本" class="hud-soft-pill" style="background:#E6F7EF;color:#145A3E;font-size:14px;" title="${escapeHtml(tocflMeta.tocflLabel)} · Tích luỹ ${tocflTotal.toLocaleString()}/${wordsTarget.toLocaleString()} từ TOCFL — Bấm mở 生詞本">
            <span>📖</span>
            <span class="hud-label-compact">${escapeHtml(tocflMeta.tocflCode)}</span>
            <span class="font-hanzi hud-label-compact">· ${tocflTotal.toLocaleString()}字</span>
          </button>

          ${
            s.storeTier >= 7
              ? `<button type="button" data-action="open-livestream" aria-label="Mở Phòng Livestream" class="hud-soft-pill" style="background:#CCFBF1;color:#0F766E;font-size:13.5px;" title="Mở Phòng Livestream (GĐ7 · 直播帶貨)">📺 <span class="font-hanzi hud-label-desktop">直播間</span></button>`
              : ''
          }
          ${
            s.storeTier >= 8
              ? `<button type="button" data-action="open-b2b" aria-label="Mở Đàm phán Thương mại B2B" class="hud-soft-pill" style="background:#DBEAFE;color:#1E3A8A;font-size:13.5px;" title="Mở Đàm phán Xuất khẩu B2B (GĐ8 · 貿易總部)">🌐 <span class="font-hanzi hud-label-desktop">貿易</span></button>`
              : ''
          }

          <button type="button" data-action="open-npc" aria-label="Mở Khách quen và Cốt truyện" class="hud-soft-pill hud-hide-portrait" style="background:#FDECEC;color:#991B1B;font-size:14px;" title="Khách quen & Cốt truyện (熟客)">
            <span>💛</span>
            <span class="font-hanzi hud-label-desktop">熟客</span>
          </button>

          <button type="button" data-action="open-newspaper" aria-label="Mở Báo Phố Cổ 老街日報" class="hud-soft-pill font-hanzi" style="background:#FFF9EB;color:#2A180D;font-size:14px;" title="Đọc Báo Phố Cổ — Tin VnExpress Việt Nam (老街日報)">
            <span>📰</span>
            <span class="hud-label-desktop">老街日報</span>
          </button>

          <button type="button" data-action="open-archive" aria-label="Mở Kho Cốt truyện 9 Chương" class="hud-soft-pill hud-hide-portrait" style="background:#FCECEB;color:#C83E37;font-size:14px;" title="Kho Cốt truyện 9 Chương (老街編年史)">
            📜 ${s.storeTier}/9
          </button>

          <span class="hud-soft-pill hud-hide-tablet" style="background:#FFF9EB;color:#B45309;font-size:14px;cursor:default;" title="Đánh giá tiệm & Uy tín ${s.reputation}/${repTarget}">
            ★ ${Number(s.storeRating ?? 3.0).toFixed(1)}
          </span>
        </div>

        <div class="hud-group-nowrap">
          ${
            canUpgrade && nextStage
              ? `<button type="button" data-action="upgrade-store" aria-label="Nâng cấp lên ${nextStage.badgeLabel}" class="hud-soft-pill animate-chest-pulse" style="background:#1B7A56;color:#FFFDF7;font-size:14px;">🎉 Lên ${nextStage.badgeLabel}!</button>`
              : ''
          }

          <button type="button" data-action="open-roadmap" aria-label="Mở Lộ trình 9 Giai Đoạn" class="wood-plaque hud-hide-portrait-xs" title="Uy tín ${s.reputation}/${repTarget} · Mở Lộ trình 9 Giai Đoạn (GĐ1 → GĐ9)">
            <span class="font-signboard" style="font-size:15px;">${theme.badgeEmoji} ${escapeHtml(tierSignLabel.replace('九五至尊 · ', ''))}</span>
            <span class="rosette-lv">${stageMeta.badgeLabel}</span>
          </button>

          <button type="button" data-action="toggle-sound" aria-label="${s.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}" class="wood-circle-btn hud-hide-portrait" title="${s.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}">
            ${s.soundEnabled ? '🔊' : '🔇'}
          </button>

          <button type="button" data-action="toggle-fullscreen" aria-label="Chế độ toàn màn hình" class="wood-circle-btn hud-mobile-fs-btn" title="Toàn màn hình / Xoay ngang (Fullscreen)">
            ⛶
          </button>

          <button type="button" data-action="open-settings" aria-label="Mở Cài đặt" class="wood-circle-btn" title="Cài đặt (設置): 注音, Tốc độ, Nhập môn, Lưu dữ liệu">
            ⚙️
          </button>
        </div>
      </div>
    </div>
  `;

  container.onclick = (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    if (action === 'go-street') {
      if (s.currentScreen !== 'shop') setScreen('street');
    } else if (action === 'cycle-day-phase') {
      cycleDayPhase();
    } else if (action === 'open-newspaper') {
      soundEngine.playSfx('open');
      callbacks.onOpenNewspaper?.();
    } else if (action === 'open-roadmap') {
      soundEngine.playSfx('open');
      callbacks.onOpenRoadmap?.();
    } else if (action === 'open-archive') {
      soundEngine.playSfx('open');
      callbacks.onOpenArchive?.();
    } else if (action === 'upgrade-store') {
      if (upgradeStore()) soundEngine.playSfx('coin');
    } else if (action === 'open-quests') {
      soundEngine.playSfx('open');
      callbacks.onOpenQuests();
    } else if (action === 'open-futu') {
      soundEngine.playSfx('open');
      callbacks.onOpenFutu?.();
    } else if (action === 'open-notebook') {
      soundEngine.playSfx('open');
      callbacks.onOpenNotebook();
    } else if (action === 'open-livestream') {
      if (s.currentScreen !== 'shop') {
        soundEngine.playSfx('open');
        setScreen('livestream');
      }
    } else if (action === 'open-b2b') {
      if (s.currentScreen !== 'shop') {
        soundEngine.playSfx('open');
        setScreen('b2b');
      }
    } else if (action === 'open-npc') {
      soundEngine.playSfx('open');
      callbacks.onOpenNpc();
    } else if (action === 'toggle-sound') {
      toggleSound();
    } else if (action === 'toggle-fullscreen') {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          void document.documentElement
            .requestFullscreen()
            .then(() => {
              if (screen.orientation?.lock) {
                return screen.orientation.lock('landscape').catch(() => {});
              }
            })
            .catch(() => {});
        } else if (document.fullscreenElement && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        }
      } catch {
        // Ignore unsupported Fullscreen/Orientation API
      }
    } else if (action === 'open-settings') {
      soundEngine.playSfx('open');
      callbacks.onOpenSettings();
    }
  };
}
