import { escapeHtml } from '../core/format.js';
import { soundEngine } from '../core/soundEngine.js';
import { completeDay0, getState, setPhoneticMode } from '../core/state.js';
import { renderItemIconSvg } from './itemIcons.js';
import { renderFullBodyPersonSvg, renderLuckyRabbitSvg } from './svgArt.js';

const TONE_CARDS = [
  {
    tone: 'Thanh 1 (ˉ)',
    desc: 'Cao & bằng',
    hanzi: '杯',
    pinyin: 'bēi',
    zhuyin: 'ㄅㄟ',
    vi: 'cái ly/cốc',
    svgPath: '<path d="M8 12 L72 12" fill="none" stroke="#C83E37" stroke-width="4" stroke-linecap="round"/>',
  },
  {
    tone: 'Thanh 2 (ˊ)',
    desc: 'Đi lên như hỏi',
    hanzi: '糖',
    pinyin: 'táng',
    zhuyin: 'ㄊㄤˊ',
    vi: 'đường / kẹo',
    svgPath: '<path d="M8 32 L72 10" fill="none" stroke="#1B7A56" stroke-width="4" stroke-linecap="round"/>',
  },
  {
    tone: 'Thanh 3 (ˇ)',
    desc: 'Xuống rồi lên',
    hanzi: '米',
    pinyin: 'mǐ',
    zhuyin: 'ㄇㄧˇ',
    vi: 'gạo',
    svgPath: '<path d="M8 22 L38 35 L72 12" fill="none" stroke="#0284C7" stroke-width="4" stroke-linecap="round"/>',
  },
  {
    tone: 'Thanh 4 (ˋ)',
    desc: 'Rơi dứt khoát',
    hanzi: '賣',
    pinyin: 'mài',
    zhuyin: 'ㄇㄞˋ',
    vi: 'bán hàng',
    svgPath: '<path d="M8 10 L72 34" fill="none" stroke="#9333EA" stroke-width="4" stroke-linecap="round"/>',
  },
  {
    tone: 'Thanh nhẹ (˙)',
    desc: 'Ngắn & nhẹ',
    hanzi: '的',
    pinyin: 'de',
    zhuyin: '˙ㄉㄜ',
    vi: 'của...',
    svgPath: '<circle cx="40" cy="22" r="5" fill="#D97706"/>',
  },
];

const BASIC_NUMBERS = [
  { val: 1, hanzi: '一', pinyin: 'yī', zhuyin: 'ㄧ' },
  { val: 2, hanzi: '二', pinyin: 'èr', zhuyin: 'ㄦˋ' },
  { val: 3, hanzi: '三', pinyin: 'sān', zhuyin: 'ㄙㄢ' },
  { val: 4, hanzi: '四', pinyin: 'sì', zhuyin: 'ㄙˋ' },
  { val: 5, hanzi: '五', pinyin: 'wǔ', zhuyin: 'ㄨˇ' },
  { val: 6, hanzi: '六', pinyin: 'liù', zhuyin: 'ㄌㄧㄡˋ' },
  { val: 7, hanzi: '七', pinyin: 'qī', zhuyin: 'ㄑㄧ' },
  { val: 8, hanzi: '八', pinyin: 'bā', zhuyin: 'ㄅㄚ' },
  { val: 9, hanzi: '九', pinyin: 'jiǔ', zhuyin: 'ㄐㄧㄡˇ' },
  { val: 10, hanzi: '十', pinyin: 'shí', zhuyin: 'ㄕˊ' },
  { val: 100, hanzi: '百', pinyin: 'bǎi', zhuyin: 'ㄅㄞˇ' },
];

