import { escapeHtml, formatNTD } from '../core/format.js';
import {
  calculateChineseDiscount,
  generateLargePriceChoices,
} from '../core/numbers.js';
import { soundEngine } from '../core/soundEngine.js';
import {
  completeB2bContract,
  getState,
  setScreen,
} from '../core/state.js';
import { B2B_CONTRACT_SCENARIOS } from '../data/highTierScenarios.js';
import { NPC_MAP } from '../data/narrative.js';
import {
  renderFullBodyPersonSvg,
  renderLuckyRabbitSvg,
  renderPlayerAvatarSvg,
} from './svgArt.js';

let b2b = null;

export function resetB2bSession() {
  b2b = null;
}

function initB2bState(contractIdx = 0) {
  const safeIdx =
    ((contractIdx % B2B_CONTRACT_SCENARIOS.length) + B2B_CONTRACT_SCENARIOS.length) %
    B2B_CONTRACT_SCENARIOS.length;
  const sc = B2B_CONTRACT_SCENARIOS[safeIdx];
  b2b = {
    contractIdx: safeIdx,
    scenario: sc,
    round: 1, // 1: Trap Audit, 2: Discount Negotiation, 3: Valuation & Seal Stamping, 4: Signed Summary
    trapSolved: false,
    wrongClauseId: null,
    chosenOffer: null,
    priceChoices: generateLargePriceChoices(sc.valuationAmount),
    valuationCorrect: false,
    valuationWrongAmt: null,
    sealStamped: false,
    finalPayout: sc.payoutBase,
    showVi: true,
    advisorNote:
      '張叔：「請仔細檢查合約的三條條款，找出對我們最不利的『陷阱條款』！」(Hãy tìm điều khoản bẫy bất lợi nhất trong 3 điều khoản!)',
  };
}

function renderBusinessTieRabbitSvg(hasCrown) {
  return `
    <div style="position:relative;display:inline-flex;flex-direction:column;align-items:center;">
      ${renderLuckyRabbitSvg({ mood: 'cheering', size: 'sm', showBubble: false, hasCrown })}
      <span class="badge-pill font-hanzi" style="background:#1D4ED8;color:#FFFDF7;font-size:11px;padding:2px 8px;margin-top:-10px;border-color:#1E3A8A;">👔 商務福兔</span>
    </div>
  `;
}

