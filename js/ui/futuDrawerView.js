// js/ui/futuDrawerView.js — Context-aware 福兔 (Phúc Thỏ) AI Assistant Slide-Over Drawer / Bottom Sheet
import { escapeHtml, formatNTD } from '../core/format.js';
import { askFutuAgent, enrichZhuyin } from '../core/futuAgent.js';
import { soundEngine } from '../core/soundEngine.js';
import { getState, recordWordPractice, setScreen } from '../core/state.js';
import { applyFutuRestockProposalToMarket } from './marketView.js';
import { renderLuckyRabbitSvg } from './svgArt.js';

let drawerState = {
  messages: [],
  loading: false,
  lastMode: 'offline_fallback',
  lastMood: 'happy',
  draftInput: '',
  nextMsgId: 1,
  appliedCartMsgIds: new Set(),
  drillAnswers: {}, // { `${msgId}:${qIdx}`: pickedOptionId }
};

export function resetFutuDrawerSession() {
  drawerState = {
    messages: [],
    loading: false,
    lastMode: 'offline_fallback',
    lastMood: 'happy',
    draftInput: '',
    nextMsgId: 1,
    appliedCartMsgIds: new Set(),
    drillAnswers: {},
  };
}

function getContextualQuickChips(s, ui) {
  if (ui?.notebookOpen) {
    return [
      { label: 'Giải thích từ hay sai nhất', intent: 'explain_word_taiwan', icon: '🔍' },
      { label: 'Đố nhanh 3 từ hay nhầm', intent: 'generate_weak_word_drill', icon: '🎯' },
    ];
  }
  if (s.currentScreen === 'wholesale') {
    return [
      { label: 'Gợi ý giỏ hàng tối ưu lãi', intent: 'propose_restock_cart', icon: '🧺' },
      { label: 'Giải thích từ hay sai nhất', intent: 'explain_word_taiwan', icon: '🔍' },
    ];
  }
  if (s.currentScreen === 'ledger') {
    return [
      { label: 'Chấm điểm sổ hôm nay', intent: 'analyze_daily_ledger', icon: '📒' },
      { label: 'Đố nhanh 3 từ hay nhầm', intent: 'generate_weak_word_drill', icon: '🎯' },
    ];
  }
  return [
    { label: 'Gợi ý giỏ hàng tối ưu lãi', intent: 'propose_restock_cart', icon: '🧺' },
    { label: 'Giải thích từ hay sai nhất', intent: 'explain_word_taiwan', icon: '🔍' },
    { label: 'Đố nhanh 3 từ hay nhầm', intent: 'generate_weak_word_drill', icon: '🎯' },
    { label: 'Chấm điểm sổ hôm nay', intent: 'analyze_daily_ledger', icon: '📒' },
  ];
}

function renderPhoneticsLine(item, s) {
  const mode = s.phoneticMode || (s.showZhuyin ? 'both' : 'pinyin');
  const showPy = mode !== 'zhuyin' && Boolean(item.pinyin);
  const resolvedZhuyin = item.zhuyin || enrichZhuyin(item);
  const showZy = s.showZhuyin && mode !== 'pinyin' && Boolean(resolvedZhuyin);
  const parts = [];
  if (showPy) {
    parts.push(`<span class="futu-pinyin">${escapeHtml(item.pinyin)}</span>`);
  }
  if (showZy) {
    parts.push(`<span class="font-hanzi futu-zhuyin">${escapeHtml(resolvedZhuyin)}</span>`);
  }
  return parts.length > 0 ? `<div class="futu-phonetic-row">${parts.join(' · ')}</div>` : '';
}

function renderModeBadge(mode) {
  if (mode === 'gemini') {
    return `<span class="badge-pill futu-mode-badge futu-mode-cloud">✨ Gemini AI</span>`;
  }
  if (mode === 'workers_ai') {
    return `<span class="badge-pill futu-mode-badge futu-mode-cloud">☁️ Workers AI</span>`;
  }
  return `<span class="badge-pill futu-mode-badge futu-mode-offline">⚡ Chế độ Ngoại tuyến</span>`;
}

