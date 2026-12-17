import { escapeHtml, formatNTD } from '../core/format.js';
import { generateLargePriceChoices } from '../core/numbers.js';
import { soundEngine } from '../core/soundEngine.js';
import {
  completeLivestreamSession,
  getState,
  setScreen,
} from '../core/state.js';
import {
  computeLivestreamOutcome,
  LIVESTREAM_SCENARIOS,
} from '../data/highTierScenarios.js';
import { renderItemIcon } from './itemIcons.js';
import { renderLuckyRabbitSvg, renderPlayerAvatarSvg } from './svgArt.js';

let ls = null;
let lsTimer = null;

export function stopLivestreamTimer() {
  if (lsTimer) {
    window.clearInterval(lsTimer);
    lsTimer = null;
  }
}

export function resetLivestreamSession() {
  stopLivestreamTimer();
  ls = null;
}

function pickNextScenarioIndex(s) {
  const doneIds = s.tocflStats?.completedLivestreamIds || [];
  const idx = LIVESTREAM_SCENARIOS.findIndex((sc) => !doneIds.includes(sc.id));
  return idx >= 0 ? idx : Math.floor(Math.random() * LIVESTREAM_SCENARIOS.length);
}

function initLivestreamState(scenarioIdx) {
  stopLivestreamTimer();
  const safeIdx = ((scenarioIdx % LIVESTREAM_SCENARIOS.length) + LIVESTREAM_SCENARIOS.length) % LIVESTREAM_SCENARIOS.length;
  const sc = LIVESTREAM_SCENARIOS[safeIdx];
  ls = {
    scenarioIdx: safeIdx,
    scenario: sc,
    phase: 1, // 1: Pitch, 2: Q&A + Rumor Rebuttal, 3: Flash Sale Total, 4: Summary
    secondsLeft: 45,
    trust: 50,
    viewers: sc.baseViewers,
    pitchTrustDelta: 0,
    pitchViewerGain: 0,
    rumorTrustDelta: 0,
    rumorViewerGain: 0,
    priceReadCorrect: false,
    priceChoices: generateLargePriceChoices(sc.flashSaleTotal),
    pickedPriceAmount: null,
    chatFeed: sc.chatSeed.map((c) => ({ ...c, tone: 'normal' })),
    feedbackBanner: '🔴 直播開始！Hãy chọn lời mở đầu hấp dẫn nhất để thu hút người xem!',
    showVi: true,
    outcome: null,
  };
}

function startCountdown(container) {
  stopLivestreamTimer();
  lsTimer = window.setInterval(() => {
    if (!ls || ls.phase >= 4 || getState().currentScreen !== 'livestream') {
      stopLivestreamTimer();
      return;
    }
    ls.secondsLeft = Math.max(0, ls.secondsLeft - 1);
    const bar = container.querySelector('[data-ls-timer-text]');
    const fill = container.querySelector('[data-ls-timer-fill]');
    if (bar) bar.textContent = `⏱ ${ls.secondsLeft}s`;
    if (fill) fill.style.width = `${Math.round((ls.secondsLeft / 45) * 100)}%`;
    if (ls.secondsLeft <= 0) {
      finalizeLivestream(container, false);
    }
  }, 1000);
}

function finalizeLivestream(container, priceCorrect) {
  if (!ls || ls.phase === 4) return;
  stopLivestreamTimer();
  ls.priceReadCorrect = Boolean(priceCorrect);
  const outcome = computeLivestreamOutcome({
    baseTrust: 50,
    pitchTrustDelta: ls.pitchTrustDelta,
    rumorTrustDelta: ls.rumorTrustDelta,
    priceReadCorrect: ls.priceReadCorrect,
    baseViewers: ls.scenario.baseViewers,
    pitchViewerGain: ls.pitchViewerGain,
    rumorViewerGain: ls.rumorViewerGain,
  });
  ls.trust = outcome.trust;
  ls.viewers = outcome.peakViewers;
  ls.outcome = outcome;
  ls.phase = 4;

  completeLivestreamSession({
    scenarioId: ls.scenario.id,
    payout: outcome.payout,
    repGain: outcome.repGain,
    trust: outcome.trust,
  });
  soundEngine.playSfx('coin');
  soundEngine.speakChinese('感謝大家支持老街直播，訂單立刻冷鏈宅配出貨！');
  renderLivestreamScreen(container);
}

