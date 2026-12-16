import { formatNTD } from '../core/format.js';
import { soundEngine } from '../core/soundEngine.js';
import {
  closeStoryReplay,
  dismissChapterCutscene,
  getState,
  openStoryChapter,
  upgradeStore,
} from '../core/state.js';
import {
  checkStageEligibility,
  getNextStageMeta,
  getStageMeta,
  getTotalTocflVocabCount,
  NPC_MAP,
  STORE_STAGES,
} from '../data/narrative.js';
import { renderArchitecturalFacadeSvg } from './buildingFacades.js';
import {
  renderFullBodyPersonSvg,
  renderLuckyRabbitSvg,
  renderPlayerAvatarSvg,
} from './svgArt.js';

let cutsceneShowPinyin = true;
let cutsceneActiveVocabIdx = 0;
let roadmapSelectedStage = null;

export function resetStoryViewSession() {
  cutsceneActiveVocabIdx = 0;
  roadmapSelectedStage = 1;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCastRowHtml(featuredCast, s, stageNumber) {
  const npcsToShow = (featuredCast || [])
    .filter((id) => id !== 'jinlu' && id !== 'futu' && NPC_MAP[id])
    .slice(0, 4);

  const playerHtml = `
    <div style="display:flex;flex-direction:column;align-items:center;">
      ${renderPlayerAvatarSvg(s.playerAvatar, { size: 70, facing: 'right', showShadow: false })}
      <span class="badge-pill font-hanzi" style="background:#FFFDF7;font-size:10px;padding:1px 7px;margin-top:-6px;">錦祿</span>
    </div>
  `;

  const rabbitHtml = `
    <div style="display:flex;flex-direction:column;align-items:center;">
      ${renderLuckyRabbitSvg({
        mood: 'cheering',
        size: 'sm',
        showBubble: true,
        bubbleText: stageNumber >= 9 ? '九五至尊！' : `恭喜 GĐ${stageNumber}！`,
        hasCrown: stageNumber >= 9,
      })}
      <span class="badge-pill font-hanzi" style="background:#FEF3C7;font-size:10px;padding:1px 7px;margin-top:-4px;">福兔</span>
    </div>
  `;

  const npcHtml = npcsToShow
    .map((id) => {
      const npc = NPC_MAP[id];
      return `
        <div style="display:flex;flex-direction:column;align-items:center;">
          ${renderFullBodyPersonSvg(npc, { size: 66, walking: false, facing: 'left' })}
          <span class="badge-pill font-hanzi" style="background:#FFFDF7;font-size:10px;padding:1px 7px;margin-top:-6px;">${npc.hanzi}</span>
        </div>
      `;
    })
    .join('');

  return `${playerHtml}${rabbitHtml}${npcHtml}`;
}

export function renderStoryCutsceneModal(container, callbacks = {}) {
  const s = getState();
  const isReplay = Boolean(s.replayingChapterId);
  const stageNum = s.replayingChapterId || s.pendingChapterCutscene;
  if (!stageNum) return false;

  const stageMeta = getStageMeta(stageNum);
  const ch = stageMeta.chapter;
  const vocabList = ch.keyVocab || [];
  if (cutsceneActiveVocabIdx >= vocabList.length) cutsceneActiveVocabIdx = 0;
  const activeVocab = vocabList[cutsceneActiveVocabIdx] || vocabList[0];

  const fireworksSvg = `
    <svg viewBox="0 0 900 180" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0.85;">
      <g stroke="#FDE047" stroke-width="2.4" stroke-linecap="round">
        <circle cx="95" cy="48" r="22" fill="none" stroke-dasharray="4 7"/>
        <circle cx="805" cy="46" r="26" fill="none" stroke-dasharray="4 7" stroke="#FB7185"/>
        <circle cx="240" cy="34" r="14" fill="none" stroke-dasharray="3 6" stroke="#38BDF8"/>
        <circle cx="660" cy="38" r="16" fill="none" stroke-dasharray="3 6" stroke="#FACC15"/>
      </g>
      <circle cx="150" cy="24" r="7" fill="#D93829" stroke="#4A3525" stroke-width="1.8"/>
      <circle cx="310" cy="20" r="7" fill="#F2B749" stroke="#4A3525" stroke-width="1.8"/>
      <circle cx="590" cy="20" r="7" fill="#F2B749" stroke="#4A3525" stroke-width="1.8"/>
      <circle cx="750" cy="24" r="7" fill="#D93829" stroke="#4A3525" stroke-width="1.8"/>
    </svg>
  `;

  const isAlreadyOpen = Boolean(container.querySelector('.story-cutscene-shell'));
  const popCls = isAlreadyOpen ? '' : 'animate-pop-in';

  container.innerHTML = `
    <div class="modal-backdrop story-cutscene-backdrop" style="z-index:65;padding:10px;">
      <div class="retro-card story-cutscene-shell ${popCls}" role="dialog" aria-modal="true">
        <!-- Top Crimson & Gold Scroll Header -->
        <div class="modal-header story-cutscene-header">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0;">
            <span class="badge-pill font-hanzi" style="background:#F2B749;color:#3B2313;font-size:12px;">
              ${escapeHtml(ch.actTitle_vi)}
            </span>
            <span class="badge-pill" style="background:#DBEAFE;color:#1E3A8A;font-size:12px;">
              🎓 ${escapeHtml(stageMeta.tocflLabel)}
            </span>
            <span class="font-signboard" style="font-size:clamp(15px,1.6vw,21px);font-weight:900;color:#FFF9DB;">
              🏮 ${escapeHtml(ch.title_zh)} · ${escapeHtml(ch.title_vi)}
            </span>
          </div>
          <div class="hud-group" style="gap:6px;flex-shrink:0;">
            <button type="button" data-story-action="toggle-pinyin" class="btn-3d ${cutsceneShowPinyin ? 'btn-gold' : 'btn-cream'}" style="padding:4px 10px;font-size:12px;">
              Pinyin ${cutsceneShowPinyin ? 'ON' : 'OFF'}
            </button>
            <button type="button" data-story-action="speak-story" class="btn-3d btn-jade" style="padding:4px 12px;font-size:12px;">
              🔊 Nghe kể chuyện
            </button>
            ${isReplay ? `<button type="button" data-story-action="close-replay" class="btn-3d btn-cream" style="padding:4px 10px;font-size:12px;">✕</button>` : ''}
          </div>
        </div>

        <!-- Center Illustrated Diorama (Storefront + Featured Cast + Fireworks) -->
        <div class="story-cutscene-diorama">
          ${fireworksSvg}
          <div class="story-diorama-storefront">
            ${renderArchitecturalFacadeSvg('shop', {
              shopName: stageMeta.storeTypeHanzi,
              tier: stageMeta.stage,
              unlockedLuckyCharms: s.unlockedLuckyCharms || [],
              dayPhase: stageMeta.stage === 5 ? 'night' : 'sunset',
            })}
          </div>
          <div class="story-diorama-cast">
            ${renderCastRowHtml(ch.featuredCast, s, stageMeta.stage)}
          </div>
          <div class="story-stage-ribbon font-signboard">
            <span style="font-size:12px;opacity:0.9;">${stageMeta.badgeLabel}</span>
            <span class="font-hanzi" style="font-size:17px;">${escapeHtml(stageMeta.storeTypeHanzi)}</span>
            <span style="font-size:11px;">${escapeHtml(stageMeta.storeTypeVi)}</span>
          </div>
        </div>

        <!-- Dual-Language Storybook Panel (Strictly Zero Scroll) -->
        <div class="story-cutscene-body">
          <!-- Left: Traditional Chinese Narrative + Interactive Key Vocab Chips -->
          <div class="retro-card-sm story-lang-panel" style="background:#FFFDF7;">
            <div class="flex-row-between" style="margin-bottom:4px;">
              <span class="badge-pill font-hanzi" style="background:#FCECEB;color:#C83E37;font-size:11px;">📜 老街編年史 · 繁體中文</span>
              <span style="font-size:11px;font-weight:800;color:var(--accent-jade);">${escapeHtml(ch.pinyin)}</span>
            </div>
            <p class="font-hanzi story-zh-text">${escapeHtml(ch.storyText_zh)}</p>
            ${cutsceneShowPinyin ? `<p class="story-phonetic-line">${escapeHtml(ch.storyPinyin)}</p>` : ''}
            ${s.showZhuyin ? `<p class="font-hanzi story-zhuyin-line">${escapeHtml(ch.storyZhuyin)}</p>` : ''}

            <div class="story-vocab-box">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11px;font-weight:900;color:#7C2D12;">✨ Từ khóa:</span>
                ${vocabList
                  .map(
                    (v, idx) => `
                  <button type="button" data-story-vocab="${idx}" class="btn-3d ${idx === cutsceneActiveVocabIdx ? 'btn-gold' : 'btn-cream'} font-hanzi" style="padding:3px 9px;font-size:12px;">
                    🔊 ${escapeHtml(v.hanzi)}
                  </button>
                `
                  )
                  .join('')}
              </div>
              ${
                activeVocab
                  ? `<div style="font-size:12px;margin-top:4px;font-weight:800;color:#3B2313;">
                      <span class="font-hanzi" style="color:#C83E37;">${escapeHtml(activeVocab.hanzi)}</span>
                      · <span style="color:#1B7A56;">${escapeHtml(activeVocab.pinyin)}</span>
                      ${s.showZhuyin ? ` · <span class="font-hanzi">${escapeHtml(activeVocab.zhuyin)}</span>` : ''}
                      → <span>${escapeHtml(activeVocab.meaning_vi)}</span>
                    </div>`
                  : ''
              }
            </div>
          </div>

          <!-- Right: Vietnamese Translation + New Unlocks Box -->
          <div class="story-right-col">
            <div class="retro-card-sm story-lang-panel" style="background:#FAF3E0;flex:1;">
              <span class="badge-pill" style="background:#FEF3C7;font-size:11px;margin-bottom:4px;">🇻🇳 Lời kể Tiếng Việt</span>
              <p class="story-vi-text">${escapeHtml(ch.storyText_vi)}</p>
            </div>
            <div class="retro-card-sm story-unlocks-card">
              <div class="flex-row-between" style="margin-bottom:4px;">
                <span class="font-signboard" style="font-size:13px;color:#1B7A56;">🎁 Mở khóa mới (新解鎖功能)</span>
                ${
                  !isReplay && (stageMeta.milestoneBonus?.money > 0 || stageMeta.milestoneBonus?.reputation > 0)
                    ? `<span class="badge-pill" style="background:#FEF3C7;color:#B45309;font-size:11px;">+${formatNTD(stageMeta.milestoneBonus.money)} &amp; +${stageMeta.milestoneBonus.reputation} Uy tín</span>`
                    : ''
                }
              </div>
              <ul class="story-unlock-list">
                ${(ch.unlockHighlights_vi || []).map((line) => `<li>✓ ${escapeHtml(line)}</li>`).join('')}
              </ul>
            </div>
          </div>
        </div>

        <!-- Bottom Action Bar -->
        <div class="story-cutscene-footer">
          <button type="button" data-story-action="speak-story" class="btn-3d btn-gold" style="padding:8px 16px;font-size:13px;">
            🔊 Nghe giọng Đài Loan (zh-TW)
          </button>
          <button type="button" data-story-action="${isReplay ? 'close-replay' : 'finish-cutscene'}" class="btn-3d btn-jade" style="padding:9px 24px;font-size:15px;">
            ${isReplay ? 'Đóng chương truyện ✕' : `Bắt đầu hành trình ${stageMeta.badgeLabel} →`}
          </button>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-story-vocab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-story-vocab'));
      cutsceneActiveVocabIdx = idx;
      const v = vocabList[idx];
      if (v) soundEngine.speakChinese(v.hanzi);
      renderStoryCutsceneModal(container, callbacks);
    });
  });

  container.querySelectorAll('[data-story-action="speak-story"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playSfx('click');
      soundEngine.speakChinese(ch.storyText_zh);
    });
  });

  container.querySelector('[data-story-action="toggle-pinyin"]')?.addEventListener('click', () => {
    soundEngine.playSfx('click');
    cutsceneShowPinyin = !cutsceneShowPinyin;
    renderStoryCutsceneModal(container, callbacks);
  });

  container.querySelectorAll('[data-story-action="close-replay"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playSfx('close');
      closeStoryReplay();
      callbacks.onRenderAll?.();
    });
  });

  container.querySelector('[data-story-action="finish-cutscene"]')?.addEventListener('click', () => {
    soundEngine.playSfx('coin');
    dismissChapterCutscene();
    callbacks.onAfterCutsceneDismiss?.(stageNum);
    callbacks.onRenderAll?.();
  });

  return true;
}

export function renderRoadmapModal(container, callbacks = {}) {
  const s = getState();
  const elig = checkStageEligibility(s);
  const currentStage = s.storeTier || 1;
  if (!roadmapSelectedStage || roadmapSelectedStage < 1 || roadmapSelectedStage > 9) {
    roadmapSelectedStage = currentStage;
  }
  const sel = getStageMeta(roadmapSelectedStage);
  const selNext = getNextStageMeta(sel.stage);
  const unlocked = sel.stage <= currentStage;
  const isCompletedStage = sel.stage < currentStage;
  const tocflTotal = getTotalTocflVocabCount(s);
  const targetRep = sel.targetRep ?? sel.repGoal ?? sel.reqRep ?? 0;
  const targetMoney = sel.targetMoney ?? sel.moneyGoal ?? sel.reqMoney ?? 0;
  const targetWords = sel.targetWords ?? sel.wordsGoal ?? sel.reqWords ?? 0;
  const repPct = targetRep > 0 ? Math.min(100, Math.round((s.reputation / targetRep) * 100)) : 100;
  const moneyPct = targetMoney > 0 ? Math.min(100, Math.round((s.money / targetMoney) * 100)) : 100;
  const wordsPct = targetWords > 0 ? Math.min(100, Math.round((tocflTotal / targetWords) * 100)) : 100;

  const targetHeadingHtml = selNext
    ? `Chỉ tiêu hoàn thành ${sel.badgeLabel} (Đạt 100% để mở ${selNext.badgeLabel} · <span class="font-hanzi">${escapeHtml(selNext.storeTypeHanzi)}</span>):`
    : `Chỉ tiêu hoàn thành ${sel.badgeLabel} (Đỉnh cao TOCFL C2 · <span class="font-hanzi">九五至尊</span>):`;
  const lockedNoticeHtml = !unlocked
    ? `<div class="badge-pill" style="background:#FEF3C7;color:#92400E;font-size:11.5px;padding:3px 9px;align-self:flex-start;">🔒 Mở khoá sau khi hoàn thành GĐ${sel.stage - 1}</div>`
    : '';

  const isAlreadyOpen = Boolean(container.querySelector('.roadmap-modal-shell'));
  const popCls = isAlreadyOpen ? '' : 'animate-pop-in';

  container.innerHTML = `
    <div class="modal-backdrop" style="z-index:55;padding:10px;">
      <div class="retro-card roadmap-modal-shell ${popCls}" role="dialog" aria-modal="true">
        <div class="modal-header" style="background:#5C3A21;padding:10px 18px;">
          <span class="font-signboard" style="font-size:19px;font-weight:900;color:#F2B749;">
            🏛️ 九階商業帝國藍圖 · Lộ Trình 9 Giai Đoạn (GĐ1 → GĐ9)
          </span>
          <div class="hud-group" style="gap:8px;">
            <button type="button" data-roadmap-action="open-archive" class="btn-3d btn-gold" style="padding:5px 12px;font-size:12px;">
              📖 Cốt truyện (${currentStage}/9)
            </button>
            <button type="button" data-roadmap-action="close" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
          </div>
        </div>

        <div class="roadmap-modal-body">
          <!-- Horizontal 9-Node Evolution Timeline -->
          <div class="roadmap-timeline-grid">
            ${STORE_STAGES.map((st) => {
              const isDone = st.stage < currentStage;
              const isCur = st.stage === currentStage;
              const isSel = st.stage === sel.stage;
              const statusIcon = isDone ? '✓' : isCur ? '★' : '🔒';
              return `
                <button type="button" data-roadmap-stage="${st.stage}" class="roadmap-node ${isSel ? 'selected' : ''} ${isCur ? 'current' : ''} ${isDone ? 'done' : ''}">
                  <span class="roadmap-node-badge">${st.badgeLabel} · ${escapeHtml(st.tocflCode)}</span>
                  <span class="roadmap-node-circle">${statusIcon}</span>
                  <span class="font-hanzi roadmap-node-hz">${escapeHtml(st.storeTypeHanzi.replace('九五至尊 · ', ''))}</span>
                </button>
              `;
            }).join('')}
          </div>

          <!-- Selected Stage Detail Panel (2 Columns, Zero Scroll) -->
          <div class="roadmap-detail-grid">
            <div class="retro-card-sm" style="padding:12px 14px;background:#FFFDF7;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
              <div>
                <div class="flex-row-between">
                  <span class="badge-pill" style="background:${isCompletedStage ? '#DCFCE7' : unlocked ? '#E0F2FE' : '#FEF3C7'};color:${isCompletedStage ? '#15803D' : unlocked ? '#0369A1' : '#B45309'};">
                    ${isCompletedStage ? `✓ Đã hoàn thành · ${sel.badgeLabel}` : unlocked ? `★ Đang ở ${sel.badgeLabel}` : `🔒 Chưa mở khoá · ${sel.badgeLabel}`}
                  </span>
                  <span class="badge-pill" style="background:#DBEAFE;color:#1E3A8A;font-size:11px;">🎓 ${escapeHtml(sel.tocflLabel)}</span>
                </div>
                <div class="font-signboard" style="font-size:21px;font-weight:900;color:#C83E37;margin-top:4px;">
                  ${escapeHtml(sel.storeTypeHanzi)} · ${escapeHtml(sel.storeTypeVi)}
                </div>
                <div style="font-size:13px;font-weight:800;color:#1B7A56;">${escapeHtml(sel.chapter.title_vi)}</div>
                <p style="font-size:12.5px;line-height:1.45;margin:6px 0 0;">${escapeHtml(sel.chapter.storyText_vi)}</p>
              </div>

              <div class="stack-sm">
                ${lockedNoticeHtml}
                <div style="font-size:12px;font-weight:900;color:#5C3A21;">${targetHeadingHtml}</div>
                <div>
                  <div class="flex-row-between" style="font-size:12px;font-weight:800;">
                    <span>⭐ Uy tín: ${s.reputation.toLocaleString('en-US')} / ${targetRep.toLocaleString('en-US')}</span>
                    <span>${repPct}%</span>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${repPct}%;background:#F59E0B;"></div></div>
                </div>
                <div>
                  <div class="flex-row-between" style="font-size:12px;font-weight:800;">
                    <span>💰 Vốn: ${formatNTD(s.money)} / ${formatNTD(targetMoney)}</span>
                    <span>${moneyPct}%</span>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${moneyPct}%;background:#1B7A56;"></div></div>
                </div>
                <div>
                  <div class="flex-row-between" style="font-size:12px;font-weight:800;">
                    <span>📚 Từ vựng TOCFL 3 tầng: ${tocflTotal.toLocaleString('en-US')} / ${targetWords.toLocaleString('en-US')} từ</span>
                    <span>${wordsPct}%</span>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${wordsPct}%;background:#0284C7;"></div></div>
                </div>
              </div>
            </div>

            <div class="retro-card-sm" style="padding:12px 14px;background:#FAF3E0;display:flex;flex-direction:column;justify-content:space-between;gap:8px;">
              <div>
                <div class="font-signboard" style="font-size:15px;color:#1B7A56;margin-bottom:6px;">✨ Đặc quyền &amp; Mở khóa tại ${sel.badgeLabel}</div>
                <ul class="story-unlock-list" style="font-size:12.5px;gap:5px;">
                  ${(sel.chapter.unlockHighlights_vi || []).map((u) => `<li>✓ ${escapeHtml(u)}</li>`).join('')}
                </ul>
                <div class="retro-card-sm" style="padding:8px 10px;margin-top:8px;background:#FFFDF7;">
                  <div style="font-size:11px;font-weight:900;color:#7C2D12;">Từ khóa cốt truyện (${sel.badgeLabel}):</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
                    ${(sel.chapter.keyVocab || [])
                      .map(
                        (v) => `<span class="badge-pill font-hanzi" style="background:#FEF3C7;font-size:11px;">${escapeHtml(v.hanzi)} · ${escapeHtml(v.meaning_vi)}</span>`
                      )
                      .join('')}
                  </div>
                </div>
              </div>

              <div class="flex-row-between" style="gap:8px;">
                ${
                  elig.canUpgrade && (sel.stage === currentStage || elig.nextStage?.stage === sel.stage)
                    ? `<button type="button" data-roadmap-action="upgrade-now" class="btn-3d btn-gold" style="flex:1;padding:9px 14px;">🚀 Đủ điều kiện — Mở khoá ${elig.nextStage?.badgeLabel}!</button>`
                    : unlocked
                      ? `<button type="button" data-roadmap-replay="${sel.stage}" class="btn-3d btn-jade" style="flex:1;padding:9px 14px;">📖 Xem lại Chương ${sel.stage} (${sel.storeTypeHanzi})</button>`
                      : `<div class="badge-pill" style="flex:1;justify-content:center;padding:8px;background:#FFFDF7;">Mở khoá sau khi hoàn thành GĐ${sel.stage - 1}!</div>`
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-roadmap-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playSfx('click');
      roadmapSelectedStage = Number(btn.getAttribute('data-roadmap-stage'));
      renderRoadmapModal(container, callbacks);
    });
  });

  container.querySelector('[data-roadmap-action="open-archive"]')?.addEventListener('click', () => {
    soundEngine.playSfx('open');
    callbacks.onOpenArchive?.();
  });

  container.querySelector('[data-roadmap-action="close"]')?.addEventListener('click', () => {
    soundEngine.playSfx('close');
    callbacks.onClose?.();
  });

  container.querySelector('[data-roadmap-action="upgrade-now"]')?.addEventListener('click', () => {
    if (upgradeStore()) {
      soundEngine.playSfx('coin');
      callbacks.onClose?.();
    }
  });

  container.querySelector('[data-roadmap-replay]')?.addEventListener('click', (e) => {
    const stageId = Number(e.currentTarget.getAttribute('data-roadmap-replay'));
    soundEngine.playSfx('open');
    callbacks.onClose?.();
    openStoryChapter(stageId);
  });
}