export function renderB2bContractScreen(container) {
  const s = getState();
  if (s.storeTier < 8) {
    container.innerHTML = `
      <div class="interior-full-screen">
        <div class="retro-card interior-shell" style="align-items:center;justify-content:center;padding:28px;text-align:center;gap:14px;">
          ${renderBusinessTieRabbitSvg(false)}
          <div class="font-signboard" style="font-size:26px;font-weight:900;color:#1D4ED8;">🌐 跨國貿易總部 · Đàm Phán Xuất Khẩu B2B (Mở ở GĐ8)</div>
          <p style="font-size:17px;max-width:580px;margin:0;">Nâng cấp lên <strong>GĐ8 · 跨國貿易總部 (TOCFL C1)</strong> để cùng Chú Trương và Phúc Thỏ ký hợp đồng xuất khẩu với Việt Nam, Nhật Bản, Singapore và hưởng thu nhập thụ động <strong>+NT$25,000/ngày</strong>!</p>
          <button type="button" data-b2b-act="back-street" class="btn-3d btn-jade" style="padding:11px 24px;">← Về Phố Cổ 老街</button>
        </div>
      </div>
    `;
    container.onclick = (e) => {
      if (e.target.closest('[data-b2b-act="back-street"]')) setScreen('street');
    };
    return;
  }

  if (!b2b) {
    const signedIds = s.tocflStats?.signedContractIds || [];
    const nextIdx = B2B_CONTRACT_SCENARIOS.findIndex((c) => !signedIds.includes(c.id));
    initB2bState(nextIdx >= 0 ? nextIdx : 0);
  }

  const sc = b2b.scenario;
  const signedIds = s.tocflStats?.signedContractIds || [];
  const passiveDaily = s.tocflStats?.passiveExportIncomeDaily ?? 0;
  const zhangNpc = NPC_MAP.zhang_shu;

  let deskHtml = '';
  if (b2b.round === 1) {
    deskHtml = `
      <div class="b2b-round-body">
        <div class="flex-row-between">
          <span class="badge-pill font-hanzi" style="background:#FCECEB;color:#C83E37;font-size:15px;">回合 1/3 · 合約條款審查 (Soi bẫy hợp đồng xuất khẩu)</span>
          <button type="button" data-b2b-act="toggle-vi" class="btn-3d ${b2b.showVi ? 'btn-jade' : 'btn-cream'}" style="padding:4px 10px;font-size:13px;">🇻🇳 Dịch ${b2b.showVi ? 'ON' : 'OFF'}</button>
        </div>
        <div class="retro-card-sm" style="padding:10px 14px;background:#FFF9EB;border-color:#B45309;">
          <div class="flex-row-between" style="font-size:14px;font-weight:900;">
            <span>📄 Mã HĐ: ${escapeHtml(sc.contractNumber)} · ${escapeHtml(sc.country)}</span>
            <span class="font-hanzi" style="color:#1D4ED8;">${escapeHtml(sc.productHanzi)}</span>
          </div>
        </div>
        <div class="stack-sm" style="flex:1;min-height:0;justify-content:center;">
          ${sc.clauses
            .map((cl) => {
              const isWrong = b2b.wrongClauseId === cl.id;
              return `
                <button type="button" data-b2b-clause="${cl.id}" class="retro-card-sm ls-choice-btn" style="${isWrong ? 'background:#FCECEB;border-color:#C83E37;' : 'background:#FFFDF7;'}">
                  <div class="flex-row-between" style="gap:8px;align-items:flex-start;">
                    <span class="font-hanzi" style="font-size:18px;font-weight:900;color:#1F1108;line-height:1.35;">${escapeHtml(cl.hanzi)}</span>
                    <span data-b2b-speak="${escapeHtml(cl.hanzi)}" class="badge-pill" style="background:#D7F5EB;font-size:13px;flex-shrink:0;">🔊</span>
                  </div>
                  <div style="font-size:13px;font-weight:800;color:#1B7A56;">${escapeHtml(cl.pinyin)}${s.showZhuyin ? ` · <span class="font-hanzi">${escapeHtml(cl.zhuyin)}</span>` : ''}</div>
                  ${b2b.showVi ? `<div style="font-size:14px;font-weight:700;color:#5C3A21;">🇻🇳 ${escapeHtml(cl.vi)}</div>` : ''}
                  ${isWrong ? `<div style="font-size:13px;font-weight:900;color:#C83E37;">✓ Điều khoản này bình thường! Hãy tìm điều khoản bẫy bất lợi hơn!</div>` : ''}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  } else if (b2b.round === 2) {
    const buyerCalc = calculateChineseDiscount(sc.baseValue, sc.buyerDemandZhe);
    const targetCalc = calculateChineseDiscount(sc.baseValue, sc.targetZhe);
    deskHtml = `
      <div class="b2b-round-body">
        <div class="flex-row-between">
          <span class="badge-pill font-hanzi" style="background:#FEF3C7;color:#92400E;font-size:15px;">回合 2/3 · 價格與折扣談判 (Đàm phán chiết khấu 折)</span>
          <button type="button" data-b2b-act="toggle-vi" class="btn-3d ${b2b.showVi ? 'btn-jade' : 'btn-cream'}" style="padding:4px 10px;font-size:13px;">🇻🇳 Dịch ${b2b.showVi ? 'ON' : 'OFF'}</button>
        </div>

        <div class="retro-card-sm" style="padding:11px 14px;background:#E0F2FE;border-color:#0284C7;">
          <div class="flex-row-between" style="gap:8px;">
            <div class="font-hanzi" style="font-size:18px;font-weight:900;color:#0F172A;">${escapeHtml(sc.negotiationPromptHanzi)}</div>
            <button type="button" data-b2b-speak="${escapeHtml(sc.negotiationPromptHanzi)}" class="btn-3d btn-cream" style="padding:4px 10px;font-size:13px;">🔊</button>
          </div>
          ${b2b.showVi ? `<div style="font-size:14px;font-weight:800;color:#1E3A8A;margin-top:2px;">🇻🇳 ${escapeHtml(sc.negotiationPromptVi)}</div>` : ''}
          <div class="grid-2" style="gap:8px;margin-top:8px;">
            <div class="badge-pill" style="background:#FCECEB;color:#991B1B;font-size:13px;justify-content:center;">
              🧮 <span class="font-hanzi">${buyerCalc.labelHanzi}</span> = ${buyerCalc.labelVi} → ${escapeHtml(formatNTD(buyerCalc.finalPrice))}
            </div>
            <div class="badge-pill" style="background:#E6F4EE;color:#145A3E;font-size:13px;justify-content:center;">
              🧮 <span class="font-hanzi">${targetCalc.labelHanzi}</span> = ${targetCalc.labelVi} → ${escapeHtml(formatNTD(targetCalc.finalPrice))}
            </div>
          </div>
        </div>

        <div class="stack-sm" style="flex:1;min-height:0;justify-content:center;">
          ${sc.counterOffers
            .map((off) => {
              const calc = calculateChineseDiscount(sc.baseValue, off.zhe);
              return `
                <button type="button" data-b2b-offer="${off.id}" class="retro-card-sm ls-choice-btn">
                  <div class="flex-row-between" style="gap:8px;">
                    <span class="badge-pill font-hanzi" style="background:#FEF3C7;color:#7C2D12;font-size:14px;">${calc.labelHanzi} (${calc.labelPinyin}) · ${calc.labelVi}</span>
                    <span data-b2b-speak="${escapeHtml(off.hanzi)}" class="badge-pill" style="background:#D7F5EB;font-size:13px;">🔊</span>
                  </div>
                  <div class="font-hanzi" style="font-size:17px;font-weight:900;color:#1F1108;">${escapeHtml(off.hanzi)}</div>
                  ${b2b.showVi ? `<div style="font-size:13.5px;font-weight:700;color:#5C3A21;">🇻🇳 ${escapeHtml(off.vi)}</div>` : ''}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  } else if (b2b.round === 3) {
    deskHtml = `
      <div class="b2b-round-body" style="justify-content:center;">
        <span class="badge-pill font-hanzi" style="background:#E6F4EE;color:#1B7A56;font-size:15px;align-self:flex-start;">回合 3/3 · 蓋章簽約 (Đọc tổng trị giá hàng Vạn 萬 &amp; Đóng Mộc Đỏ)</span>

        <div class="retro-card-sm" style="padding:16px;background:#FFFDF7;border-color:#B45309;text-align:center;position:relative;">
          <div style="font-size:15px;font-weight:800;color:#5C3A21;">Tổng giá trị hợp đồng xuất khẩu (${escapeHtml(sc.contractNumber)}):</div>
          <div class="font-signboard" style="font-size:44px;font-weight:900;color:#1D4ED8;margin:4px 0;">${escapeHtml(formatNTD(sc.valuationAmount))}</div>
          ${
            b2b.valuationCorrect
              ? `
                <div style="margin-top:8px;">
                  <button type="button" data-b2b-act="stamp-seal" class="btn-3d btn-red b2b-seal-btn">
                    <span class="b2b-red-seal-square font-hanzi">錦祿<br/>商行印</span>
                    <span>ĐÓNG MỘC ĐỎ KÝ KẾT · 蓋章簽約!</span>
                  </button>
                </div>
              `
              : `<div style="font-size:14px;font-weight:800;color:#1B7A56;">Chọn cách đọc đúng bằng tiếng Hoa Đài Loan (đơn vị 萬 = 10,000) để mở khóa Con Dấu Đỏ:</div>`
          }
        </div>

        ${
          !b2b.valuationCorrect
            ? `
          <div class="grid-2" style="gap:10px;">
            ${b2b.priceChoices
              .map((opt) => {
                const isWrong = b2b.valuationWrongAmt === opt.amount;
                return `
                  <button type="button" data-b2b-val="${opt.amount}" class="btn-3d ${isWrong ? 'btn-red' : 'btn-cream'}" style="flex-direction:column;padding:14px 12px;gap:3px;">
                    <span class="font-hanzi" style="font-size:22px;font-weight:900;color:${isWrong ? '#FFFDF7' : '#1F1108'};">${escapeHtml(opt.hanzi)}</span>
                    <span style="font-size:13px;font-weight:800;color:${isWrong ? '#FDE047' : '#1B7A56'};">${escapeHtml(opt.pinyin)}</span>
                    ${s.showZhuyin ? `<span class="font-hanzi" style="font-size:12px;">${escapeHtml(opt.zhuyin)}</span>` : ''}
                  </button>
                `;
              })
              .join('')}
          </div>
        `
            : ''
        }
      </div>
    `;
  } else {
    deskHtml = `
      <div class="b2b-round-body" style="justify-content:center;align-items:center;text-align:center;gap:14px;">
        <div class="b2b-stamped-seal font-hanzi animate-pop-in">錦祿<br/>商行印</div>
        <div class="font-signboard" style="font-size:26px;font-weight:900;color:#C83E37;">🎉 簽約成功！Hợp Đồng Xuất Khẩu Đã Ký Kết!</div>
        <div class="retro-card-sm" style="width:100%;padding:16px;background:#FFFDF7;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">
          <div class="retro-card-sm" style="padding:12px;background:#FEF3C7;">
            <div style="font-size:13px;font-weight:800;">💰 Thanh toán ngay</div>
            <div class="font-signboard" style="font-size:24px;color:#C83E37;">+${escapeHtml(formatNTD(b2b.finalPayout))}</div>
          </div>
          <div class="retro-card-sm" style="padding:12px;background:#E6F4EE;">
            <div style="font-size:13px;font-weight:800;">🚢 Thu nhập thụ động</div>
            <div class="font-signboard" style="font-size:22px;color:#1B7A56;">+NT$25,000/ngày</div>
          </div>
          <div class="retro-card-sm" style="padding:12px;background:#DBEAFE;">
            <div style="font-size:13px;font-weight:800;">📚 Từ vựng TOCFL C1</div>
            <div class="font-signboard" style="font-size:24px;color:#1D4ED8;">+200 字</div>
          </div>
        </div>
        <div class="hud-group" style="gap:12px;">
          <button type="button" data-b2b-act="next-contract" class="btn-3d btn-gold" style="padding:11px 22px;font-size:16px;">🌐 Đàm phán đối tác tiếp theo →</button>
          <button type="button" data-b2b-act="back-street" class="btn-3d btn-jade" style="padding:11px 22px;font-size:16px;">🏠 Về Phố Cổ 老街</button>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="interior-full-screen">
      <div class="retro-card interior-shell ls-studio-shell">
        <div class="modal-header" style="background:linear-gradient(90deg,#1E3A8A,#1D4ED8,#0369A1);">
          <div class="hud-group-nowrap" style="gap:8px;min-width:0;flex:1;overflow:hidden;">
            <span class="badge-pill font-hanzi" style="background:#F2B749;color:#3B2313;font-size:13px;flex-shrink:0;">🌐 貿易總部</span>
            <span class="font-signboard" style="font-size:clamp(14px,1.5vw,21px);font-weight:900;color:#FFF9DB;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Đàm Phán Xuất Khẩu B2B (GĐ8)</span>
          </div>
          <div class="hud-group-nowrap" style="gap:6px;flex-shrink:0;">
            <span class="badge-pill hud-hide-portrait" style="background:#E6F4EE;color:#145A3E;font-size:13px;">🚢 +${escapeHtml(formatNTD(passiveDaily))}/ngày</span>
            <span class="badge-pill hud-hide-portrait" style="background:#FEF3C7;font-size:13px;">Đã ký: ${signedIds.length}/${B2B_CONTRACT_SCENARIOS.length}</span>
            <button type="button" data-b2b-act="back-street" class="btn-3d btn-cream subscreen-back-btn" style="padding:5px 12px;font-size:13.5px;">← Về 老街</button>
          </div>
        </div>

        <div class="b2b-2col-grid">
          <!-- LEFT COLUMN: Advisors & Partner Selector -->
          <div class="retro-card-sm b2b-left-col">
            <div style="display:flex;align-items:flex-end;justify-content:center;gap:8px;padding:10px 6px;background:linear-gradient(180deg,#DBEAFE,#FAF3E0);border-radius:14px;border:2px solid #4A3525;">
              ${renderPlayerAvatarSvg(s.playerAvatar, { size: 84, facing: 'right', showShadow: false })}
              ${renderBusinessTieRabbitSvg(s.storeTier >= 9)}
              ${renderFullBodyPersonSvg(zhangNpc, { size: 82, walking: false, facing: 'left' })}
            </div>

            <div class="retro-card-sm" style="padding:10px 12px;background:#FFFDF7;">
              <div style="font-size:13px;font-weight:900;color:#1D4ED8;">🤝 Đối tác hiện tại:</div>
              <div class="font-hanzi" style="font-size:17px;font-weight:900;">${escapeHtml(sc.buyerNameHanzi)}</div>
              <div style="font-size:13px;font-weight:800;color:#5C3A21;">${escapeHtml(sc.country)}</div>
              <div style="font-size:13px;font-weight:800;color:#1B7A56;margin-top:4px;">${escapeHtml(b2b.advisorNote)}</div>
            </div>

            <div class="b2b-round-steps">
              <span class="badge-pill" style="background:${b2b.round >= 1 ? '#DBEAFE' : '#F1F5F9'};font-size:12.5px;">① Soi bẫy</span>
              <span class="badge-pill" style="background:${b2b.round >= 2 ? '#FEF3C7' : '#F1F5F9'};font-size:12.5px;">② Chiết khấu 折</span>
              <span class="badge-pill" style="background:${b2b.round >= 3 ? '#E6F4EE' : '#F1F5F9'};font-size:12.5px;">③ Mộc đỏ 印</span>
            </div>

            <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;">
              ${B2B_CONTRACT_SCENARIOS.map((c, idx) => {
                const isDone = signedIds.includes(c.id);
                const isCur = idx === b2b.contractIdx;
                return `<button type="button" data-b2b-pick="${idx}" class="btn-3d ${isCur ? 'btn-gold' : isDone ? 'btn-jade' : 'btn-cream'}" style="padding:5px 4px;font-size:12px;">${isDone ? '✓' : `#${idx + 1}`}</button>`;
              }).join('')}
            </div>
          </div>

          <!-- RIGHT COLUMN: Active 3-Round Negotiation Desk -->
          <div class="retro-card-sm b2b-right-col">
            ${deskHtml}
          </div>
        </div>
      </div>
    </div>
  `;

  container.onclick = (e) => {
    const speakEl = e.target.closest('[data-b2b-speak]');
    if (speakEl) {
      e.stopPropagation();
      soundEngine.speakChinese(speakEl.getAttribute('data-b2b-speak'));
      return;
    }

    const pickIdx = e.target.closest('[data-b2b-pick]')?.getAttribute('data-b2b-pick');
    if (pickIdx !== undefined && pickIdx !== null) {
      initB2bState(Number(pickIdx));
      renderB2bContractScreen(container);
      return;
    }

    const act = e.target.closest('[data-b2b-act]')?.getAttribute('data-b2b-act');
    if (act === 'back-street') {
      resetB2bSession();
      setScreen('street');
      return;
    }
    if (act === 'toggle-vi') {
      b2b.showVi = !b2b.showVi;
      renderB2bContractScreen(container);
      return;
    }
    if (act === 'next-contract') {
      initB2bState(b2b.contractIdx + 1);
      renderB2bContractScreen(container);
      return;
    }
    if (act === 'stamp-seal' && b2b.round === 3 && b2b.valuationCorrect) {
      b2b.sealStamped = true;
      b2b.round = 4;
      completeB2bContract({
        contractId: sc.id,
        payout: b2b.finalPayout,
        repGain: 80,
        passiveDailyGain: 25000,
      });
      soundEngine.playSfx('coin');
      soundEngine.speakChinese('蓋章簽約完成！祝雙方合作愉快，長長久久！');
      renderB2bContractScreen(container);
      return;
    }

    const clId = e.target.closest('[data-b2b-clause]')?.getAttribute('data-b2b-clause');
    if (clId && b2b.round === 1) {
      const cl = sc.clauses.find((x) => x.id === clId);
      if (!cl) return;
      if (cl.isTrap) {
        b2b.trapSolved = true;
        b2b.wrongClauseId = null;
        b2b.advisorNote = `✅ Chuẩn xác! ${cl.trapExplainVi}`;
        soundEngine.playSfx('coin');
        soundEngine.speakChinese('太好了，我們要求修改這條不公平的條款！');
        b2b.round = 2;
      } else {
        b2b.wrongClauseId = cl.id;
        soundEngine.playSfx('error');
      }
      renderB2bContractScreen(container);
      return;
    }

    const offId = e.target.closest('[data-b2b-offer]')?.getAttribute('data-b2b-offer');
    if (offId && b2b.round === 2) {
      const off = sc.counterOffers.find((x) => x.id === offId);
      if (!off) return;
      b2b.chosenOffer = off;
      b2b.finalPayout = Math.max(150000, Math.min(600000, sc.payoutBase + off.payoutBonus));
      soundEngine.playSfx(off.quality === 'best' ? 'coin' : 'click');
      soundEngine.speakChinese(off.hanzi);
      b2b.advisorNote =
        off.quality === 'best'
          ? `🌟 Đàm phán xuất sắc! Bảo vệ biên lợi nhuận thành công (+${formatNTD(off.payoutBonus)}). Sang bước đọc giá trị hợp đồng & đóng mộc đỏ!`
          : `📝 Đối tác đã đồng ý phương án này. Hãy đọc chuẩn trị giá hợp đồng bằng tiếng Hoa để đóng dấu đỏ!`;
      b2b.round = 3;
      renderB2bContractScreen(container);
      return;
    }

    const valAmt = e.target.closest('[data-b2b-val]')?.getAttribute('data-b2b-val');
    if (valAmt && b2b.round === 3 && !b2b.valuationCorrect) {
      const picked = Number(valAmt);
      if (picked === sc.valuationAmount) {
        b2b.valuationCorrect = true;
        b2b.valuationWrongAmt = null;
        soundEngine.playSfx('coin');
        const matchedOpt = b2b.priceChoices.find((o) => o.amount === picked);
        if (matchedOpt) soundEngine.speakChinese(matchedOpt.hanzi);
        b2b.advisorNote = '✅ Đọc trị giá chính xác! Hãy bấm nút Mộc Đỏ 「錦祿商行印」 để hoàn tất ký kết!';
      } else {
        b2b.valuationWrongAmt = picked;
        soundEngine.playSfx('error');
      }
      renderB2bContractScreen(container);
    }
  };
}