export function renderLivestreamScreen(container) {
  const s = getState();
  if (s.storeTier < 7) {
    container.innerHTML = `
      <div class="interior-full-screen">
        <div class="retro-card interior-shell" style="align-items:center;justify-content:center;padding:28px;text-align:center;gap:14px;">
          ${renderLuckyRabbitSvg({ mood: 'reading', size: 'md', showBubble: true, bubbleText: 'GĐ7 開啟！' })}
          <div class="font-signboard" style="font-size:26px;font-weight:900;color:var(--accent-main);">📺 智慧電商中心 · Phòng Livestream (Mở ở GĐ7)</div>
          <p style="font-size:17px;max-width:560px;margin:0;">Nâng cấp cửa hàng lên <strong>GĐ7 · 智慧電商中心 (TOCFL Pre-C1)</strong> để cùng Tiến sĩ Lâm và Phúc Thỏ mở sóng trực tiếp bán hàng toàn Đài Loan!</p>
          <button type="button" data-ls-act="back-street" class="btn-3d btn-jade" style="padding:11px 24px;">← Về Phố Cổ 老街</button>
        </div>
      </div>
    `;
    container.onclick = (e) => {
      if (e.target.closest('[data-ls-act="back-street"]')) setScreen('street');
    };
    return;
  }

  if (!ls) {
    initLivestreamState(pickNextScenarioIndex(s));
    startCountdown(container);
  }

  const sc = ls.scenario;
  const trustColor = ls.trust >= 75 ? '#1B7A56' : ls.trust >= 45 ? '#D97706' : '#C83E37';
  const doneCount = (s.tocflStats?.completedLivestreamIds || []).length;

  let centerDeckHtml = '';
  if (ls.phase === 1) {
    centerDeckHtml = `
      <div class="ls-deck-section">
        <div class="flex-row-between">
          <span class="badge-pill font-hanzi" style="background:#FCECEB;color:#C83E37;font-size:14px;">階段 1/3 · 開場推銷 (Mở màn thu hút)</span>
          <button type="button" data-ls-act="toggle-vi" class="btn-3d ${ls.showVi ? 'btn-jade' : 'btn-cream'}" style="padding:4px 10px;font-size:13px;">🇻🇳 Dịch ${ls.showVi ? 'ON' : 'OFF'}</button>
        </div>
        <div class="retro-card-sm" style="padding:10px 14px;background:#FFFDF7;font-size:15px;font-weight:800;">
          Chọn câu giới thiệu sản phẩm <span class="font-hanzi" style="color:#C83E37;">${escapeHtml(sc.productHanzi)}</span> tự nhiên &amp; đáng tin nhất:
        </div>
        <div class="stack-sm" style="flex:1;min-height:0;justify-content:center;">
          ${sc.pitches
            .map(
              (p) => `
            <button type="button" data-ls-pitch="${p.id}" class="retro-card-sm ls-choice-btn">
              <div class="flex-row-between" style="gap:8px;align-items:flex-start;">
                <span class="font-hanzi" style="font-size:18px;font-weight:900;color:#1F1108;line-height:1.35;">${escapeHtml(p.hanzi)}</span>
                <span data-ls-speak="${escapeHtml(p.hanzi)}" class="badge-pill" style="background:#D7F5EB;font-size:13px;flex-shrink:0;">🔊</span>
              </div>
              <div style="font-size:13px;font-weight:800;color:#1B7A56;">${escapeHtml(p.pinyin)}${s.showZhuyin ? ` · <span class="font-hanzi">${escapeHtml(p.zhuyin)}</span>` : ''}</div>
              ${ls.showVi ? `<div style="font-size:14px;font-weight:700;color:#5C3A21;">🇻🇳 ${escapeHtml(p.vi)}</div>` : ''}
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  } else if (ls.phase === 2) {
    const qa = sc.qaAndRumor;
    centerDeckHtml = `
      <div class="ls-deck-section">
        <div class="flex-row-between">
          <span class="badge-pill font-hanzi" style="background:#FEF3C7;color:#92400E;font-size:14px;">階段 2/3 · 即時互動與闢謠 (Hỏi đáp &amp; Đập tan tin đồn)</span>
          <button type="button" data-ls-act="toggle-vi" class="btn-3d ${ls.showVi ? 'btn-jade' : 'btn-cream'}" style="padding:4px 10px;font-size:13px;">🇻🇳 Dịch ${ls.showVi ? 'ON' : 'OFF'}</button>
        </div>

        <div class="grid-2" style="gap:8px;">
          <div class="retro-card-sm" style="padding:9px 11px;background:#E0F2FE;border-color:#0284C7;">
            <div style="font-size:12px;font-weight:900;color:#0369A1;">🙋 Khách hỏi (${escapeHtml(qa.buyerQuestion.user)}):</div>
            <div class="font-hanzi" style="font-size:15px;font-weight:900;color:#1F1108;">${escapeHtml(qa.buyerQuestion.hanzi)}</div>
            ${ls.showVi ? `<div style="font-size:12px;font-weight:700;color:#1E3A8A;">${escapeHtml(qa.buyerQuestion.vi)}</div>` : ''}
          </div>
          <div class="retro-card-sm" style="padding:9px 11px;background:#FCECEB;border-color:#C83E37;">
            <div style="font-size:12px;font-weight:900;color:#B91C1C;">⚠️ Tin đồn đối thủ (${escapeHtml(qa.rumorComment.user)}):</div>
            <div class="font-hanzi" style="font-size:15px;font-weight:900;color:#7F1D1D;">${escapeHtml(qa.rumorComment.hanzi)}</div>
            ${ls.showVi ? `<div style="font-size:12px;font-weight:700;color:#991B1B;">${escapeHtml(qa.rumorComment.vi)}</div>` : ''}
          </div>
        </div>

        <div class="stack-sm" style="flex:1;min-height:0;justify-content:center;">
          ${qa.replies
            .map(
              (r) => `
            <button type="button" data-ls-reply="${r.id}" class="retro-card-sm ls-choice-btn">
              <div class="flex-row-between" style="gap:8px;align-items:flex-start;">
                <span class="font-hanzi" style="font-size:17px;font-weight:900;color:#1F1108;line-height:1.3;">${escapeHtml(r.hanzi)}</span>
                <span data-ls-speak="${escapeHtml(r.hanzi)}" class="badge-pill" style="background:#D7F5EB;font-size:13px;flex-shrink:0;">🔊</span>
              </div>
              <div style="font-size:12.5px;font-weight:800;color:#1B7A56;">${escapeHtml(r.pinyin)}</div>
              ${ls.showVi ? `<div style="font-size:13.5px;font-weight:700;color:#5C3A21;">🇻🇳 ${escapeHtml(r.vi)}</div>` : ''}
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  } else if (ls.phase === 3) {
    centerDeckHtml = `
      <div class="ls-deck-section" style="justify-content:center;">
        <span class="badge-pill font-hanzi" style="background:#E6F4EE;color:#1B7A56;font-size:15px;align-self:flex-start;">階段 3/3 · 限時搶購結算 (Chốt đơn Flash Sale &amp; Giao lạnh 宅配)</span>
        <div class="retro-card-sm" style="padding:18px;background:#FEF3C7;border-color:#D97706;text-align:center;">
          <div style="font-size:15px;font-weight:800;color:#7C2D12;">Đơn hàng đang nổ liên tục! Hãy đọc chuẩn tổng tiền Combo để gửi xe lạnh 宅配:</div>
          <div style="font-size:16px;font-weight:800;margin-top:4px;">${escapeHtml(sc.comboLabelVi)}</div>
          <div class="font-signboard" style="font-size:44px;font-weight:900;color:#C83E37;margin-top:4px;">${escapeHtml(formatNTD(sc.flashSaleTotal))}</div>
        </div>
        <div class="grid-2" style="gap:10px;">
          ${ls.priceChoices
            .map(
              (opt) => `
            <button type="button" data-ls-price="${opt.amount}" class="btn-3d btn-cream" style="flex-direction:column;padding:14px 12px;gap:3px;">
              <span class="font-hanzi" style="font-size:22px;font-weight:900;color:#1F1108;">${escapeHtml(opt.hanzi)}</span>
              <span style="font-size:13px;font-weight:800;color:#1B7A56;">${escapeHtml(opt.pinyin)}</span>
              ${s.showZhuyin ? `<span class="font-hanzi" style="font-size:12px;color:#5C3A21;">${escapeHtml(opt.zhuyin)}</span>` : ''}
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  } else {
    const out = ls.outcome;
    centerDeckHtml = `
      <div class="ls-deck-section" style="justify-content:center;align-items:center;text-align:center;gap:12px;">
        <span class="badge-pill font-hanzi" style="background:#E6F4EE;color:#1B7A56;font-size:16px;padding:6px 18px;">🎉 直播圓滿成功 · Chốt phiên Livestream thành công!</span>
        <div class="retro-card-sm" style="width:100%;padding:18px;background:#FFFDF7;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;">
          <div class="retro-card-sm" style="padding:12px;background:#FEF3C7;">
            <div style="font-size:13px;font-weight:800;">💰 Doanh thu Livestream</div>
            <div class="font-signboard" style="font-size:28px;color:#C83E37;">+${escapeHtml(formatNTD(out.payout))}</div>
          </div>
          <div class="retro-card-sm" style="padding:12px;background:#E6F4EE;">
            <div style="font-size:13px;font-weight:800;">📚 Từ vựng ngữ cảnh TOCFL</div>
            <div class="font-signboard" style="font-size:28px;color:#1B7A56;">+${out.vocabCredit} 字</div>
          </div>
          <div class="retro-card-sm" style="padding:12px;background:#E0F2FE;">
            <div style="font-size:13px;font-weight:800;">🛡️ Độ tin cậy (信任度)</div>
            <div class="font-signboard" style="font-size:24px;color:#0369A1;">${out.trust}%</div>
          </div>
          <div class="retro-card-sm" style="padding:12px;background:#FCE7F3;">
            <div style="font-size:13px;font-weight:800;">⭐ Uy tín &amp; Đỉnh người xem</div>
            <div class="font-signboard" style="font-size:22px;color:#BE185D;">+${out.repGain} Uy tín · ${out.peakViewers.toLocaleString()} mắt</div>
          </div>
        </div>
        <div class="hud-group" style="gap:12px;">
          <button type="button" data-ls-act="next-session" class="btn-3d btn-gold" style="padding:11px 22px;font-size:16px;">📺 Mở phiên Livestream tiếp theo →</button>
          <button type="button" data-ls-act="back-street" class="btn-3d btn-jade" style="padding:11px 22px;font-size:16px;">🏠 Về Phố Cổ 老街</button>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="interior-full-screen">
      <div class="retro-card interior-shell ls-studio-shell">
        <div class="modal-header" style="background:linear-gradient(90deg,#0F766E,#0D9488,#0284C7);">
          <div class="hud-group-nowrap" style="gap:8px;min-width:0;flex:1;overflow:hidden;">
            <span class="badge-pill" style="background:#DC2626;color:#FFFDF7;border-color:#7F1D1D;font-size:13px;flex-shrink:0;">🔴 LIVE</span>
            <span class="font-signboard" style="font-size:clamp(14px,1.5vw,21px);font-weight:900;color:#FFF9DB;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">智慧電商中心 · Livestream (GĐ7)</span>
          </div>
          <div class="hud-group-nowrap" style="gap:6px;flex-shrink:0;">
            <span class="badge-pill hud-hide-portrait" style="background:#FEF3C7;font-size:13px;">Đã phát: ${doneCount}/${LIVESTREAM_SCENARIOS.length}</span>
            <span data-ls-timer-text class="badge-pill" style="background:#FFFDF7;font-size:13px;">⏱ ${ls.secondsLeft}s</span>
            <button type="button" data-ls-act="back-street" class="btn-3d btn-cream subscreen-back-btn" style="padding:5px 12px;font-size:13.5px;">← Về 老街</button>
          </div>
        </div>

        <div class="ls-3col-grid">
          <!-- LEFT COLUMN: Live Camera Frame -->
          <div class="retro-card-sm ls-camera-col">
            <div class="ls-camera-stage">
              <div class="flex-row-between" style="width:100%;">
                <span class="badge-pill" style="background:rgba(220,38,38,0.92);color:#FFFDF7;font-size:13px;">● ON AIR</span>
                <span class="badge-pill" style="background:rgba(15,23,42,0.85);color:#FDE047;font-size:13px;">👥 在線 ${ls.viewers.toLocaleString()}</span>
              </div>
              <div style="display:flex;align-items:flex-end;justify-content:center;gap:8px;flex:1;">
                ${renderPlayerAvatarSvg(s.playerAvatar, { size: 96, facing: 'right', showShadow: false })}
                <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
                  <div class="retro-card-sm" style="padding:6px 10px;background:#FFFDF7;">${renderItemIcon(sc.productId, 52)}</div>
                  <span class="badge-pill font-hanzi" style="background:#FEF3C7;font-size:13px;">${escapeHtml(sc.productHanzi)}</span>
                </div>
                <div style="display:flex;flex-direction:column;align-items:center;">
                  <div class="badge-pill font-hanzi" style="background:#FACC15;color:#7C2D12;font-size:12px;margin-bottom:-4px;box-shadow:0 0 12px rgba(250,204,21,0.8);">✨ 限時搶購！</div>
                  ${renderLuckyRabbitSvg({ mood: ls.trust >= 70 ? 'cheering' : 'happy', size: 'sm', showBubble: false, hasCrown: s.storeTier >= 9 })}
                </div>
              </div>
            </div>

            <div class="stack-sm" style="padding:10px 12px;background:#FFFDF7;border-radius:14px;border:2px solid #4A3525;">
              <div class="flex-row-between" style="font-size:15px;font-weight:900;">
                <span>🛡️ 信任度 (Độ tin cậy)</span>
                <span style="color:${trustColor};">${ls.trust}%</span>
              </div>
              <div class="progress-track" style="height:14px;">
                <div class="progress-fill" style="width:${ls.trust}%;background:${trustColor};"></div>
              </div>
              <div class="progress-track" style="height:8px;">
                <div data-ls-timer-fill class="progress-fill" style="width:${Math.round((ls.secondsLeft / 45) * 100)}%;background:#0284C7;"></div>
              </div>
              <div style="font-size:13.5px;font-weight:800;color:#4A3525;">${escapeHtml(ls.feedbackBanner)}</div>
            </div>
          </div>

          <!-- CENTER COLUMN: 3-Phase Interactive Action Deck -->
          <div class="retro-card-sm ls-center-col">
            ${centerDeckHtml}
          </div>

          <!-- RIGHT COLUMN: Live Viewer Chat Feed -->
          <div class="retro-card-sm ls-chat-col">
            <div class="flex-row-between" style="padding-bottom:6px;border-bottom:2px dashed #D6C3A3;">
              <span class="font-signboard" style="font-size:16px;font-weight:900;">💬 即時留言 · Chat Trực Tiếp</span>
              <span style="font-size:12px;font-weight:800;color:#1B7A56;">Chạm để nghe 🔊</span>
            </div>
            <div class="ls-chat-list">
              ${ls.chatFeed
                .slice(-6)
                .map(
                  (msg) => `
                <button type="button" data-ls-speak="${escapeHtml(msg.hanzi)}" class="ls-chat-bubble ${msg.tone || 'normal'}">
                  <div style="font-size:12px;font-weight:900;color:${msg.tone === 'rumor' ? '#B91C1C' : msg.tone === 'surge' ? '#15803D' : '#0369A1'};">${escapeHtml(msg.user)}</div>
                  <div class="font-hanzi" style="font-size:15px;font-weight:900;color:#1F1108;">${escapeHtml(msg.hanzi)}</div>
                  ${ls.showVi ? `<div style="font-size:12.5px;font-weight:700;color:#5C3A21;">${escapeHtml(msg.vi)}</div>` : ''}
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.onclick = (e) => {
    const speakEl = e.target.closest('[data-ls-speak]');
    if (speakEl) {
      e.stopPropagation();
      soundEngine.speakChinese(speakEl.getAttribute('data-ls-speak'));
      return;
    }

    const act = e.target.closest('[data-ls-act]')?.getAttribute('data-ls-act');
    if (act === 'back-street') {
      resetLivestreamSession();
      setScreen('street');
      return;
    }
    if (act === 'toggle-vi') {
      ls.showVi = !ls.showVi;
      renderLivestreamScreen(container);
      return;
    }
    if (act === 'next-session') {
      initLivestreamState(ls.scenarioIdx + 1);
      startCountdown(container);
      renderLivestreamScreen(container);
      return;
    }

    const pitchId = e.target.closest('[data-ls-pitch]')?.getAttribute('data-ls-pitch');
    if (pitchId && ls.phase === 1) {
      const p = sc.pitches.find((x) => x.id === pitchId);
      if (!p) return;
      ls.pitchTrustDelta = p.trustDelta;
      ls.pitchViewerGain = p.viewerGain;
      ls.trust = Math.max(0, Math.min(100, ls.trust + p.trustDelta));
      ls.viewers = Math.max(100, ls.viewers + p.viewerGain);
      soundEngine.playSfx(p.quality === 'best' ? 'coin' : p.quality === 'mid' ? 'click' : 'error');
      soundEngine.speakChinese(p.hanzi);
      ls.chatFeed.push({
        user: sc.qaAndRumor.buyerQuestion.user,
        hanzi: sc.qaAndRumor.buyerQuestion.hanzi,
        vi: sc.qaAndRumor.buyerQuestion.vi,
        tone: 'normal',
      });
      ls.chatFeed.push({
        user: sc.qaAndRumor.rumorComment.user,
        hanzi: sc.qaAndRumor.rumorComment.hanzi,
        vi: sc.qaAndRumor.rumorComment.vi,
        tone: 'rumor',
      });
      ls.feedbackBanner =
        p.quality === 'best'
          ? `✨ Tuyệt vời! +${p.viewerGain} mắt xem, +${p.trustDelta}% tin cậy! Giờ hãy xử lý câu hỏi & tin đồn!`
          : `⚠️ Câu mở đầu chưa thật thuyết phục (${p.trustDelta >= 0 ? '+' : ''}${p.trustDelta}% tin cậy). Hãy gỡ điểm ở bước đập tan tin đồn!`;
      ls.phase = 2;
      renderLivestreamScreen(container);
      return;
    }

    const replyId = e.target.closest('[data-ls-reply]')?.getAttribute('data-ls-reply');
    if (replyId && ls.phase === 2) {
      const r = sc.qaAndRumor.replies.find((x) => x.id === replyId);
      if (!r) return;
      ls.rumorTrustDelta = r.trustDelta;
      ls.rumorViewerGain = r.viewerGain;
      ls.trust = Math.max(0, Math.min(100, ls.trust + r.trustDelta));
      ls.viewers = Math.max(100, ls.viewers + r.viewerGain);
      soundEngine.playSfx(r.isBest ? 'coin' : 'error');
      soundEngine.speakChinese(r.hanzi);
      if (r.isBest) {
        ls.chatFeed.push({
          user: '全場網友刷屏',
          hanzi: '檢驗報告超透明！+1 +1 我要買兩盒！',
          vi: 'Báo cáo minh bạch quá! +1 +1 Tôi mua 2 hộp!',
          tone: 'surge',
        });
        ls.feedbackBanner = `🔥 Đập tan tin đồn ngoạn mục (+${r.trustDelta}% tin cậy, +${r.viewerGain} mắt xem)! Đọc tổng giá Flash Sale ngay!`;
      } else {
        ls.feedbackBanner = `⚠️ Phản hồi thiếu chứng cứ (${r.trustDelta}% tin cậy). Hãy đọc chuẩn giá Flash Sale để cứu doanh số!`;
      }
      ls.phase = 3;
      renderLivestreamScreen(container);
      return;
    }

    const priceVal = e.target.closest('[data-ls-price]')?.getAttribute('data-ls-price');
    if (priceVal && ls.phase === 3) {
      const pickedAmt = Number(priceVal);
      ls.pickedPriceAmount = pickedAmt;
      const isOk = pickedAmt === sc.flashSaleTotal;
      finalizeLivestream(container, isOk);
    }
  };
}