export function renderChronicleArchiveModal(container, callbacks = {}) {
  const s = getState();
  const currentStage = s.storeTier || 1;

  const isAlreadyOpen = Boolean(container.querySelector('.archive-modal-shell'));
  const popCls = isAlreadyOpen ? '' : 'animate-pop-in';

  container.innerHTML = `
    <div class="modal-backdrop" style="z-index:55;padding:10px;">
      <div class="retro-card archive-modal-shell ${popCls}">
        <div class="modal-header" style="background:#C83E37;padding:10px 18px;">
          <span class="font-signboard" style="font-size:19px;font-weight:900;color:#FFF9DB;">
            📖 老街編年史 · Kho Cốt Truyện 9 Chương (${currentStage}/9 đã mở)
          </span>
          <div class="hud-group" style="gap:8px;">
            <button type="button" data-archive-action="open-roadmap" class="btn-3d btn-gold" style="padding:5px 12px;font-size:12px;">
              🏛️ Lộ trình 9 GĐ
            </button>
            <button type="button" data-archive-action="close" class="btn-3d btn-cream" style="padding:4px 10px;">✕</button>
          </div>
        </div>

        <div class="archive-grid-3x3">
          ${STORE_STAGES.map((st) => {
            const unlocked = st.stage <= currentStage;
            return `
              <div class="retro-card-sm archive-chapter-card ${unlocked ? 'unlocked' : 'locked'}">
                <div class="flex-row-between">
                  <span class="badge-pill font-hanzi" style="background:${unlocked ? '#DCFCE7' : '#E2E8F0'};color:${unlocked ? '#15803D' : '#475569'};font-size:11px;">
                    ${unlocked ? `✓ ${st.badgeLabel}` : `🔒 ${st.badgeLabel}`} · ${escapeHtml(st.tocflCode)}
                  </span>
                  <span style="font-size:10px;font-weight:800;opacity:0.75;">Hồi ${st.chapter.act === 1 ? 'I' : st.chapter.act === 2 ? 'II' : 'III'}</span>
                </div>
                <div class="font-hanzi" style="font-size:15px;font-weight:900;color:${unlocked ? '#C83E37' : '#64748B'};margin-top:3px;">
                  ${escapeHtml(st.storeTypeHanzi)}
                </div>
                <div style="font-size:12px;font-weight:800;color:#3B2313;line-height:1.25;">
                  ${unlocked ? escapeHtml(st.chapter.title_vi) : `Mở tại ${st.reqRep.toLocaleString('en-US')} Uy tín · ${formatNTD(st.reqMoney)} · ${st.reqWords} từ`}
                </div>
                <div style="margin-top:auto;display:flex;gap:6px;padding-top:4px;">
                  ${
                    unlocked
                      ? `<button type="button" data-archive-read="${st.stage}" class="btn-3d btn-jade" style="flex:1;padding:5px 8px;font-size:12px;">📖 Đọc Chương ${st.stage}</button>
                         <button type="button" data-archive-speak="${st.stage}" class="btn-3d btn-gold" style="padding:5px 9px;font-size:12px;" title="Nghe giọng Đài Loan">🔊</button>`
                      : `<div style="font-size:11px;font-weight:800;color:#64748B;width:100%;text-align:center;">🔒 Chưa mở khoá</div>`
                  }
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-archive-action="close"]')?.addEventListener('click', () => {
    soundEngine.playSfx('close');
    callbacks.onClose?.();
  });

  container.querySelector('[data-archive-action="open-roadmap"]')?.addEventListener('click', () => {
    soundEngine.playSfx('open');
    callbacks.onOpenRoadmap?.();
  });

  container.querySelectorAll('[data-archive-read]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const stageId = Number(btn.getAttribute('data-archive-read'));
      soundEngine.playSfx('open');
      callbacks.onClose?.();
      openStoryChapter(stageId);
    });
  });

  container.querySelectorAll('[data-archive-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const stageId = Number(btn.getAttribute('data-archive-speak'));
      const st = getStageMeta(stageId);
      soundEngine.speakChinese(st.chapter.storyText_zh);
    });
  });
}
