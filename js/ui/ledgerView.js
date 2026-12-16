import { checkStageEligibility, getStageMeta } from '../data/narrative.js';
import { VOCABULARY, VOCAB_MAP } from '../data/vocabulary.js';
import { escapeHtml, formatNTD } from '../core/format.js';
import { soundEngine } from '../core/soundEngine.js';
import {
  claimScratchReward,
  getState,
  startNextDay,
  upgradeStore,
} from '../core/state.js';
import { renderLuckyRabbitSvg } from './svgArt.js';

export function renderLedgerScreen(container) {
  const s = getState();
  const report = s.todayReport;
  if (!report) {
    container.innerHTML = `<div class="interior-scroll-page"><div class="interior-room-frame"><div class="retro-card" style="padding:24px;text-align:center;margin:auto;">Chưa có dữ liệu 今日帳本 hôm nay.</div></div></div>`;
    return;
  }

  const elig = checkStageEligibility(s);
  const currentStage = getStageMeta(s.storeTier || 1);
  const nextStage = elig.nextStage;
  const canUpgrade = elig.canUpgrade;

  const words = Object.values(s.learnedWords || {});
  const learnedCount = words.length;
  const totalCatalog = VOCABULARY.length;
  const vocabPct = totalCatalog > 0 ? Math.min(100, Math.round((learnedCount / totalCatalog) * 100)) : 0;
  const seenCount = words.filter((w) => w.tier === 'seen').length;
  const recCount = words.filter((w) => w.tier === 'recognized').length;
  const mastCount = words.filter((w) => w.tier === 'mastered').length;

  const loyalSatisfied = report.loyalSatisfied ?? 0;
  const loyalTotal = report.loyalTotal ?? 0;
  const walkaways = report.walkaways ?? Math.max(0, (report.customersTotal || 0) - (report.customersServed || 0));
  const totalTips = (report.tips || 0) + (report.loyalBonus || 0);
  const netProfit = report.revenue + totalTips - report.cogs;
  const profitSign = netProfit >= 0 ? '+' : '-';
  const profitColor = netProfit >= 0 ? '#1B7A56' : '#C83E37';
  const repTarget = currentStage.targetRep ?? currentStage.repGoal ?? 700;
  const moneyTarget = currentStage.targetMoney ?? currentStage.moneyGoal ?? 2000;

  const goalCaptionHtml = nextStage
    ? `${currentStage.badgeLabel} · đủ <strong>${repTarget.toLocaleString('en-US')} uy tín</strong> + <strong>${formatNTD(moneyTarget)}</strong> + <strong>${(currentStage.targetWords ?? 150).toLocaleString('en-US')} từ</strong> là khai trương <strong class="font-hanzi">${escapeHtml(nextStage.storeTypeHanzi)}</strong>`
    : `👑 Đã đạt đỉnh <strong class="font-hanzi">九五至尊 · 文化帝國</strong> (${currentStage.badgeLabel})!`;

  container.innerHTML = `
    <div class="interior-scroll-page">
      <div class="interior-room-frame" style="max-width:1180px;">
        <div class="grid-2" style="flex:1;min-height:0;align-items:stretch;gap:16px;">
          <!-- LEFT COLUMN: 今日帳本 · Sổ cuối ngày -->
          <div class="retro-card" style="padding:14px 20px;display:flex;flex-direction:column;justify-content:space-between;min-height:0;overflow:hidden;background:#FFFBF0;">
            <div>
              <div class="flex-row-between" style="border-bottom:2.5px solid #4A3525;padding-bottom:10px;margin-bottom:12px;">
                <div>
                  <h1 class="font-signboard" style="margin:0;font-size:26px;color:#3B2313;line-height:1.15;">📒 今日帳本</h1>
                  <div style="font-size:14px;color:#7B583E;margin-top:2px;">Sổ cuối ngày · <span class="font-hanzi">第 ${report.day} 天</span></div>
                </div>
                <span class="badge-pill font-hanzi" style="background:#FEF3C7;color:#92400E;font-size:13px;">NT$ 實銷結算</span>
              </div>

              <div style="display:flex;flex-direction:column;gap:10px;font-size:16px;">
                <div class="flex-row-between" style="padding:4px 0;">
                  <span><strong class="font-hanzi" style="color:#3B2313;">營業額</strong> Doanh thu</span>
                  <strong style="color:#1B7A56;font-size:18px;">+${formatNTD(report.revenue)}</strong>
                </div>
                <div class="flex-row-between" style="padding:4px 0;">
                  <span><strong class="font-hanzi" style="color:#3B2313;">小費</strong> Tip</span>
                  <strong style="color:#1B7A56;font-size:18px;">+${formatNTD(totalTips)}</strong>
                </div>
                <div class="flex-row-between" style="padding:4px 0;">
                  <span><strong class="font-hanzi" style="color:#D97706;">熟客 ♥</strong> Khách quen hài lòng</span>
                  <strong style="color:#D97706;font-size:18px;">${loyalSatisfied}/${loyalTotal}</strong>
                </div>
                <div class="flex-row-between" style="padding:4px 0;">
                  <span><strong class="font-hanzi" style="color:#3B2313;">成本</strong> Giá vốn hàng đã bán</span>
                  <strong style="color:#C83E37;font-size:18px;">-${formatNTD(report.cogs)}</strong>
                </div>
                <div class="flex-row-between" style="padding:4px 0;">
                  <span><strong class="font-hanzi" style="color:#C83E37;">損失</strong> Khách bỏ đi</span>
                  <strong style="color:#C83E37;font-size:18px;">${walkaways} khách</strong>
                </div>
              </div>

              <div style="margin-top:12px;padding:8px 12px;border-radius:12px;background:#E6F4EE;border:1.5px solid #1B7A56;color:#14532D;font-size:13.5px;">
                📦 Hàng còn trên kệ được giữ lại cho ngày mai.
              </div>
            </div>

            <!-- Double horizontal rule + Lãi hôm nay -->
            <div style="margin-top:12px;padding-top:12px;border-top:5px double #4A3525;">
              <div class="flex-row-between" style="align-items:baseline;">
                <span style="font-size:20px;color:#3B2313;"><strong class="font-hanzi">利潤</strong> Lãi hôm nay</span>
                <span class="font-signboard" style="font-size:32px;color:${profitColor};line-height:1;">
                  ${profitSign}${formatNTD(Math.abs(netProfit))}
                </span>
              </div>
            </div>
          </div>

          <!-- RIGHT COLUMN: Metrics + Vocabulary + Scratch Card + Next Day CTA -->
          <div style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;min-height:0;overflow:hidden;">
            <!-- Top 2 Metric Cards Side-by-Side -->
            <div class="grid-2" style="flex-shrink:0;gap:10px;">
              <div class="retro-card-sm" style="padding:10px 14px;background:#FFFDF7;text-align:center;">
                <div style="font-size:12px;letter-spacing:0.06em;color:#7B583E;">UY TÍN</div>
                <div class="font-signboard" style="font-size:28px;color:#D97706;line-height:1.1;margin:2px 0;">+${report.reputationEarned}</div>
                <div style="font-size:12.5px;color:#4A3525;">Tổng ${s.reputation.toLocaleString('en-US')}/${repTarget.toLocaleString('en-US')}</div>
              </div>
              <div class="retro-card-sm" style="padding:10px 14px;background:#FFFDF7;text-align:center;">
                <div style="font-size:12px;letter-spacing:0.06em;color:#7B583E;">KHÁCH</div>
                <div class="font-signboard" style="font-size:28px;color:#1B7A56;line-height:1.1;margin:2px 0;">${report.customersServed}/${report.customersTotal}</div>
                <div style="font-size:12.5px;color:#4A3525;">Thu ngân chuẩn: ${report.cashierCorrect}/${report.cashierTotal}</div>
              </div>
            </div>

            <!-- Middle Vocabulary Progress Card -->
            <div class="retro-card-sm" style="padding:14px 16px;background:#FFFDF7;flex-shrink:0;">
              <div class="flex-row-between" style="margin-bottom:8px;">
                <span style="font-size:16px;color:#3B2313;">📚 Từ đã gặp</span>
                <strong style="font-size:16px;color:#1B7A56;">${learnedCount}/${totalCatalog} từ</strong>
              </div>
              <div class="progress-track" style="height:12px;margin-bottom:8px;">
                <div class="progress-fill" style="width:${vocabPct}%;"></div>
              </div>
              <div style="font-size:13px;color:#5C3A21;">
                Gặp ${seenCount} · Nhận ra ${recCount} · Thuộc ${mastCount} · khách sẽ hỏi lại từ cũ
              </div>
            </div>

            <!-- Compact Phúc Thỏ Scratch Card (刮刮樂) -->
            <div class="retro-card-sm" style="padding:10px 14px;background:var(--accent-main);color:#FFFDF7;flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:6px;">
              <div class="flex-row-between">
                <span class="font-signboard" style="font-size:16px;color:var(--accent-gold);">🐰 福兔刮刮樂 · Cào thẻ lấy hên cuối ngày</span>
                ${!report.scratchClaimed ? `<button type="button" data-action="quick-scratch" class="btn-3d btn-cream" style="padding:3px 10px;font-size:12px;">Cào nhanh</button>` : `<span class="badge-pill" style="background:#E6F4EE;color:#1B7A56;font-size:11.5px;">✓ Đã nhận</span>`}
              </div>
              <div style="display:flex;align-items:center;gap:10px;">
                <div class="retro-card-sm" style="padding:4px 6px;flex-shrink:0;">
                  ${renderLuckyRabbitSvg({ mood: report.scratchClaimed ? 'cheering' : 'happy', size: 'sm', showBubble: false })}
                </div>
                <div style="position:relative;flex:1;height:78px;border-radius:12px;border:2.5px solid #3B2313;background:#FEF3C7;overflow:hidden;color:#3B2313;">
                  <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:6px;">
                    <div class="font-hanzi" style="font-size:17px;color:var(--accent-main);">✨ ${escapeHtml(report.scratchReward.labelHanzi)}</div>
                    <div style="font-size:12.5px;">${escapeHtml(report.scratchReward.labelVi)}</div>
                  </div>
                  ${!report.scratchClaimed ? `<canvas id="scratch-canvas" width="320" height="78" style="position:absolute;inset:0;width:100%;height:100%;cursor:crosshair;touch-action:none;"></canvas>` : ''}
                </div>
              </div>
            </div>

            <!-- Primary CTA & Goal Caption -->
            <div style="flex-shrink:0;display:flex;flex-direction:column;gap:8px;text-align:center;">
              ${
                canUpgrade && nextStage
                  ? `<button type="button" data-action="upgrade" class="btn-3d btn-gold" style="width:100%;padding:9px;font-size:15px;">🏆 Khai trương ${nextStage.badgeLabel} ${escapeHtml(nextStage.storeTypeHanzi)} ngay!</button>`
                  : ''
              }
              <button type="button" data-action="next-day" class="btn-3d btn-jade" style="width:100%;padding:14px 20px;font-size:19px;">
                🌅 Sang ngày mới
              </button>
              <div style="font-size:13px;color:#4A3525;">
                ${goalCaptionHtml}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  // Setup HTML5 scratch foil canvas
  const canvas = container.querySelector('#scratch-canvas');
  if (canvas && !report.scratchClaimed) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#D4AF37');
      grad.addColorStop(0.5, '#F3E5AB');
      grad.addColorStop(1, '#B8860B');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#3B2313';
      ctx.font = 'bold 13px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('刮開領好運 · Cào để nhận thưởng', canvas.width / 2, canvas.height / 2);

      let drawing = false;
      let strokes = 0;
      const scratchAt = (cx, cy) => {
        const rect = canvas.getBoundingClientRect();
        const x = ((cx - rect.left) / rect.width) * canvas.width;
        const y = ((cy - rect.top) / rect.height) * canvas.height;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.fill();
        strokes += 1;
        if (strokes % 7 === 0) {
          soundEngine.playSfx('scratch');
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let cleared = 0;
          for (let i = 3; i < data.length; i += 16) {
            if (data[i] < 128) cleared += 4;
          }
          if (cleared / (data.length / 4) >= 0.42) {
            soundEngine.playSfx('coin');
            claimScratchReward();
          }
        }
      };
      canvas.onpointerdown = (e) => {
        drawing = true;
        canvas.setPointerCapture(e.pointerId);
        scratchAt(e.clientX, e.clientY);
      };
      canvas.onpointermove = (e) => {
        if (drawing) scratchAt(e.clientX, e.clientY);
      };
      canvas.onpointerup = () => {
        drawing = false;
      };
    }
  }

  container.onclick = (e) => {
    const act = e.target.closest('[data-action]')?.getAttribute('data-action');
    if (act === 'quick-scratch') {
      soundEngine.playSfx('coin');
      claimScratchReward();
      return;
    }
    if (act === 'upgrade') {
      if (upgradeStore()) soundEngine.playSfx('coin');
      return;
    }
    if (act === 'next-day') {
      soundEngine.playSfx('open');
      startNextDay();
      return;
    }
    const sp = e.target.closest('[data-speak-word]');
    if (sp) {
      soundEngine.speakChinese(sp.getAttribute('data-speak-word'));
    }
  };
}