const NUMBER_PRACTICE = [
  {
    price: 5,
    correct: '五塊',
    options: [
      { hanzi: '五塊', pinyin: 'wǔ kuài', zhuyin: 'ㄨˇ ㄎㄨㄞˋ' },
      { hanzi: '十塊', pinyin: 'shí kuài', zhuyin: 'ㄕˊ ㄎㄨㄞˋ' },
      { hanzi: '四塊', pinyin: 'sì kuài', zhuyin: 'ㄙˋ ㄎㄨㄞˋ' },
    ],
  },
  {
    price: 15,
    correct: '十五塊',
    options: [
      { hanzi: '五十塊', pinyin: 'wǔshí kuài', zhuyin: 'ㄨˇ ㄕˊ ㄎㄨㄞˋ' },
      { hanzi: '十五塊', pinyin: 'shíwǔ kuài', zhuyin: 'ㄕˊ ㄨˇ ㄎㄨㄞˋ' },
      { hanzi: '十三塊', pinyin: 'shísān kuài', zhuyin: 'ㄕˊ ㄙㄢ ㄎㄨㄞˋ' },
    ],
  },
  {
    price: 40,
    correct: '四十塊',
    options: [
      { hanzi: '十四塊', pinyin: 'shísì kuài', zhuyin: 'ㄕˊ ㄙˋ ㄎㄨㄞˋ' },
      { hanzi: '四十塊', pinyin: 'sìshí kuài', zhuyin: 'ㄙˋ ㄕˊ ㄎㄨㄞˋ' },
      { hanzi: '四百塊', pinyin: 'sìbǎi kuài', zhuyin: 'ㄙˋ ㄅㄞˇ ㄎㄨㄞˋ' },
    ],
  },
];

const CORE_RADICALS = [
  { char: '艹', name: 'Bộ Thảo', meaning: 'Cây cỏ, lá trà' },
  { char: '氵', name: 'Bộ Thủy', meaning: 'Nước, đồ uống' },
  { char: '飠', name: 'Bộ Thực', meaning: 'Đồ ăn, cơm' },
  { char: '木', name: 'Bộ Mộc', meaning: 'Gỗ, ly cốc xưa' },
  { char: '口', name: 'Bộ Khẩu', meaning: 'Miệng, uống vào' },
];

const RADICAL_PUZZLES = [
  { id: 'tea', hanzi: '茶', pinyin: 'chá', zhuyin: 'ㄔㄚˊ', vi: 'trà', radical: '艹' },
  { id: 'juice', hanzi: '果汁', pinyin: 'guǒzhī', zhuyin: 'ㄍㄨㄛˇ ㄓ', vi: 'nước ép', radical: '氵' },
  { id: 'rice', hanzi: '飯', pinyin: 'fàn', zhuyin: 'ㄈㄢˋ', vi: 'cơm', radical: '飠' },
  { id: 'cup', hanzi: '杯子', pinyin: 'bēizi', zhuyin: 'ㄅㄟ ㄗ˙', vi: 'cái ly', radical: '木' },
  { id: 'coffee', hanzi: '咖啡', pinyin: 'kāfēi', zhuyin: 'ㄎㄚ ㄈㄟ', vi: 'cà phê', radical: '口' },
];

const TRIAL_ORDERS = [
  {
    customer: { skinColor: '#FDE2C8', hairColor: '#4A3525', shirtColor: '#0284C7', hairStyle: 'bob', accessory: 'glasses' },
    targetId: 'soy_milk',
    sentenceHanzi: '請給我一杯豆漿。',
    chunks: [
      { hanzi: '請給我', pinyin: 'qǐng gěi wǒ', zhuyin: 'ㄑㄧㄥˇ ㄍㄟˇ ㄨㄛˇ', vi: 'Làm ơn đưa tôi', bg: '#E0F2FE' },
      { hanzi: '一杯', pinyin: 'yī bēi', zhuyin: 'ㄧ ㄅㄟ', vi: '1 ly', bg: '#FEF3C7' },
      { hanzi: '豆漿', pinyin: 'dòujiāng', zhuyin: 'ㄉㄡˋ ㄐㄧㄤ', vi: 'sữa đậu nành', bg: '#E6F4EE' },
    ],
    choices: [
      { id: 'soy_milk', hanzi: '豆漿', vi: 'Sữa đậu nành' },
      { id: 'apple', hanzi: '蘋果', vi: 'Quả táo' },
      { id: 'water', hanzi: '礦泉水', vi: 'Nước suối' },
    ],
  },
  {
    customer: { skinColor: '#F6D5B8', hairColor: '#1F2937', shirtColor: '#1B7A56', hairStyle: 'short', accessory: 'hat' },
    targetId: 'apple',
    sentenceHanzi: '我要一個蘋果。',
    chunks: [
      { hanzi: '我要', pinyin: 'wǒ yào', zhuyin: 'ㄨㄛˇ ㄧㄠˋ', vi: 'Tôi muốn', bg: '#E0F2FE' },
      { hanzi: '一個', pinyin: 'yī gè', zhuyin: 'ㄧ ㄍㄜ˙', vi: '1 quả', bg: '#FEF3C7' },
      { hanzi: '蘋果', pinyin: 'píngguǒ', zhuyin: 'ㄆㄧㄥˊ ㄍㄨㄛˇ', vi: 'quả táo', bg: '#E6F4EE' },
    ],
    choices: [
      { id: 'bubble_tea', hanzi: '珍珠奶茶', vi: 'Trà sữa trân châu' },
      { id: 'apple', hanzi: '蘋果', vi: 'Quả táo' },
      { id: 'banana', hanzi: '香蕉', vi: 'Quả chuối' },
    ],
  },
];