function renderStudyCardsHtml(cards, s) {
  if (!Array.isArray(cards) || cards.length === 0) return '';
  return `
    <div class="futu-cards-stack">
      ${cards
        .map((card) => {
          const rads = Array.isArray(card.radicals) ? card.radicals : [];
          return `
            <div class="retro-card-sm futu-study-card">
              <div class="futu-study-card-header">
                <div class="futu-study-card-title">
                  <div class="font-hanzi futu-card-hanzi">${escapeHtml(card.zh)}</div>
                  ${renderPhoneticsLine(card, s)}
                </div>
                <button type="button" data-futu-speak="${escapeHtml(card.zh)}" aria-label="Nghe phát âm ${escapeHtml(card.zh)}" class="btn-3d btn-gold futu-speak-btn">🔊</button>
              </div>
              ${card.meaning_vi ? `<div class="futu-card-meaning">🇻🇳 ${escapeHtml(card.meaning_vi)}</div>` : ''}
              ${
                rads.length > 0
                  ? `<div class="futu-radicals-wrap">
                      ${rads
                        .slice(0, 4)
                        .map(
                          (r) =>
                            `<span class="futu-radical-chip"><strong class="font-hanzi">${escapeHtml(r.char)}</strong> ${escapeHtml(r.name_vi)}</span>`
                        )
                        .join('')}
                    </div>`
                  : ''
              }
              ${card.taiwan_note ? `<div class="futu-taiwan-note">🇹🇼 ${escapeHtml(card.taiwan_note)}</div>` : ''}
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderToolProposalHtml(msg, s) {
  const prop = msg.proposal;
  if (!prop || typeof prop !== 'object') return '';

  if (prop.type === 'propose_restock_cart') {
    if (prop.blocked) {
      return `
        <div class="retro-card-sm futu-proposal-box" style="background:#FEF3C7;">
          <div style="font-size:13px;font-weight:800;color:#92400E;">🔒 ${escapeHtml(prop.reason_vi || 'Đã nhập hàng hôm nay.')}</div>
        </div>
      `;
    }
    const items = Array.isArray(prop.items) ? prop.items : [];
    if (items.length === 0) {
      return `
        <div class="retro-card-sm futu-proposal-box" style="background:#FFFDF7;">
          <div style="font-size:13px;font-weight:700;">Chưa có mặt hàng nào phù hợp ngân sách ${escapeHtml(formatNTD(s.money))}.</div>
        </div>
      `;
    }
    const applied = drawerState.appliedCartMsgIds.has(msg.id);
    return `
      <div class="retro-card-sm futu-proposal-box">
        <div class="flex-row-between" style="margin-bottom:6px;">
          <strong style="font-size:13px;color:var(--accent-jade);">🧺 Đề xuất giỏ 批發市場</strong>
          <strong style="font-size:13px;color:var(--accent-main);">Tổng: ${escapeHtml(formatNTD(prop.totalCost || 0))}</strong>
        </div>
        <div class="futu-restock-table-wrap">
          <table class="futu-restock-table">
            <thead>
              <tr>
                <th>Món</th>
                <th>SL</th>
                <th>Đơn giá</th>
                <th>Thành tiền</th>
              </tr>
            </thead>
            <tbody>
              ${items
                .map(
                  (it) => `
                  <tr>
                    <td>
                      <span class="font-hanzi" style="font-weight:900;">${escapeHtml(it.zh)}</span>
                      ${it.isClearance ? `<span class="futu-mini-tag clearance">-30% 清倉</span>` : ''}
                      ${it.isNew ? `<span class="futu-mini-tag new-item">Mới</span>` : ''}
                    </td>
                    <td>×${it.qty}</td>
                    <td>${escapeHtml(formatNTD(it.unitCost))}</td>
                    <td><strong>${escapeHtml(formatNTD(it.subtotal))}</strong></td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
        <button type="button" data-futu-apply-cart="${msg.id}" class="btn-3d ${applied ? 'btn-cream' : 'btn-jade'}" style="width:100%;margin-top:8px;padding:8px 12px;font-size:13.5px;">
          ${applied ? '✓ Đã điền sẵn vào giỏ 批發市場!' : '✅ Điền sẵn vào giỏ'}
        </button>
      </div>
    `;
  }

  if (prop.type === 'explain_word_taiwan') {
    const rads = Array.isArray(prop.radicals) ? prop.radicals : [];
    return `
      <div class="retro-card-sm futu-proposal-box" style="background:#FFFBF0;">
        <div class="futu-study-card-header">
          <div class="futu-study-card-title">
            <div class="font-hanzi" style="font-size:20px;font-weight:900;color:#1F1108;">${escapeHtml(prop.zh)}</div>
            ${renderPhoneticsLine(prop, s)}
          </div>
          <button type="button" data-futu-speak="${escapeHtml(prop.ttsText || prop.zh)}" aria-label="Nghe câu ví dụ zh-TW" class="btn-3d btn-gold futu-speak-btn">🔊 Nghe</button>
        </div>
        ${prop.meaning_vi ? `<div class="futu-card-meaning">🇻🇳 ${escapeHtml(prop.meaning_vi)}</div>` : ''}
        ${
          rads.length > 0
            ? `<div class="futu-radicals-wrap">${rads
                .slice(0, 4)
                .map((r) => `<span class="futu-radical-chip"><strong class="font-hanzi">${escapeHtml(r.char)}</strong> ${escapeHtml(r.name_vi)}</span>`)
                .join('')}</div>`
            : ''
        }
        ${prop.mnemonic_vi ? `<div style="font-size:12.5px;margin-top:4px;line-height:1.45;">💡 ${escapeHtml(prop.mnemonic_vi)}</div>` : ''}
        ${prop.taiwan_note_vi ? `<div class="futu-taiwan-note">🇹🇼 ${escapeHtml(prop.taiwan_note_vi)}</div>` : ''}
      </div>
    `;
  }

  if (prop.type === 'generate_weak_word_drill') {
    const questions = Array.isArray(prop.questions) ? prop.questions : [];
    if (questions.length === 0) return '';
    let answeredCount = 0;
    let correctCount = 0;
    questions.forEach((q, qIdx) => {
      const picked = drawerState.drillAnswers[`${msg.id}:${qIdx}`];
      if (picked !== undefined) {
        answeredCount += 1;
        if (picked === q.correctOptionId) correctCount += 1;
      }
    });

    return `
      <div class="retro-card-sm futu-proposal-box" style="background:#FFFDF7;">
        <div class="flex-row-between" style="margin-bottom:8px;">
          <strong style="font-size:13px;color:var(--accent-jade);">🎯 Đố nhanh SRS (${answeredCount}/${questions.length})</strong>
          ${answeredCount === questions.length ? `<span class="badge-pill" style="background:#E6F4EE;color:#145A3E;font-size:11.5px;padding:2px 8px;">Điểm: ${correctCount}/${questions.length}</span>` : ''}
        </div>
        <div class="stack-sm">
          ${questions
            .map((q, qIdx) => {
              const key = `${msg.id}:${qIdx}`;
              const picked = drawerState.drillAnswers[key];
              const isDone = picked !== undefined;
              const isRight = picked === q.correctOptionId;
              return `
                <div class="futu-drill-q">
                  <div class="futu-study-card-header" style="align-items:center;">
                    <div class="futu-study-card-title" style="font-size:12.5px;font-weight:800;">Câu ${qIdx + 1}/${questions.length}: <span class="font-hanzi" style="font-size:15px;">${escapeHtml(q.zh)}</span></div>
                    <button type="button" data-futu-speak="${escapeHtml(q.zh)}" aria-label="Nghe từ ${escapeHtml(q.zh)}" class="btn-3d btn-cream futu-speak-btn" style="padding:2px 7px;font-size:11px;min-height:26px;">🔊</button>
                  </div>
                  ${renderPhoneticsLine(q, s)}
                  <div class="futu-drill-opts">
                    ${q.options
                      .map((opt) => {
                        let bg = '#FFFDF7';
                        let border = '#4A3525';
                        if (isDone) {
                          if (opt.id === q.correctOptionId) {
                            bg = '#E6F4EE';
                            border = '#1B7A56';
                          } else if (opt.id === picked) {
                            bg = '#FCECEB';
                            border = '#C83E37';
                          }
                        }
                        return `<button type="button" data-futu-drill="${msg.id}:${qIdx}:${escapeHtml(opt.id)}" ${isDone ? 'disabled' : ''} class="btn-3d futu-drill-opt-btn" style="background:${bg};border-color:${border};color:#1F1108;">${escapeHtml(opt.label)}</button>`;
                      })
                      .join('')}
                  </div>
                  ${
                    isDone
                      ? `<div style="font-size:11.5px;font-weight:800;margin-top:4px;color:${isRight ? 'var(--accent-jade)' : 'var(--accent-main)'};">
                          ${isRight ? '✅ Chuẩn rồi!' : '💡 Chưa đúng:'} ${escapeHtml(q.explanation_vi || '')}
                        </div>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  if (prop.type === 'analyze_daily_ledger') {
    const points = Array.isArray(prop.points) ? prop.points : [];
    return `
      <div class="retro-card-sm futu-proposal-box" style="background:#FFFBF0;">
        <div style="font-size:13px;font-weight:900;color:var(--wood-dark);margin-bottom:6px;">📒 Phân tích 3 điểm từ 福兔</div>
        <div class="stack-sm">
          ${points
            .map(
              (pt) => `
              <div class="futu-ledger-point">
                <div class="flex-row-between" style="gap:6px;">
                  <strong style="font-size:12.5px;color:#2A180D;">${escapeHtml(pt.title)}</strong>
                  ${pt.badge ? `<span class="badge-pill" style="background:#FEF3C7;color:#92400E;font-size:11px;padding:1px 7px;">${escapeHtml(pt.badge)}</span>` : ''}
                </div>
                <div style="font-size:12.5px;line-height:1.45;margin-top:2px;color:#3B2313;">${escapeHtml(pt.detail_vi)}</div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  return '';
}

function renderMessageHtml(msg, s) {
  if (msg.role === 'user') {
    return `
      <div class="futu-msg futu-msg-user">
        <div class="futu-bubble futu-bubble-user">${escapeHtml(msg.text)}</div>
      </div>
    `;
  }

  // Avoid duplicate rendering when explain_word_taiwan already displays the single study card
  const cardsToRender =
    msg.proposal?.type === 'explain_word_taiwan' ? [] : msg.study_cards || [];

  return `
    <div class="futu-msg futu-msg-assistant" data-futu-msg-id="${msg.id}">
      <div class="futu-bubble futu-bubble-assistant">
        <div class="futu-msg-meta">
          <span class="font-hanzi" style="font-weight:900;font-size:12px;color:var(--accent-jade);">🐰 福兔</span>
          ${renderModeBadge(msg.mode)}
        </div>
        <div class="futu-reply-text">${escapeHtml(msg.text)}</div>
        ${renderStudyCardsHtml(cardsToRender, s)}
        ${renderToolProposalHtml(msg, s)}
        ${
          Array.isArray(msg.quick_replies) && msg.quick_replies.length > 0
            ? `<div class="futu-quick-replies">
                ${msg.quick_replies
                  .map(
                    (qr) =>
                      `<button type="button" data-futu-quick-text="${escapeHtml(qr)}" class="futu-chip-btn">${escapeHtml(qr)}</button>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>
    </div>
  `;
}

export function renderFutuDrawer(container, ui, actions = {}) {
  if (!container) return;
  if (!ui?.futuDrawerOpen) {
    container.classList.remove('is-open');
    container.setAttribute('aria-hidden', 'true');
    container.inert = true;
    if (container.innerHTML !== '') container.innerHTML = '';
    return;
  }

  container.classList.add('is-open');
  container.removeAttribute('aria-hidden');
  container.inert = false;

  const s = getState();
  const chips = getContextualQuickChips(s, ui);
  const existingScroll = container.querySelector('#futu-messages-scroll');
  const prevScrollTop = existingScroll ? existingScroll.scrollTop : null;
  const wasAtBottom = existingScroll
    ? existingScroll.scrollHeight - existingScroll.scrollTop - existingScroll.clientHeight < 48
    : true;

  const welcomeGreetingHtml =
    drawerState.messages.length === 0
      ? `
        <div class="retro-card-sm futu-welcome-card">
          <div style="display:flex;align-items:center;gap:10px;">
            <div style="flex-shrink:0;">
              ${renderLuckyRabbitSvg({ mood: 'happy', size: 'sm', showBubble: false })}
            </div>
            <div>
              <div class="font-signboard" style="font-size:15.5px;color:var(--accent-main);">你好！Mình là 福兔 (Phúc Thỏ)</div>
              <div style="font-size:12.5px;line-height:1.45;color:#3B2313;">
                Gia sư TOCFL <strong>繁體中文</strong> &amp; cố vấn tiệm tạp hoá của bạn. Chọn nhanh gợi ý ở trên hoặc gõ câu hỏi nhé!
              </div>
            </div>
          </div>
        </div>
      `
      : '';

  container.innerHTML = `
    <div id="futu-drawer-backdrop" class="futu-drawer-backdrop">
      <aside id="futu-drawer-panel" class="retro-card futu-drawer-panel" role="dialog" aria-modal="true" aria-label="Trợ lý AI Phúc Thỏ 問福兔">
        <div class="futu-drawer-header">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <span style="font-size:22px;line-height:1;">🐰</span>
            <div style="min-width:0;">
              <div class="font-signboard" style="font-size:17px;color:#FDE68A;line-height:1.15;">問福兔 · Trợ lý Phúc Thỏ</div>
              <div style="margin-top:2px;">${renderModeBadge(drawerState.lastMode)}</div>
            </div>
          </div>
          <div class="hud-group-nowrap" style="gap:6px;">
            ${
              drawerState.messages.length > 0
                ? `<button type="button" data-futu-action="clear-chat" aria-label="Xóa lịch sử hội thoại" class="btn-3d btn-cream" style="padding:4px 9px;font-size:12px;min-height:32px;" title="Cuộc trò chuyện mới">🧹</button>`
                : ''
            }
            <button type="button" data-futu-action="close-drawer" aria-label="Đóng trợ lý Phúc Thỏ" class="btn-3d btn-cream" style="padding:4px 10px;font-size:13px;min-height:32px;">✕</button>
          </div>
        </div>

        <div class="futu-chips-bar">
          ${chips
            .map(
              (c) =>
                `<button type="button" data-futu-chip="${c.intent}" data-futu-chip-label="${escapeHtml(c.label)}" ${drawerState.loading ? 'disabled' : ''} class="futu-chip-btn">${c.icon} ${escapeHtml(c.label)}</button>`
            )
            .join('')}
        </div>

        <div id="futu-messages-scroll" class="futu-messages-scroll">
          ${welcomeGreetingHtml}
          ${drawerState.messages.map((m) => renderMessageHtml(m, s)).join('')}
          ${
            drawerState.loading
              ? `<div class="futu-msg futu-msg-assistant"><div class="futu-bubble futu-bubble-assistant" style="font-size:13px;font-weight:800;color:var(--accent-jade);">🐰 福兔 đang suy nghĩ...</div></div>`
              : ''
          }
        </div>

        <form id="futu-chat-form" class="futu-input-bar">
          <input
            id="futu-chat-input"
            type="text"
            maxlength="300"
            autocomplete="off"
            placeholder="Hỏi từ Phồn thể, bộ thủ, nhập hàng NT$..."
            value="${escapeHtml(drawerState.draftInput)}"
            ${drawerState.loading ? 'disabled' : ''}
            class="futu-chat-input"
          />
          <button type="submit" ${drawerState.loading ? 'disabled' : ''} class="btn-3d btn-jade futu-send-btn">Gửi</button>
        </form>
      </aside>
    </div>
  `;

  const scrollEl = container.querySelector('#futu-messages-scroll');
  if (scrollEl) {
    if (wasAtBottom || prevScrollTop === null) {
      scrollEl.scrollTop = scrollEl.scrollHeight;
    } else {
      scrollEl.scrollTop = prevScrollTop;
    }
  }

  const inputEl = container.querySelector('#futu-chat-input');
  if (inputEl) {
    inputEl.oninput = (e) => {
      drawerState.draftInput = e.target.value;
    };
  }

  const sendPrompt = async (promptText, intent = '') => {
    const cleanPrompt = String(promptText || '').trim();
    if (!cleanPrompt || drawerState.loading) return;

    drawerState.draftInput = '';
    drawerState.messages.push({
      id: drawerState.nextMsgId++,
      role: 'user',
      text: cleanPrompt,
    });
    drawerState.loading = true;
    renderFutuDrawer(container, ui, actions);

    try {
      const response = await askFutuAgent({
        prompt: cleanPrompt,
        intent,
        state: getState(),
      });
      drawerState.lastMode = response.mode || 'offline_fallback';
      drawerState.lastMood = response.mood || 'happy';
      drawerState.messages.push({
        id: drawerState.nextMsgId++,
        role: 'assistant',
        text: response.reply_vi,
        mode: response.mode || 'offline_fallback',
        mood: response.mood || 'happy',
        study_cards: response.study_cards || [],
        proposal: response.tool_proposal || null,
        quick_replies: response.quick_replies || [],
      });
    } finally {
      drawerState.loading = false;
      if (ui.futuDrawerOpen) {
        renderFutuDrawer(container, ui, actions);
      }
    }
  };

  const formEl = container.querySelector('#futu-chat-form');
  if (formEl) {
    formEl.onsubmit = (e) => {
      e.preventDefault();
      const val = inputEl ? inputEl.value : drawerState.draftInput;
      void sendPrompt(val, '');
    };
  }

  container.onclick = (e) => {
    if (e.target && e.target.id === 'futu-drawer-backdrop') {
      soundEngine.playSfx('close');
      actions.onCloseFutu?.();
      return;
    }

    const actBtn = e.target.closest('[data-futu-action]');
    if (actBtn) {
      const act = actBtn.getAttribute('data-futu-action');
      if (act === 'close-drawer') {
        soundEngine.playSfx('close');
        actions.onCloseFutu?.();
      } else if (act === 'clear-chat') {
        drawerState.messages = [];
        drawerState.drillAnswers = {};
        drawerState.appliedCartMsgIds.clear();
        renderFutuDrawer(container, ui, actions);
      }
      return;
    }

    const speakBtn = e.target.closest('[data-futu-speak]');
    if (speakBtn) {
      soundEngine.speakChinese(speakBtn.getAttribute('data-futu-speak'));
      return;
    }

    const chipBtn = e.target.closest('[data-futu-chip]');
    if (chipBtn && !chipBtn.hasAttribute('disabled')) {
      const intent = chipBtn.getAttribute('data-futu-chip');
      const label = chipBtn.getAttribute('data-futu-chip-label') || intent;
      void sendPrompt(label, intent);
      return;
    }

    const quickTextBtn = e.target.closest('[data-futu-quick-text]');
    if (quickTextBtn) {
      const txt = quickTextBtn.getAttribute('data-futu-quick-text');
      void sendPrompt(txt, '');
      return;
    }

    const applyCartBtn = e.target.closest('[data-futu-apply-cart]');
    if (applyCartBtn) {
      const msgId = Number(applyCartBtn.getAttribute('data-futu-apply-cart'));
      const msg = drawerState.messages.find((m) => m.id === msgId);
      const latestState = getState();
      if (msg?.proposal?.type === 'propose_restock_cart') {
        const applied = applyFutuRestockProposalToMarket(msg.proposal, latestState);
        if (applied) {
          drawerState.appliedCartMsgIds.add(msgId);
          soundEngine.playSfx('coin');
          if (latestState.currentScreen !== 'wholesale' && latestState.currentScreen !== 'shop') {
            setScreen('wholesale');
          } else {
            actions.onRefreshScreen?.();
          }
          renderFutuDrawer(container, ui, actions);
        } else {
          soundEngine.playSfx('error');
        }
      }
      return;
    }

    const drillBtn = e.target.closest('[data-futu-drill]');
    if (drillBtn && !drillBtn.hasAttribute('disabled')) {
      const raw = drillBtn.getAttribute('data-futu-drill') || '';
      const firstSep = raw.indexOf(':');
      const secondSep = raw.indexOf(':', firstSep + 1);
      if (firstSep > 0 && secondSep > firstSep) {
        const msgId = Number(raw.slice(0, firstSep));
        const qIdx = Number(raw.slice(firstSep + 1, secondSep));
        const optId = raw.slice(secondSep + 1);
        const key = `${msgId}:${qIdx}`;
        if (drawerState.drillAnswers[key] !== undefined) return;

        const msg = drawerState.messages.find((m) => m.id === msgId);
        const q = msg?.proposal?.questions?.[qIdx];
        if (!q) return;

        drawerState.drillAnswers[key] = optId;
        const isCorrect = optId === q.correctOptionId;
        soundEngine.playSfx(isCorrect ? 'coin' : 'error');
        if (q.zh) soundEngine.speakChinese(q.zh);

        // Strictly update review accuracy ONLY for already-learned words (never inflate TOCFL count or money!)
        if (q.itemId && getState().learnedWords?.[q.itemId]) {
          recordWordPractice(q.itemId, isCorrect);
        } else {
          renderFutuDrawer(container, ui, actions);
        }
      }
    }
  };
}