let d0 = {
  step: 1,
  numIdx: 0,
  numSolved: [false, false, false],
  numFeedback: '',
  radIdx: 0,
  radSolved: [],
  radFeedback: '',
  trialIdx: 0,
  trialFeedback: '',
  completedBadge: false,
};

export function resetDay0Session() {
  d0 = {
    step: 1,
    numIdx: 0,
    numSolved: [false, false, false],
    numFeedback: '',
    radIdx: 0,
    radSolved: [],
    radFeedback: '',
    trialIdx: 0,
    trialFeedback: '',
    completedBadge: false,
  };
}

export function renderDay0Modal(container, { onComplete }) {
  const s = getState();
  let stepBody = '';

  if (d0.completedBadge) {
    stepBody = `
      <div class="stack-md" style="text-align:center;padding:12px 6px;">
        <div style="display:flex;justify-content:center;">
          ${renderLuckyRabbitSvg({ mood: 'cheering', size: 'lg', showBubble: true, bubbleText: '太棒了！' })}
        </div>
        <div class="retro-card-sm" style="padding:18px;background:#E6F4EE;border-color:var(--accent-jade);">
          <div style="font-size:32px;">🏅</div>
          <h3 class="font-signboard" style="margin:6px 0;font-size:24px;color:var(--accent-jade);">Chứng nhận Chủ tiệm Tập sự</h3>
          <div class="font-hanzi" style="font-size:18px;font-weight:900;color:var(--accent-main);">實習店長證書 · Đã nắm vững thanh điệu, số đếm NT$ &amp; bộ thủ!</div>
        </div>
        <button type="button" data-d0="finish-badge" class="btn-3d btn-jade" style="width:100%;padding:14px;font-size:17px;">Vào Ngày 1 Nhận Lì Xì Khai Trương →</button>
      </div>
    `;
  } else if (d0.step === 1) {
    stepBody = `
      <div class="stack-md">
        <div class="retro-card-sm flex-row-between" style="padding:12px 14px;background:var(--panel-bg-alt);">
          <div>
            <div style="font-size:15px;font-weight:900;">1. Chọn kiểu hiển thị phiên âm bạn thích:</div>
            <div style="font-size:13px;opacity:0.85;">Đài Loan dùng 注音 (Chú âm), Pinyin dùng chữ Latin dễ đọc.</div>
          </div>
          <div class="hud-group">
            ${['pinyin', 'zhuyin', 'both']
              .map(
                (m) => `
              <button type="button" data-d0-phonetic="${m}" class="btn-3d ${s.phoneticMode === m ? 'btn-jade' : 'btn-cream'}" style="padding:7px 12px;font-size:13px;">
                ${m === 'pinyin' ? 'Chỉ Pinyin' : m === 'zhuyin' ? 'Chỉ 注音' : 'Cả hai (Khuyên dùng)'}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div>
          <div style="font-size:15px;font-weight:900;margin-bottom:8px;">2. Bấm từng thẻ để nghe 4 thanh điệu + thanh nhẹ (聲調):</div>
          <div class="grid-3">
            ${TONE_CARDS.map(
              (tc) => `
              <button type="button" data-d0-speak="${tc.hanzi}" class="retro-card-sm stack-sm" style="padding:12px;text-align:center;background:#FFFDF7;">
                <div style="font-size:12px;font-weight:900;color:var(--accent-main);">${tc.tone} · ${tc.desc}</div>
                <svg viewBox="0 0 80 42" style="width:90px;height:40px;margin:0 auto;">${tc.svgPath}</svg>
                <div class="font-hanzi" style="font-size:32px;font-weight:900;">${tc.hanzi}</div>
                <div style="font-size:15px;font-weight:800;color:var(--accent-jade);">${tc.pinyin} ${s.showZhuyin ? `· ${tc.zhuyin}` : ''}</div>
                <div style="font-size:13px;">${tc.vi} 🔊</div>
              </button>
            `
            ).join('')}
          </div>
        </div>

        <div style="text-align:right;">
          <button type="button" data-d0="next-step" class="btn-3d btn-jade" style="padding:12px 24px;font-size:16px;">Sang Bước 2: Số đếm NT$ →</button>
        </div>
      </div>
    `;
  } else if (d0.step === 2) {
    const curQ = NUMBER_PRACTICE[d0.numIdx];
    const allNumDone = d0.numSolved.every(Boolean);
    stepBody = `
      <div class="stack-md">
        <div>
          <div style="font-size:15px;font-weight:900;margin-bottom:8px;">Bấm để nghe số đếm từ 1–100 (數字):</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${BASIC_NUMBERS.map(
              (n) => `
              <button type="button" data-d0-speak="${n.hanzi}" class="retro-card-sm" style="min-width:74px;padding:8px 10px;text-align:center;background:#FFFDF7;">
                <div class="font-hanzi" style="font-size:24px;font-weight:900;">${n.hanzi}</div>
                <div style="font-size:12px;font-weight:800;color:var(--accent-jade);">${n.val} · ${n.pinyin}</div>
                ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:11px;">${n.zhuyin}</div>` : ''}
              </button>
            `
            ).join('')}
          </div>
        </div>

        <div class="grid-3">
          <div class="retro-card-sm" style="padding:10px 12px;background:#FEF3C7;text-align:center;">
            <div class="font-hanzi" style="font-size:18px;font-weight:900;">十 + 三 = 十三</div>
            <div style="font-size:13px;font-weight:800;">10 + 3 = <strong>13</strong></div>
          </div>
          <div class="retro-card-sm" style="padding:10px 12px;background:#E6F4EE;text-align:center;">
            <div class="font-hanzi" style="font-size:18px;font-weight:900;">三 + 十 = 三十</div>
            <div style="font-size:13px;font-weight:800;">3 × 10 = <strong>30</strong></div>
          </div>
          <div class="retro-card-sm" style="padding:10px 12px;background:#E0F2FE;text-align:center;">
            <div class="font-hanzi" style="font-size:18px;font-weight:900;">塊 (kuài · ㄎㄨㄞˋ)</div>
            <div style="font-size:13px;font-weight:800;">Đơn vị tiền Đài · <strong>兩塊 = NT$2</strong></div>
          </div>
        </div>

        <div class="retro-card-sm stack-sm" style="padding:14px;background:var(--panel-bg-alt);">
          <div class="flex-row-between">
            <strong style="font-size:15px;">Thực hành đọc giá tại 收銀台 (${d0.numIdx + 1}/3):</strong>
            <span class="badge-pill" style="background:#FFFDF7;">Không giới hạn thời gian</span>
          </div>
          <div style="text-align:center;font-size:32px;font-weight:900;color:var(--accent-main);" class="font-signboard">NT$${curQ.price}</div>
          <div class="grid-3">
            ${curQ.options
              .map(
                (opt) => `
              <button type="button" data-d0-num="${opt.hanzi}" class="btn-3d ${d0.numSolved[d0.numIdx] && opt.hanzi === curQ.correct ? 'btn-jade' : 'btn-cream'}" style="flex-direction:column;padding:12px;">
                <span class="font-hanzi" style="font-size:20px;font-weight:900;">${opt.hanzi}</span>
                <span style="font-size:12px;">${opt.pinyin} ${s.showZhuyin ? `· ${opt.zhuyin}` : ''}</span>
              </button>
            `
              )
              .join('')}
          </div>
          ${d0.numFeedback ? `<div class="badge-pill" style="justify-content:center;padding:6px;background:#FFFDF7;">${escapeHtml(d0.numFeedback)}</div>` : ''}
        </div>

        <div class="flex-row-between">
          <button type="button" data-d0="prev-step" class="btn-3d btn-cream">← Quay lại</button>
          <button type="button" data-d0="next-step" ${!allNumDone ? 'disabled' : ''} class="btn-3d btn-jade" style="padding:12px 24px;font-size:16px;">
            ${allNumDone ? 'Sang Bước 3: Giải mã Bộ thủ →' : 'Hãy đọc đúng cả 3 giá trên nhé!'}
          </button>
        </div>
      </div>
    `;
  } else if (d0.step === 3) {
    const curRad = RADICAL_PUZZLES[d0.radIdx];
    const allRadDone = d0.radSolved.length === RADICAL_PUZZLES.length;
    stepBody = `
      <div class="stack-md">
        <div style="font-size:15px;font-weight:900;">5 Bộ thủ vàng trong tiệm tạp hoá (bấm bộ để chọn):</div>
        <div class="grid-5" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;">
          ${CORE_RADICALS.map(
            (r) => `
            <button type="button" data-d0-rad="${r.char}" class="btn-3d btn-cream" style="flex-direction:column;padding:10px 6px;">
              <span class="font-hanzi" style="font-size:28px;font-weight:900;color:var(--accent-main);">${r.char}</span>
              <span style="font-size:12px;">${r.name}</span>
              <span style="font-size:11px;opacity:0.8;">${r.meaning}</span>
            </button>
          `
          ).join('')}
        </div>

        <div class="retro-card-sm stack-sm" style="padding:16px;text-align:center;background:#FFFDF7;">
          <div style="font-size:14px;font-weight:800;">Ghép món hàng vào đúng bộ thủ (${d0.radSolved.length}/${RADICAL_PUZZLES.length}):</div>
          ${
            allRadDone
              ? `<div style="font-size:20px;font-weight:900;color:var(--accent-jade);">🎉 Xuất sắc! Bạn đã biết cách nhìn bộ thủ đoán nghĩa chữ Phồn thể!</div>`
              : `<div>
                  <div class="font-hanzi" style="font-size:44px;font-weight:900;color:var(--accent-jade);">${curRad.hanzi}</div>
                  <div style="font-size:15px;font-weight:800;">${curRad.pinyin} ${s.showZhuyin ? `· ${curRad.zhuyin}` : ''} · <strong>${curRad.vi}</strong></div>
                  <div style="font-size:13px;margin-top:4px;opacity:0.85;">Chữ này chứa bộ nào ở trên? Hãy bấm vào bộ thủ tương ứng!</div>
                </div>`
          }
          ${d0.radFeedback ? `<div class="badge-pill" style="justify-content:center;padding:6px;background:#FEF3C7;">${escapeHtml(d0.radFeedback)}</div>` : ''}
        </div>

        <div class="flex-row-between">
          <button type="button" data-d0="prev-step" class="btn-3d btn-cream">← Quay lại</button>
          <button type="button" data-d0="next-step" ${!allRadDone ? 'disabled' : ''} class="btn-3d btn-jade" style="padding:12px 24px;font-size:16px;">
            ${allRadDone ? 'Sang Bước 4: Bán thử nghiệm →' : 'Xếp xong 5 món để mở khoá →'}
          </button>
        </div>
      </div>
    `;
  } else {
    const ord = TRIAL_ORDERS[d0.trialIdx];
    stepBody = `
      <div class="stack-md">
        <div class="retro-card-sm" style="padding:16px;background:#FFFDF7;">
          <div class="flex-row-between" style="margin-bottom:10px;">
            <span class="badge-pill" style="background:#E6F4EE;color:var(--accent-jade);">Ca thử nghiệm ${d0.trialIdx + 1}/2</span>
            <button type="button" data-d0-speak="${ord.sentenceHanzi}" class="btn-3d btn-gold" style="padding:6px 12px;font-size:13px;">🔊 Nghe câu khách nói</button>
          </div>
          <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;justify-content:center;">
            ${renderFullBodyPersonSvg(ord.customer, { size: 96 })}
            <div class="speech-bubble-puffy" style="flex:1;min-width:250px;">
              <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">
                ${ord.chunks
                  .map(
                    (c) => `
                  <div style="padding:8px 12px;border-radius:14px;border:2px solid #3B2313;background:${c.bg};text-align:center;">
                    <div class="font-hanzi" style="font-size:20px;font-weight:900;">${c.hanzi}</div>
                    <div style="font-size:12px;font-weight:800;color:var(--accent-jade);">${c.pinyin}</div>
                    ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:11px;">${c.zhuyin}</div>` : ''}
                    <div style="font-size:12px;font-weight:700;">${c.vi}</div>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </div>

        <div style="font-size:15px;font-weight:900;">Chọn đúng món hàng trên kệ để giao cho khách:</div>
        <div class="grid-3">
          ${ord.choices
            .map(
              (ch) => `
            <button type="button" data-d0-serve="${ch.id}" class="btn-3d btn-cream" style="flex-direction:column;padding:14px;">
              ${renderItemIconSvg(ch.id, 52)}
              <span class="font-hanzi" style="font-size:20px;font-weight:900;">${ch.hanzi}</span>
              <span style="font-size:13px;">${ch.vi}</span>
            </button>
          `
            )
            .join('')}
        </div>
        ${d0.trialFeedback ? `<div class="badge-pill" style="justify-content:center;padding:8px;background:#FCECEB;color:var(--accent-main);">${escapeHtml(d0.trialFeedback)}</div>` : ''}
      </div>
    `;
  }

  const isAlreadyOpen = Boolean(container.querySelector('#day0-modal-card'));
  const popCls = isAlreadyOpen ? '' : 'animate-pop-in';
  const prevScrollTop = isAlreadyOpen
    ? container.querySelector('.modal-body-scroll')?.scrollTop ?? 0
    : 0;

  container.innerHTML = `
    <div class="modal-backdrop" style="z-index:65;">
      <div id="day0-modal-card" class="retro-card modal-card modal-card-xl ${popCls}">
        <div class="modal-header" style="background:#1B7A56;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            <span style="font-size:20px;flex-shrink:0;">🎓</span>
            <div style="min-width:0;">
              <div class="font-signboard" style="font-size:clamp(14px,1.5vw,20px);font-weight:900;color:#FDE68A;line-height:1.2;">
                Ngày 0: Tập Sự Mở Tiệm (${d0.completedBadge ? 'Hoàn tất!' : `Bước ${d0.step}/4`})
              </div>
              <div class="hud-hide-portrait" style="font-size:12px;">Khoá nhập môn tiếng Hoa Phồn thể Đài Loan cùng Phúc Thỏ (福兔)</div>
            </div>
          </div>
          <button type="button" data-d0="skip" class="btn-3d btn-cream subscreen-back-btn" style="padding:6px 12px;font-size:12.5px;">Bỏ qua →</button>
        </div>

        <div class="modal-body-scroll stack-md">
          <div style="display:flex;align-items:center;gap:12px;background:var(--panel-bg-alt);padding:10px 14px;border-radius:18px;border:2px solid #3B2313;">
            ${renderLuckyRabbitSvg({ mood: 'cheering', size: 'sm' })}
            <div style="font-size:14px;font-weight:800;">
              ${
                d0.step === 1
                  ? 'Phúc Thỏ: “Tiếng Hoa dùng 4 thanh điệu để phân biệt nghĩa. Bấm nghe thử từng thẻ nha!”'
                  : d0.step === 2
                    ? 'Phúc Thỏ: “Khi tính tiền tại Đài Loan dùng chữ 塊 (kuài). Hãy luyện ghép số 1–100 nhé!”'
                    : d0.step === 3
                      ? 'Phúc Thỏ: “Đừng học vẹt nét chữ! Nhìn bộ thủ là đoán ngay nhóm đồ ăn hay đồ uống.”'
                      : 'Phúc Thỏ: “Khách tới rồi! Đọc từng cụm màu và bấm đưa đúng món cho khách nha!”'
              }
            </div>
          </div>
          ${stepBody}
        </div>
      </div>
    </div>
  `;

  if (prevScrollTop > 0) {
    const scrollBody = container.querySelector('.modal-body-scroll');
    if (scrollBody) scrollBody.scrollTop = prevScrollTop;
  }

  container.onclick = (e) => {
    const speakEl = e.target.closest('[data-d0-speak]');
    if (speakEl) {
      soundEngine.speakChinese(speakEl.getAttribute('data-d0-speak'));
      return;
    }

    const phBtn = e.target.closest('[data-d0-phonetic]');
    if (phBtn) {
      setPhoneticMode(phBtn.getAttribute('data-d0-phonetic'));
      return;
    }

    const numBtn = e.target.closest('[data-d0-num]');
    if (numBtn) {
      const picked = numBtn.getAttribute('data-d0-num');
      const curQ = NUMBER_PRACTICE[d0.numIdx];
      soundEngine.speakChinese(picked);
      if (picked === curQ.correct) {
        soundEngine.playSfx('coin');
        d0.numSolved[d0.numIdx] = true;
        if (d0.numIdx < NUMBER_PRACTICE.length - 1) {
          d0.numIdx += 1;
          d0.numFeedback = 'Chuẩn xác! Câu tiếp theo nào~';
        } else {
          d0.numFeedback = 'Hoàn hảo! Bạn đã thuộc cách đọc tiền NT$!';
        }
      } else {
        soundEngine.playSfx('error');
        d0.numFeedback = 'Chưa đúng rồi! Nhớ kỹ 15 = 十 + 五, 40 = 四 + 十 nhé.';
      }
      renderDay0Modal(container, { onComplete });
      return;
    }

    const radBtn = e.target.closest('[data-d0-rad]');
    if (radBtn) {
      const pickedRad = radBtn.getAttribute('data-d0-rad');
      const curRad = RADICAL_PUZZLES[d0.radIdx];
      if (!curRad || d0.radSolved.length === RADICAL_PUZZLES.length) return;
      if (pickedRad === curRad.radical) {
        soundEngine.playSfx('coin');
        soundEngine.speakChinese(curRad.hanzi);
        d0.radSolved.push(curRad.id);
        if (d0.radIdx < RADICAL_PUZZLES.length - 1) {
          d0.radIdx += 1;
          d0.radFeedback = `Đúng rồi! ${curRad.hanzi} có bộ ${pickedRad}.`;
        } else {
          d0.radFeedback = 'Tuyệt vời! Bạn đã giải mã hết 5 chữ!';
        }
      } else {
        soundEngine.playSfx('error');
        d0.radFeedback = `Gợi ý: Nhìn phần đầu hoặc bên trái chữ ${curRad.hanzi} (${curRad.vi}) xem thuộc bộ nào nhé!`;
      }
      renderDay0Modal(container, { onComplete });
      return;
    }

    const serveBtn = e.target.closest('[data-d0-serve]');
    if (serveBtn) {
      const id = serveBtn.getAttribute('data-d0-serve');
      const ord = TRIAL_ORDERS[d0.trialIdx];
      if (id === ord.targetId) {
        soundEngine.playSfx('coin');
        soundEngine.speakChinese('謝謝！');
        if (d0.trialIdx < TRIAL_ORDERS.length - 1) {
          d0.trialIdx += 1;
          d0.trialFeedback = '';
        } else {
          d0.completedBadge = true;
        }
      } else {
        soundEngine.playSfx('error');
        soundEngine.speakChinese('不是這個。');
        d0.trialFeedback = 'Khách nói 不是這個 (Không phải món này) — thử nhìn lại cụm xanh lá bên trên!';
      }
      renderDay0Modal(container, { onComplete });
      return;
    }

    const act = e.target.closest('[data-d0]')?.getAttribute('data-d0');
    if (act === 'next-step') {
      d0.step = Math.min(4, d0.step + 1);
      if (d0.step === 4) soundEngine.speakChinese(TRIAL_ORDERS[0].sentenceHanzi);
      renderDay0Modal(container, { onComplete });
    } else if (act === 'prev-step') {
      d0.step = Math.max(1, d0.step - 1);
      renderDay0Modal(container, { onComplete });
    } else if (act === 'finish-badge') {
      soundEngine.playSfx('coin');
      completeDay0(true);
      onComplete();
    } else if (act === 'skip') {
      soundEngine.playSfx('close');
      completeDay0(false);
      onComplete();
    }
  };
}
