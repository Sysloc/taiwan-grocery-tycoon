import { CATEGORIES, CATEGORY_MAP } from '../data/categories.js';
import { CHAPTER_MAP } from '../data/narrative.js';
import { PET_VOCABULARY, VOCABULARY } from '../data/vocabulary.js';
import { escapeHtml, formatNTD } from '../core/format.js';
import { soundEngine } from '../core/audio.js';
import {
  getState,
  grantCategoryLicense,
  payExamFee,
  purchasePetItem,
  recordStreetGreeting,
  SECURITY_DAILY_WAGE,
  SECURITY_DISCOUNT_WAGE,
  setScreen,
  toggleSecurityGuard,
} from '../core/state.js';
import { renderItemIconSvg } from './itemIcons.js';
import {
  renderArchitecturalFacadeSvg,
  renderAtmosphereOverlayHtml,
  renderFullBodyPersonSvg,
  renderLuckyRabbitSvg,
  renderPlayerAvatarSvg,
} from './svgArt.js';

const WORLD_WIDTH = 2100;
const BUILDING_WORLD_X = {
  license: 150,
  teahouse: 450,
  shop: 750,
  wholesale: 1050,
  petshop: 1350,
  robotshop: 1650,
  restaurant: 1950,
};

export const STREET_CHAT_BEAT_MS = 250;
export const STREET_CHAT_TAP_EXTEND_MS = 3000;
export const STREET_BUBBLE_Z_INDEX = 35;

export function computeStreetDialogueDurationMs(zhText = '') {
  const cleanLen = String(zhText || '').trim().length;
  return Math.min(7000, Math.max(4800, 2800 + cleanLen * 240));
}

export function getMinStreetConversationSpacing(viewportWidth = 1280) {
  return Number(viewportWidth) < 768 ? 68 : 84;
}

export function clampStreetBubbleX({
  speakerScreenX,
  bubbleWidth = 260,
  viewportWidth = 1280,
  margin = 12,
}) {
  const safeVp = Math.max(bubbleWidth + margin * 2, Number(viewportWidth) || 1280);
  const idealLeft = (Number(speakerScreenX) || 0) - bubbleWidth / 2;
  const maxLeft = safeVp - bubbleWidth - margin;
  const leftPx = Math.max(margin, Math.min(maxLeft, idealLeft));
  const rawTail = (Number(speakerScreenX) || 0) - leftPx;
  const tailOffsetPx = Math.max(18, Math.min(bubbleWidth - 18, rawTail));
  return { leftPx, tailOffsetPx };
}

export const NEIGHBOR_GREETINGS = [
  {
    npcHanzi: '早安！今天生意好嗎？',
    npcPinyin: "Zǎo'ān! Jīntiān shēngyì hǎo ma?",
    npcZhuyin: 'ㄗㄠˇ ㄢ！ㄐㄧㄣ ㄊㄧㄢ ㄕㄥ ㄧˋ ㄏㄠˇ ㄇㄚ˙？',
    npcVi: 'Chào buổi sáng! Hôm nay buôn bán tốt không?',
    replyHanzi: '早安！托您的福，歡迎來逛逛！',
    replyPinyin: "Zǎo'ān! Tuō nín de fú, huānyíng lái guàngguàng!",
    replyZhuyin: 'ㄗㄠˇ ㄢ！ㄊㄨㄛ ㄋㄧㄣˊ ㄉㄜ˙ ㄈㄨˊ，ㄏㄨㄢ ㄧㄥˊ ㄌㄞˊ ㄍㄨㄤˋ ㄍㄨㄤˋ！',
    replyVi: 'Chào buổi sáng! Nhờ lộc bác, mời ghé tiệm chơi!',
  },
  {
    npcHanzi: '吃飽了嗎？',
    npcPinyin: 'Chī bǎo le ma?',
    npcZhuyin: 'ㄔ ㄅㄠˇ ㄌㄜ˙ ㄇㄚ˙？',
    npcVi: 'Ăn cơm no chưa?',
    replyHanzi: '吃飽了，謝謝！',
    replyPinyin: 'Chī bǎo le, xièxie!',
    replyZhuyin: 'ㄔ ㄅㄠˇ ㄌㄜ˙，ㄒㄧㄝˋ ㄒㄧㄝ˙！',
    replyVi: 'Ăn no rồi, cảm ơn nhé!',
  },
  {
    npcHanzi: '今天天氣真好！',
    npcPinyin: 'Jīntiān tiānqì zhēn hǎo!',
    npcZhuyin: 'ㄐㄧㄣ ㄊㄧㄢ ㄊㄧㄢ ㄑㄧˋ ㄓㄣ ㄏㄠˇ！',
    npcVi: 'Hôm nay thời tiết đẹp quá!',
    replyHanzi: '是啊，很適合出來散步！',
    replyPinyin: 'Shì a, hěn shìhé chūlái sànbù!',
    replyZhuyin: 'ㄕˋ ㄚ˙，ㄏㄣˇ ㄕˋ ㄏㄜˊ ㄔㄨ ㄌㄞˊ ㄙㄢˋ ㄅㄨˋ！',
    replyVi: 'Đúng vậy, rất hợp ra ngoài đi dạo!',
  },
  {
    npcHanzi: '蹦蹦！祝你發大財！',
    npcPinyin: 'Bèngbèng! Zhù nǐ fā dà cái!',
    npcZhuyin: 'ㄅㄥˋ ㄅㄥˋ！ㄓㄨˋ ㄋㄧˇ ㄈㄚ ㄉㄚˋ ㄘㄞˊ！',
    npcVi: 'Nhảy nhót vui tươi! Chúc bạn phát tài lớn!',
    replyHanzi: '謝謝！歡迎隨時光臨！',
    replyPinyin: 'Xièxie! Huānyíng suíshí guānglín!',
    replyZhuyin: 'ㄒㄧㄝˋ ㄒㄧㄝ˙！ㄏㄨㄢ ㄧㄥˊ ㄙㄨㄟˊ ㄕˊ ㄍㄨㄤ ㄌㄧㄣˊ！',
    replyVi: 'Cảm ơn! Mời ghé tiệm bất cứ lúc nào!',
  },
];

export const NEIGHBOR_CHATS = [
  {
    aHanzi: '吃飽了嗎？',
    aPinyin: 'Chī bǎo le ma?',
    aZhuyin: 'ㄔ ㄅㄠˇ ㄌㄜ˙ ㄇㄚ˙？',
    aVi: 'Ăn cơm chưa?',
    bHanzi: '吃飽了，謝謝！正要去雜貨店買飲料！',
    bPinyin: 'Chī bǎo le, xièxie! Zhèng yào qù záhuòdiàn mǎi yǐnliào!',
    bZhuyin: 'ㄔ ㄅㄠˇ ㄌㄜ˙，ㄒㄧㄝˋ ㄒㄧㄝ˙！ㄓㄥˋ ㄧㄠˋ ㄑㄩˋ ㄗㄚˊ ㄏㄨㄛˋ ㄉㄧㄢˋ ㄇㄞˇ ㄧㄣˇ ㄌㄧㄠˋ！',
    bVi: 'Ăn rồi, cảm ơn! Đang qua tiệm tạp hoá mua đồ uống!',
  },
  {
    aHanzi: '今天天氣真好！',
    aPinyin: 'Jīntiān tiānqì zhēn hǎo!',
    aZhuyin: 'ㄐㄧㄣ ㄊㄧㄢ ㄊㄧㄢ ㄑㄧˋ ㄓㄣ ㄏㄠˇ！',
    aVi: 'Hôm nay trời đẹp quá!',
    bHanzi: '是啊，很適合出來散步！',
    bPinyin: 'Shì a, hěn shìhé chūlái sànbù!',
    bZhuyin: 'ㄕˋ ㄚ˙，ㄏㄣˇ ㄕˋ ㄏㄜˊ ㄔㄨ ㄌㄞˊ ㄙㄢˋ ㄅㄨˋ！',
    bVi: 'Đúng vậy, rất thích hợp đi dạo phố cổ!',
  },
  {
    aHanzi: '聽說新開的雜貨店茶葉蛋超香！',
    aPinyin: 'Tīngshuō xīnkāi de záhuòdiàn cháyèdàn chāo xiāng!',
    aZhuyin: 'ㄊㄧㄥ ㄕㄨㄛ ㄒㄧㄣ ㄎㄞ ㄉㄜ˙ ㄗㄚˊ ㄏㄨㄛˋ ㄉㄧㄢˋ ㄔㄚˊ ㄧㄝˋ ㄉㄢˋ ㄔㄠ ㄒㄧㄤ！',
    aVi: 'Nghe nói trứng trà ở tiệm tạp hoá mới thơm lắm!',
    bHanzi: '對呀，老闆又親切，價格也公道！',
    bPinyin: 'Duì ya, lǎobǎn yòu qīnqiè, jiàgé yě gōngdào!',
    bZhuyin: 'ㄉㄨㄟˋ ㄧㄚ˙，ㄌㄠˇ ㄅㄢˇ ㄧㄡˋ ㄑㄧㄣ ㄑㄧㄝˋ，ㄐㄧㄚˋ ㄍㄜˊ ㄧㄝˇ ㄍㄨㄥ ㄉㄠˋ！',
    bVi: 'Đúng rồi, chủ tiệm thân thiện mà giá lại hợp lý!',
  },
];

const LUCKY_PROVERBS = [
  { hanzi: '蹦蹦！祝你發大財！', pinyin: 'Bèngbèng! Zhù nǐ fā dà cái!', zhuyin: 'ㄅㄥˋ ㄅㄥˋ！ㄓㄨˋ ㄋㄧˇ ㄈㄚ ㄉㄚˋ ㄘㄞˊ！', vi: 'Bật nhảy vui tươi! Chúc bạn phát tài!' },
  { hanzi: '福兔迎春，生意興隆！', pinyin: 'Fútù yíngchūn, shēngyì xīnglóng!', zhuyin: 'ㄈㄨˊ ㄊㄨˋ ㄧㄥˊ ㄔㄨㄣ，ㄕㄥ ㄧˋ ㄒㄧㄥ ㄌㄨㄥˊ！', vi: 'Phúc Thỏ đón phúc, buôn may bán đắt!' },
  { hanzi: '好運到！客似雲來！', pinyin: 'Hǎoyùn dào! Kè sì yún lái!', zhuyin: 'ㄏㄠˇ ㄩㄣˋ ㄉㄠˋ！ㄎㄜˋ ㄙˋ ㄩㄣˊ ㄌㄞˊ！', vi: 'May mắn tới rồi! Khách đông như mây!' },
  { hanzi: '天天學繁體字，早日開大店！', pinyin: 'Tiāntiān xué fántǐzì, zǎorì kāi dàdiàn!', zhuyin: 'ㄊㄧㄢ ㄊㄧㄢ ㄒㄩㄝˊ ㄈㄢˊ ㄊㄧˇ ㄗˋ，ㄗㄠˇ ㄖˋ ㄎㄞ ㄉㄚˋ ㄉㄧㄢˋ！', vi: 'Mỗi ngày học chữ Phồn thể, sớm mở tiệm lớn!' },
];

// Persistent street physics & living NPC state across re-renders
let playerX = BUILDING_WORLD_X.shop;
let targetPlayerX = BUILDING_WORLD_X.shop;
let playerVelX = 0;
let cameraX = Math.max(0, BUILDING_WORLD_X.shop - 500);
let facing = 'right';
let walkCyclePhase = 0;
let lastDustPhase = 0;

// Autonomous hopping Phúc Thỏ state
let rabbitX = BUILDING_WORLD_X.shop - 82;
let rabbitFacing = 'right';
let rabbitPlayOffset = -85;
let rabbitNextPlayTs = 0;
let rabbitHopPhase = 0;
let rabbitLastDust = 0;
let activeProverbIdx = null;
let rabbitTimer = null;

// Single active sequential street conversation (strictly max 1 visible bubble at a time)
let activeStreetChat = null;
let pendingEnterBuilding = null;
let lockToastText = '';
let lockToastTimer = null;

// 5 Living Town NPCs strolling along the sidewalk
const townNpcs = [
  {
    id: 'zhang_shu',
    nameHanzi: '張叔',
    skinColor: '#F6D5B8',
    hairColor: '#64748B',
    shirtColor: '#1B7A56',
    pantsColor: '#334155',
    hairStyle: 'short',
    accessory: 'hat',
    x: 340,
    minX: 120,
    maxX: 900,
    speed: 58,
    dir: 1,
    pauseTimer: 0,
    greetCooldown: 0,
    chatCooldown: 0,
    bubbleTimer: 0,
  },
  {
    id: 'wang_nainai',
    nameHanzi: '王奶奶',
    skinColor: '#FDE2C8',
    hairColor: '#CBD5E1',
    shirtColor: '#D93829',
    pantsColor: '#475569',
    hairStyle: 'bun',
    accessory: 'glasses',
    x: 860,
    minX: 520,
    maxX: 1300,
    speed: 48,
    dir: -1,
    pauseTimer: 0,
    greetCooldown: 0,
    chatCooldown: 0,
    bubbleTimer: 0,
  },
  {
    id: 'hu_ge',
    nameHanzi: '虎哥',
    skinColor: '#ECC19C',
    hairColor: '#1E293B',
    shirtColor: '#334155',
    pantsColor: '#1E293B',
    hairStyle: 'short',
    accessory: 'scarf',
    x: 560,
    minX: 280,
    maxX: 1080,
    speed: 66,
    dir: 1,
    pauseTimer: 0,
    greetCooldown: 0,
    chatCooldown: 0,
    bubbleTimer: 0,
  },
  {
    id: 'xiao_mei',
    nameHanzi: '小美',
    skinColor: '#FDE2C8',
    hairColor: '#5C3A21',
    shirtColor: '#DB2777',
    pantsColor: '#3E2A1C',
    hairStyle: 'bob',
    accessory: 'ribbon',
    x: 1260,
    minX: 880,
    maxX: 1720,
    speed: 62,
    dir: -1,
    pauseTimer: 0,
    greetCooldown: 0,
    chatCooldown: 0,
    bubbleTimer: 0,
  },
  {
    id: 'student',
    nameHanzi: '學生',
    skinColor: '#F6D5B8',
    hairColor: '#2C221E',
    shirtColor: '#0284C7',
    pantsColor: '#334155',
    hairStyle: 'parted',
    accessory: 'glasses',
    x: 1620,
    minX: 1180,
    maxX: 1980,
    speed: 70,
    dir: -1,
    pauseTimer: 0,
    greetCooldown: 0,
    chatCooldown: 0,
    bubbleTimer: 0,
  },
];

// Single active loop & listener refs
let rafId = null;
let keydownHandler = null;
let keyupHandler = null;
let bannerResizeObserver = null;
let bannerResizeWinHandler = null;
const keysPressed = { left: false, right: false };

// License Exam state
let examState = {
  targetCategoryId: null,
  questions: [],
  idx: 0,
  score: 0,
  pickedId: null,
  done: false,
  passed: false,
};

function shuffle(arr) {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function getBannerText(s, nearestStop, totalStock, displayShopName, activeWage) {
  if (!s.hasRestockedToday && totalStock === 0) {
    return s.day === 1
      ? 'Ngày 1: Bấm vào 批發市場 (Chợ đầu mối) bên phải để học 8 món mở hàng nha~'
      : 'Sáng nay chưa nhập hàng mới · ra sạp 批發市場 bên phải trước nha~';
  }
  if (nearestStop === 'license') {
    return s.day < 2
      ? '營業執照：Mở từ Ngày 2 · Hôm nay ghé thẳng 批發市場 nhập hàng nhé!'
      : s.examTakenToday
        ? '營業執照：Hôm nay đã thi cấp phép rồi · quay lại vào ngày mai nha~'
        : '營業執照：Trả NT$100 thi 10 câu để mở khoá thêm trong 12 nhóm hàng!';
  }
  if (nearestStop === 'teahouse') {
    return s.storeTier === 1
      ? '茶館：Ghé gặp 虎哥 tập hô 「站住！」 phòng trộm cho tiệm nhỏ!'
      : `茶館：Có thể thuê 虎哥 (${formatNTD(activeWage)}/ngày) tự động bảo vệ tiệm.`;
  }
  if (nearestStop === 'wholesale') {
    return '批發市場：Học từ mới qua Flashcard, Quiz 4 dạng & chọn số lượng nhập!';
  }
  if (nearestStop === 'petshop') {
    return s.storeTier < 2
      ? '寵物店 sẽ mở khi tiệm lên 便利商店 (GĐ2) — cần 700 Uy tín & NT$2,000!'
      : '寵物店 đã mở! Vào nhập đồ thú cưng nha~';
  }
  if (nearestStop === 'robotshop') {
    if (s.storeTier >= 7) {
      return '📺 智慧電商中心 (GĐ7) đã sẵn sàng! Bấm vào để mở Livestream (直播帶貨) kiếm NT$15,000–45,000!';
    }
    return s.storeTier < 3
      ? '機器人店 mở ở 超市 (GĐ3) · mở phụ kiện 3C & cộng +3s 收銀台!'
      : '機器人店 đã kích hoạt +3s tại 收銀台 ✓ (Lên GĐ7 mở thêm Livestream 直播間!)';
  }
  if (nearestStop === 'restaurant') {
    if (s.storeTier >= 8) {
      return '🌐 跨國貿易總部 (GĐ8) đã khai mở! Bấm vào để Đàm phán Xuất khẩu B2B (+NT$25,000/ngày thụ động)!';
    }
    return '飯店 (Quán ăn Đài Loan) khai trương ở Giai đoạn 4 — 台灣經典美食!';
  }
  return s.shopOpenCompletedToday
    ? `${displayShopName}：Đã chốt sổ hôm nay · bấm để xem 今日帳本!`
    : `${displayShopName}：Kho có ${totalStock} món · bấm 開店營業 để đón khách!`;
}

function syncStreetBannerMarquee(container) {
  if (!container) return;
  const pillBtn = container.querySelector('#street-context-ticker-btn');
  const viewportEl = container.querySelector('#street-ticker-viewport');
  const textEl = container.querySelector('#street-context-banner-text');
  const trackEl = container.querySelector('#street-ticker-track');
  if (!pillBtn || !viewportEl || !textEl || !trackEl) return;

  const textWidth = Math.ceil(textEl.scrollWidth || textEl.getBoundingClientRect().width);
  const viewWidth = Math.floor(viewportEl.clientWidth);
  const isOverflowing = viewWidth > 0 && textWidth > viewWidth + 2;

  pillBtn.classList.toggle('is-overflowing', isOverflowing);
  if (isOverflowing) {
    const gapPx = 48;
    const shiftPx = textWidth + gapPx;
    const durationSec = Math.max(8, Math.min(26, shiftPx / 36));
    trackEl.style.setProperty('--marquee-shift', `-${shiftPx}px`);
    trackEl.style.setProperty('--marquee-duration', `${durationSec.toFixed(2)}s`);
  } else {
    trackEl.style.removeProperty('--marquee-shift');
    trackEl.style.removeProperty('--marquee-duration');
  }
}

function setStreetBannerText(container, fullText) {
  const bEl = container.querySelector('#street-context-banner-text');
  const cloneEl = container.querySelector('#street-context-banner-clone');
  const popEl = container.querySelector('#street-context-popover-text');
  if (bEl) bEl.textContent = fullText;
  if (cloneEl) cloneEl.textContent = fullText;
  if (popEl) popEl.textContent = fullText;
  syncStreetBannerMarquee(container);
}

function showTemporaryBanner(container, msg) {
  lockToastText = msg;
  setStreetBannerText(container, msg);
  if (lockToastTimer) window.clearTimeout(lockToastTimer);
  lockToastTimer = window.setTimeout(() => {
    lockToastText = '';
  }, 2800);
}

function enterBuildingNow(id, s, totalStock, container) {
  pendingEnterBuilding = null;
  soundEngine.playSfx('open');
  if (id === 'license') {
    setScreen('license');
  } else if (id === 'teahouse') {
    setScreen('teahouse');
  } else if (id === 'shop' || id === 'open-shop') {
    if (s.shopOpenCompletedToday) setScreen('ledger');
    else if (!s.hasRestockedToday && totalStock === 0) setScreen('wholesale');
    else setScreen('shop');
  } else if (id === 'wholesale') {
    if (s.shopOpenCompletedToday) {
      showTemporaryBanner(container, '✓ Hôm nay đã hoàn thành ca bán hàng, hãy xem 今日帳本 hoặc sang ngày mới!');
    } else if (s.hasRestockedToday) {
      showTemporaryBanner(container, '✓ 已進貨 · Đã nhập hàng hôm nay! Sang 開店營業 mở tiệm hoặc chờ ngày mai nhé!');
    } else {
      setScreen('wholesale');
    }
  } else if (id === 'petshop') {
    setScreen('petshop');
  } else if (id === 'robotshop') {
    if (s.storeTier >= 7) setScreen('livestream');
    else showTemporaryBanner(container, '🤖 機器人店 đã kích hoạt +3 giây tính tiền tại 收銀台 ✓ (Lên GĐ7 mở Livestream!)');
  } else if (id === 'restaurant') {
    if (s.storeTier >= 8) setScreen('b2b');
    else showTemporaryBanner(container, '🏮 老街大飯店 đang mở tiệc 台灣經典美食 đón khách! (Lên GĐ8 mở 貿易總部 B2B!)');
  } else if (id === 'livestream') {
    setScreen('livestream');
  } else if (id === 'b2b') {
    setScreen('b2b');
  }
}

export function stopStreetPhysicsLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (keydownHandler) {
    window.removeEventListener('keydown', keydownHandler);
    keydownHandler = null;
  }
  if (keyupHandler) {
    window.removeEventListener('keyup', keyupHandler);
    keyupHandler = null;
  }
  if (bannerResizeObserver) {
    try {
      bannerResizeObserver.disconnect();
    } catch {
      // ignore observer disconnect error
    }
    bannerResizeObserver = null;
  }
  if (bannerResizeWinHandler) {
    window.removeEventListener('resize', bannerResizeWinHandler);
    bannerResizeWinHandler = null;
  }
  keysPressed.left = false;
  keysPressed.right = false;
  activeStreetChat = null;
}

function getStreetSpeakerWorldX(speaker) {
  if (!speaker) return playerX;
  if (speaker.type === 'player') return playerX;
  const npc = townNpcs[speaker.idx];
  return npc ? npc.x : playerX;
}

function renderActiveStreetBubble(container, chat, showZhuyin) {
  const bubbleEl = container.querySelector('#active-street-speech-bubble');
  if (!bubbleEl) return;
  if (!chat || chat.phase === 'beat') {
    bubbleEl.classList.add('hidden');
    bubbleEl.dataset.chatKey = '';
    return;
  }
  const turn = chat.phase === 'turn1' ? chat.turns[0] : chat.turns[1];
  if (!turn) {
    bubbleEl.classList.add('hidden');
    return;
  }
  const nextKey = `${chat.id}:${chat.phase}`;
  if (bubbleEl.dataset.chatKey !== nextKey) {
    bubbleEl.dataset.chatKey = nextKey;
    bubbleEl.dataset.speakHanzi = turn.hanzi;
    bubbleEl.classList.toggle('is-player-turn', turn.speaker.type === 'player');
    bubbleEl.innerHTML = `
      <div class="street-chat-meta">
        <span class="street-chat-speaker font-hanzi">${escapeHtml(turn.speaker.name)}</span>
        <span class="street-chat-turn-badge">${turn.turnNum}/${turn.total} · 🔊</span>
      </div>
      <div class="font-hanzi street-chat-hanzi">「${escapeHtml(turn.hanzi)}」</div>
      <div class="street-chat-pinyin">${escapeHtml(turn.pinyin)}</div>
      ${showZhuyin && turn.zhuyin ? `<div class="font-hanzi street-chat-zhuyin">${escapeHtml(turn.zhuyin)}</div>` : ''}
      <div class="street-chat-vi">${escapeHtml(turn.vi)}</div>
      <div class="street-chat-progress-track">
        <div id="street-chat-progress-fill" class="street-chat-progress-fill" style="transform:scaleX(1);"></div>
      </div>
    `;
  }
  bubbleEl.classList.remove('hidden');

  const fillEl = bubbleEl.querySelector('#street-chat-progress-fill');
  if (fillEl) {
    const ratio = chat.totalMs > 0 ? Math.max(0, Math.min(1, chat.remainingMs / chat.totalMs)) : 0;
    fillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }

  // Clamp horizontal position within viewport (12px margin) and align pointer tail to active speaker
  const stageEl = container.querySelector('.fullscreen-street-stage');
  const vpWidth = stageEl ? stageEl.clientWidth : window.innerWidth;
  const bubbleWidth = bubbleEl.offsetWidth || Math.min(280, vpWidth - 24);
  const speakerScreenX = getStreetSpeakerWorldX(turn.speaker) - cameraX;
  const { leftPx, tailOffsetPx } = clampStreetBubbleX({
    speakerScreenX,
    bubbleWidth,
    viewportWidth: vpWidth,
    margin: 12,
  });
  bubbleEl.style.left = `${leftPx.toFixed(1)}px`;
  bubbleEl.style.setProperty('--tail-left', `${tailOffsetPx.toFixed(1)}px`);
}

function startSequentialStreetChat(chatSpec) {
  const t1Dur = computeStreetDialogueDurationMs(chatSpec.turn1.hanzi);
  const t2Dur = computeStreetDialogueDurationMs(chatSpec.turn2.hanzi);
  activeStreetChat = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: chatSpec.kind,
    npcIndices: chatSpec.npcIndices || [],
    turns: [
      { ...chatSpec.turn1, turnNum: 1, total: 2, durationMs: t1Dur },
      { ...chatSpec.turn2, turnNum: 2, total: 2, durationMs: t2Dur },
    ],
    phase: 'turn1',
    remainingMs: t1Dur,
    totalMs: t1Dur,
    hovered: false,
  };
}

function spawnDustAt(container, worldX) {
  const dustLayer = container.querySelector('#dust-puff-layer');
  if (!dustLayer || dustLayer.childElementCount >= 14) return;
  const puff = document.createElement('span');
  puff.className = 'dust-puff';
  puff.style.left = `${Math.round(worldX)}px`;
  puff.style.bottom = '12px';
  dustLayer.appendChild(puff);
  window.setTimeout(() => puff.remove(), 540);
}

function startStreetPhysicsLoop(container, stateSnapshot) {
  stopStreetPhysicsLoop();

  const chapter = CHAPTER_MAP[stateSnapshot.storeTier] || CHAPTER_MAP[1];
  const displayShopName = (stateSnapshot.customShopName || '').trim() || chapter.storeNameHanzi;
  const totalStock = Object.values(stateSnapshot.inventory || {}).reduce((acc, n) => acc + n, 0);
  const activeWage =
    (stateSnapshot.npcAffinities?.hu_ge ?? 0) >= 60 ? SECURITY_DISCOUNT_WAGE : SECURITY_DAILY_WAGE;

  keydownHandler = (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      keysPressed.left = true;
      targetPlayerX = null;
      pendingEnterBuilding = null;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      keysPressed.right = true;
      targetPlayerX = null;
      pendingEnterBuilding = null;
    }
  };
  keyupHandler = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysPressed.left = false;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysPressed.right = false;
  };
  window.addEventListener('keydown', keydownHandler);
  window.addEventListener('keyup', keyupHandler);

  let lastTs = performance.now();
  let lastBannerStop = '';

  const tick = (now) => {
    const s = getState();
    if (!s.dbHydrated || s.currentScreen !== 'street') {
      stopStreetPhysicsLoop();
      return;
    }

    const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
    lastTs = now;

    // 1. Player walking physics with lerp inertia
    const maxSpeed = 400;
    let desiredVel = 0;
    if (keysPressed.left && !keysPressed.right) desiredVel = -maxSpeed;
    else if (keysPressed.right && !keysPressed.left) desiredVel = maxSpeed;
    else if (targetPlayerX !== null) {
      const dx = targetPlayerX - playerX;
      if (Math.abs(dx) < 6) {
        targetPlayerX = null;
        desiredVel = 0;
      } else {
        desiredVel = Math.max(-maxSpeed, Math.min(maxSpeed, dx * 6.5));
      }
    }

    const lerpRate = 1 - Math.exp(-12 * dt);
    playerVelX += (desiredVel - playerVelX) * lerpRate;
    if (Math.abs(playerVelX) < 4 && desiredVel === 0) playerVelX = 0;

    playerX = Math.max(70, Math.min(WORLD_WIDTH - 70, playerX + playerVelX * dt));
    if (playerVelX < -12) facing = 'left';
    else if (playerVelX > 12) facing = 'right';

    if (pendingEnterBuilding && BUILDING_WORLD_X[pendingEnterBuilding] !== undefined) {
      if (Math.abs(playerX - BUILDING_WORLD_X[pendingEnterBuilding]) < 42) {
        enterBuildingNow(pendingEnterBuilding, s, totalStock, container);
        return;
      }
    }

    const speedRatio = Math.min(1, Math.abs(playerVelX) / maxSpeed);
    const isMoving = speedRatio > 0.06;

    // 2. Smooth camera pan
    const vpWidth = window.innerWidth || 1280;
    const maxCam = Math.max(0, WORLD_WIDTH - vpWidth);
    const desiredCam = Math.max(0, Math.min(maxCam, playerX - vpWidth * 0.5));
    cameraX += (desiredCam - cameraX) * (1 - Math.exp(-8 * dt));

    const worldEl = container.querySelector('#street-world-layer');
    if (worldEl) {
      worldEl.style.transform = `translate3d(${-cameraX.toFixed(1)}px, 0, 0)`;
    }

    // 3. Player articulated SVG walk cycle + reply bubble timer
    const playerWrap = container.querySelector('#player-actor');
    if (playerWrap) {
      playerWrap.style.transform = `translate3d(${(playerX - 56).toFixed(1)}px, 0, 0)`;
      const svg = playerWrap.querySelector('svg[data-avatar-svg="true"]');
      if (svg) {
        svg.style.transform = facing === 'left' ? 'scaleX(-1)' : 'scaleX(1)';
        const bodyG = svg.querySelector('[data-limb="body"]');
        const legL = svg.querySelector('[data-limb="leg-l"]');
        const legR = svg.querySelector('[data-limb="leg-r"]');
        const armL = svg.querySelector('[data-limb="arm-l"]');
        const armR = svg.querySelector('[data-limb="arm-r"]');

        if (isMoving) {
          walkCyclePhase += dt * (9.5 + speedRatio * 5);
          const swing = Math.sin(walkCyclePhase);
          const bobY = -Math.abs(swing) * 5.2;
          const leanDeg = 3.2 * speedRatio;
          if (bodyG) {
            bodyG.classList.remove('animate-idle-breath');
            bodyG.setAttribute('transform', `translate(0 ${bobY.toFixed(2)}) rotate(${leanDeg.toFixed(2)} 48 75)`);
          }
          if (legL) legL.setAttribute('transform', `rotate(${(swing * 24).toFixed(1)} 39 90)`);
          if (legR) legR.setAttribute('transform', `rotate(${(-swing * 24).toFixed(1)} 57 90)`);
          if (armL) armL.setAttribute('transform', `rotate(${(-swing * 18).toFixed(1)} 28 65)`);
          if (armR) armR.setAttribute('transform', `rotate(${(swing * 18).toFixed(1)} 68 65)`);
          if (walkCyclePhase - lastDustPhase > 3.14) {
            lastDustPhase = walkCyclePhase;
            spawnDustAt(container, playerX - (facing === 'right' ? 18 : -10));
          }
        } else {
          if (bodyG) {
            bodyG.classList.add('animate-idle-breath');
            bodyG.removeAttribute('transform');
          }
          if (legL) legL.removeAttribute('transform');
          if (legR) legR.removeAttribute('transform');
          if (armL) armL.removeAttribute('transform');
          if (armR) armR.removeAttribute('transform');
        }
      }
    }

    // 4. Autonomous Parabolic Hopping Phúc Thỏ (nhảy tới nhảy lui + squash & stretch!)
    if (now >= rabbitNextPlayTs) {
      rabbitNextPlayTs = now + 2200 + Math.random() * 1600;
      const sign = rabbitPlayOffset >= 0 ? -1 : 1;
      rabbitPlayOffset = sign * (75 + Math.random() * 65);
    }
    const desiredRabbitX = isMoving
      ? playerX - (facing === 'right' ? 1 : -1) * 78
      : playerX + rabbitPlayOffset;
    const clampedRabbitTarget = Math.max(55, Math.min(WORLD_WIDTH - 55, desiredRabbitX));
    const rDiff = clampedRabbitTarget - rabbitX;
    const rAbs = Math.abs(rDiff);
    if (rAbs > 3) {
      const rStep = Math.sign(rDiff) * Math.min(rAbs, (isMoving ? 320 : 155) * dt);
      rabbitX += rStep;
      rabbitFacing = rDiff >= 0 ? 'right' : 'left';
      rabbitHopPhase += dt * (isMoving ? 11.5 : 8.5);
    } else {
      rabbitHopPhase += dt * 4.2;
    }

    const hopArc = Math.abs(Math.sin(rabbitHopPhase));
    const isHopping = rAbs > 4;
    const hopY = isHopping ? -hopArc * 19 : -hopArc * 4;
    const squashX = isHopping ? (hopArc < 0.16 ? 1.09 : hopArc > 0.72 ? 0.94 : 1) : 1;
    const squashY = isHopping ? (hopArc < 0.16 ? 0.91 : hopArc > 0.72 ? 1.07 : 1) : 1;

    if (isHopping && rabbitHopPhase - rabbitLastDust > Math.PI) {
      rabbitLastDust = rabbitHopPhase;
      spawnDustAt(container, rabbitX);
    }

    const rabbitWrap = container.querySelector('#rabbit-actor');
    if (rabbitWrap) {
      rabbitWrap.style.transform = `translate3d(${(rabbitX - 46).toFixed(1)}px, ${hopY.toFixed(1)}px, 0)`;
      const rSvg = rabbitWrap.querySelector('svg[data-rabbit-svg="true"]');
      if (rSvg) {
        const flipSign = rabbitFacing === 'left' ? -1 : 1;
        rSvg.style.transform = `scaleX(${(flipSign * squashX).toFixed(3)}) scaleY(${squashY.toFixed(3)})`;
        const footL = rSvg.querySelector('[data-limb="rabbit-foot-l"]');
        const footR = rSvg.querySelector('[data-limb="rabbit-foot-r"]');
        const footAngle = isHopping ? hopArc * 22 : 0;
        if (footL) footL.setAttribute('transform', `rotate(${footAngle.toFixed(1)} 42 119)`);
        if (footR) footR.setAttribute('transform', `rotate(${(-footAngle).toFixed(1)} 68 119)`);
      }
    }

    // 5. Living Town NPCs: Strolling & Single Active Sequential Conversation
    const isModalOpen = Boolean(document.querySelector('#modal-root .modal-backdrop'));
    const activeNpcSet = new Set(activeStreetChat?.npcIndices || []);

    // Advance active sequential street conversation (Turn 1 -> 250ms beat -> Turn 2 -> end)
    if (activeStreetChat) {
      if (isModalOpen) {
        // Hide overlay cleanly while any blocking modal is open
        container.querySelector('#active-street-speech-bubble')?.classList.add('hidden');
      } else {
        if (!activeStreetChat.hovered) {
          activeStreetChat.remainingMs -= dt * 1000;
        }
        if (activeStreetChat.remainingMs <= 0) {
          if (activeStreetChat.phase === 'turn1') {
            activeStreetChat.phase = 'beat';
            activeStreetChat.remainingMs = STREET_CHAT_BEAT_MS;
            activeStreetChat.totalMs = STREET_CHAT_BEAT_MS;
          } else if (activeStreetChat.phase === 'beat') {
            activeStreetChat.phase = 'turn2';
            activeStreetChat.remainingMs = activeStreetChat.turns[1].durationMs;
            activeStreetChat.totalMs = activeStreetChat.turns[1].durationMs;
          } else {
            // Conversation complete -> assign cooldowns and release NPCs to resume walking
            for (const idx of activeStreetChat.npcIndices) {
              const npcRef = townNpcs[idx];
              if (npcRef) {
                npcRef.pauseTimer = 0;
                if (activeStreetChat.kind === 'player-npc') npcRef.greetCooldown = 14;
                else npcRef.chatCooldown = 16;
              }
            }
            activeStreetChat = null;
          }
        }
        renderActiveStreetBubble(container, activeStreetChat, s.showZhuyin);
      }
    } else {
      container.querySelector('#active-street-speech-bubble')?.classList.add('hidden');
    }

    for (let i = 0; i < townNpcs.length; i++) {
      const npc = townNpcs[i];
      if (npc.greetCooldown > 0) npc.greetCooldown -= dt;
      if (npc.chatCooldown > 0) npc.chatCooldown -= dt;

      if (activeNpcSet.has(i)) {
        // Hold NPC stationary while participating in active sequential conversation
      } else if (npc.pauseTimer > 0) {
        npc.pauseTimer -= dt;
      } else {
        npc.x += npc.dir * npc.speed * dt;
        if (npc.x <= npc.minX) {
          npc.x = npc.minX;
          npc.dir = 1;
        } else if (npc.x >= npc.maxX) {
          npc.x = npc.maxX;
          npc.dir = -1;
        }
      }

      // Player <-> Neighbor greeting within 65px (only if NO other street chat is active and no modal is open)
      if (
        !activeStreetChat &&
        !isModalOpen &&
        s.hasReceivedStartupGrant &&
        Math.abs(playerX - npc.x) < 65 &&
        npc.greetCooldown <= 0
      ) {
        const minSpacing = getMinStreetConversationSpacing(vpWidth);
        const sideSign = npc.x >= playerX ? 1 : -1;
        if (Math.abs(npc.x - playerX) < minSpacing) {
          npc.x = Math.max(npc.minX, Math.min(npc.maxX, playerX + sideSign * minSpacing));
        }
        const g = NEIGHBOR_GREETINGS[Math.floor(Math.random() * NEIGHBOR_GREETINGS.length)];
        npc.dir = playerX >= npc.x ? 1 : -1;
        facing = npc.x >= playerX ? 'right' : 'left';
        npc.greetCooldown = 14;
        startSequentialStreetChat({
          kind: 'player-npc',
          npcIndices: [i],
          turn1: {
            speaker: { type: 'npc', idx: i, name: npc.nameHanzi },
            hanzi: g.npcHanzi,
            pinyin: g.npcPinyin,
            zhuyin: g.npcZhuyin,
            vi: g.npcVi,
          },
          turn2: {
            speaker: { type: 'player', idx: -1, name: '錦祿' },
            hanzi: g.replyHanzi,
            pinyin: g.replyPinyin,
            zhuyin: g.replyZhuyin,
            vi: g.replyVi,
          },
        });
        recordStreetGreeting(g.npcHanzi);
        renderActiveStreetBubble(container, activeStreetChat, s.showZhuyin);
      }

      // Update NPC DOM position, direction & anti-overlap name pill vertical stagger
      const el = container.querySelector(`#neighbor-actor-${i}`);
      if (el) {
        el.style.transform = `translate3d(${(npc.x - 52).toFixed(1)}px, 0, 0)`;
        const svg = el.querySelector('svg');
        if (svg) svg.style.transform = npc.dir < 0 ? 'scaleX(-1)' : 'scaleX(1)';
        let overlapTier = 0;
        for (let k = 0; k < i; k++) {
          if (Math.abs(npc.x - townNpcs[k].x) < 96) {
            overlapTier += 1;
          }
        }
        const pillWrap = container.querySelector(`#neighbor-pill-${i}`);
        if (pillWrap) {
          pillWrap.style.transform = overlapTier > 0 ? `translateY(${-22 * overlapTier}px)` : 'translateY(0)';
        }
      }
    }

    // Neighbor <-> Neighbor proximity conversation (strictly max 1 active street conversation at a time)
    if (!activeStreetChat && !isModalOpen) {
      const minSpacing = getMinStreetConversationSpacing(vpWidth);
      outerChatLoop: for (let i = 0; i < townNpcs.length; i++) {
        for (let j = i + 1; j < townNpcs.length; j++) {
          const a = townNpcs[i];
          const b = townNpcs[j];
          if (
            Math.abs(a.x - b.x) < 76 &&
            a.chatCooldown <= 0 &&
            b.chatCooldown <= 0 &&
            a.pauseTimer <= 0 &&
            b.pauseTimer <= 0
          ) {
            // Ensure clean horizontal spacing >= 84px (Desktop) / >= 68px (Mobile), facing each other
            const midX = (a.x + b.x) / 2;
            const leftIsA = a.x <= b.x;
            const halfGap = minSpacing / 2;
            if (leftIsA) {
              a.x = Math.max(a.minX, midX - halfGap);
              b.x = Math.min(b.maxX, a.x + minSpacing);
              a.dir = 1;
              b.dir = -1;
            } else {
              b.x = Math.max(b.minX, midX - halfGap);
              a.x = Math.min(a.maxX, b.x + minSpacing);
              b.dir = 1;
              a.dir = -1;
            }
            const ch = NEIGHBOR_CHATS[Math.floor(Math.random() * NEIGHBOR_CHATS.length)];
            a.chatCooldown = 16;
            b.chatCooldown = 16;
            startSequentialStreetChat({
              kind: 'npc-npc',
              npcIndices: [i, j],
              turn1: {
                speaker: { type: 'npc', idx: i, name: a.nameHanzi },
                hanzi: ch.aHanzi,
                pinyin: ch.aPinyin,
                zhuyin: ch.aZhuyin,
                vi: ch.aVi,
              },
              turn2: {
                speaker: { type: 'npc', idx: j, name: b.nameHanzi },
                hanzi: ch.bHanzi,
                pinyin: ch.bPinyin,
                zhuyin: ch.bZhuyin,
                vi: ch.bVi,
              },
            });
            renderActiveStreetBubble(container, activeStreetChat, s.showZhuyin);
            break outerChatLoop;
          }
        }
      }
    }

    // 6. Contextual top banner + off-screen wayfinder pills
    let nearestStop = 'shop';
    let bestDist = Infinity;
    for (const [k, wx] of Object.entries(BUILDING_WORLD_X)) {
      const d = Math.abs(wx - playerX);
      if (d < bestDist) {
        bestDist = d;
        nearestStop = k;
      }
    }
    if (nearestStop !== lastBannerStop && !lockToastText) {
      lastBannerStop = nearestStop;
      setStreetBannerText(container, `✨ ${getBannerText(s, nearestStop, totalStock, displayShopName, activeWage)}`);
    }

    const wfLeft = container.querySelector('#wayfinder-left-btn');
    if (wfLeft) wfLeft.classList.toggle('hidden', BUILDING_WORLD_X.license >= cameraX + 40);

    const targetRightId = !s.hasRestockedToday && totalStock === 0 ? 'wholesale' : s.storeTier < 2 ? 'petshop' : 'wholesale';
    const wfRight = container.querySelector('#wayfinder-right-btn');
    if (wfRight) {
      wfRight.setAttribute('data-walk', targetRightId);
      const txEl = wfRight.querySelector('[data-wf-label]');
      if (txEl) txEl.textContent = targetRightId === 'wholesale' ? '批發市場 · nhập hàng' : '寵物店 · GĐ2';
      wfRight.classList.toggle('hidden', BUILDING_WORLD_X[targetRightId] <= cameraX + vpWidth - 40);
    }

    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
}

export function renderStreetScreen(container, callbacks) {
  const s = getState();
  const totalStock = Object.values(s.inventory || {}).reduce((acc, n) => acc + n, 0);
  const chapter = CHAPTER_MAP[s.storeTier] || CHAPTER_MAP[1];
  const displayShopName = (s.customShopName || '').trim() || chapter.storeNameHanzi;
  const activeWage = (s.npcAffinities?.hu_ge ?? 0) >= 60 ? SECURITY_DISCOUNT_WAGE : SECURITY_DAILY_WAGE;

  let nearestStop = 'shop';
  let bestDist = Infinity;
  for (const [k, wx] of Object.entries(BUILDING_WORLD_X)) {
    const d = Math.abs(wx - playerX);
    if (d < bestDist) {
      bestDist = d;
      nearestStop = k;
    }
  }
  const bannerText = getBannerText(s, nearestStop, totalStock, displayShopName, activeWage);
  const proverb = activeProverbIdx !== null ? LUCKY_PROVERBS[activeProverbIdx] : null;

  const buildings = [
    {
      id: 'license',
      locked: s.day < 2,
      lockText: '開啟於第2天 · Ngày 2',
      cta: s.day < 2 ? 'Mở từ 第2天' : '📋 Thi cấp phép →',
      btnCls: 'btn-cream',
      enter: 'license',
    },
    {
      id: 'teahouse',
      locked: false,
      lockText: '',
      cta: s.storeTier === 1 ? '🍵 Hỏi 虎哥' : s.securityHired ? '✓ Đang thuê 虎哥' : '🍵 Thuê 虎哥',
      btnCls: 'btn-cream',
      enter: 'teahouse',
    },
    {
      id: 'shop',
      locked: false,
      lockText: '',
      cta: s.shopOpenCompletedToday
        ? '📒 Xem 今日帳本 →'
        : s.hasRestockedToday || totalStock > 0
          ? '🏮 開店營業 · Mở tiệm →'
          : '🧺 Nhập hàng trước →',
      btnCls: s.shopOpenCompletedToday ? 'btn-gold' : s.hasRestockedToday || totalStock > 0 ? 'btn-red' : 'btn-cream',
      enter: 'open-shop',
    },
    {
      id: 'wholesale',
      locked: false,
      lockText: '',
      cta: s.shopOpenCompletedToday
        ? '✓ Đã xong hôm nay'
        : s.hasRestockedToday
          ? '✓ 已進貨 · Đã nhập hàng hôm nay'
          : '🧺 進貨 · Chợ sỉ →',
      btnCls: s.hasRestockedToday || s.shopOpenCompletedToday ? 'btn-cream' : 'btn-jade',
      enter: 'wholesale',
      disabled: s.hasRestockedToday || s.shopOpenCompletedToday,
    },
    {
      id: 'petshop',
      locked: s.storeTier < 2,
      lockText: '鎖定 · 開啟於 GĐ2',
      cta: '🐾 Vào 寵物店 →',
      btnCls: 'btn-red',
      enter: 'petshop',
    },
    {
      id: 'robotshop',
      locked: s.storeTier < 3,
      lockText: '鎖定 · 開啟於 GĐ3',
      cta: s.storeTier >= 7 ? '📺 直播間 · Mở Livestream →' : '🤖 3C & +3s 收銀 ✓',
      btnCls: s.storeTier >= 7 ? 'btn-jade' : 'btn-cream',
      enter: s.storeTier >= 7 ? 'livestream' : null,
    },
    {
      id: 'restaurant',
      locked: s.storeTier < 4,
      lockText: '鎖定 · 開啟於 GĐ4',
      cta: s.storeTier >= 8 ? '🌐 貿易總部 · Đàm phán B2B →' : '🏮 美食盛典 ✓',
      btnCls: s.storeTier >= 8 ? 'btn-gold' : 'btn-cream',
      enter: s.storeTier >= 8 ? 'b2b' : null,
    },
  ];

  container.innerHTML = `
    <div class="fullscreen-street-stage" data-day-phase="${s.dayPhase || 'morning'}">
      ${renderAtmosphereOverlayHtml(s.dayPhase || 'morning')}

      <!-- Contextual Top Notification Pill (Auto-Marquee on Overflow + Tap-to-Expand) -->
      <div id="street-context-pill" class="street-context-pill">
        <button
          type="button"
          id="street-context-ticker-btn"
          class="hud-soft-pill street-ticker-pill"
          aria-expanded="false"
          title="Chạm để xem toàn bộ thông báo"
        >
          <span id="street-ticker-viewport" class="street-ticker-viewport">
            <span id="street-ticker-track" class="street-ticker-track">
              <span id="street-context-banner-text" class="street-ticker-text">✨ ${escapeHtml(bannerText)}</span>
              <span id="street-context-banner-clone" class="street-ticker-text street-ticker-clone" aria-hidden="true">✨ ${escapeHtml(bannerText)}</span>
            </span>
          </span>
        </button>
        <div id="street-context-popover" class="street-ticker-popover hidden" role="status">
          <div id="street-context-popover-text" class="street-ticker-popover-text">✨ ${escapeHtml(bannerText)}</div>
        </div>
      </div>

      <!-- Mid-screen Floating Directional Wayfinder Pills -->
      <button type="button" id="wayfinder-left-btn" data-walk="license" class="hud-soft-pill wayfinder-pill-left hidden" style="padding:8px 16px 8px 10px;font-size:13px;">
        <span style="width:28px;height:28px;border-radius:50%;background:#F59E0B;border:2px solid #4A3525;display:inline-flex;align-items:center;justify-content:center;color:#FFFDF7;font-weight:900;">←</span>
        <span class="font-hanzi">營業執照 · thi giấy phép</span>
      </button>

      <button type="button" id="wayfinder-right-btn" data-walk="wholesale" class="hud-soft-pill wayfinder-pill-right hidden" style="padding:8px 10px 8px 16px;font-size:13px;">
        <span data-wf-label class="font-hanzi">批發市場 · nhập hàng</span>
        <span style="width:28px;height:28px;border-radius:50%;background:#F59E0B;border:2px solid #4A3525;display:inline-flex;align-items:center;justify-content:center;color:#FFFDF7;font-weight:900;">→</span>
      </button>

      <!-- Horizontally Panned World Layer (2100px wide — shows 3–4 buildings per screen!) -->
      <div id="street-world-layer" class="street-world-layer" style="transform:translate3d(${-cameraX.toFixed(1)}px, 0, 0);">
        <div class="street-facades-strip">
          ${buildings
            .map(
              (b) => `
            <div data-building-id="${b.id}" class="street-building-slot" style="position:relative;flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding:0 6px;cursor:pointer;" title="Nhấp vào nhà để đi tới và vào cửa!">
              <div style="width:100%;height:100%;max-width:288px;">
                ${renderArchitecturalFacadeSvg(b.id, {
                  shopName: displayShopName,
                  tier: s.storeTier,
                  unlockedLuckyCharms: s.unlockedLuckyCharms || [],
                  locked: b.locked,
                  lockText: b.lockText,
                  dayPhase: s.dayPhase || 'morning',
                })}
              </div>
            </div>
          `
            )
            .join('')}
        </div>

        <!-- Dedicated High Z-Index Building CTA Layer (Always above sidewalk & walking NPCs!) -->
        <div class="street-cta-overlay-strip">
          ${buildings
            .map(
              (b) => `
            <div class="street-cta-slot">
              ${
                b.enter
                  ? `<button type="button" data-enter="${b.enter}" data-building-id="${b.id}" ${b.locked || b.disabled ? 'disabled' : ''} class="btn-3d ${b.btnCls}" style="padding:6px 14px;font-size:14px;white-space:nowrap;">${b.cta}</button>`
                  : `<span class="hud-soft-pill" style="font-size:13px;opacity:${b.locked ? 0.78 : 1};">${b.cta}</span>`
              }
            </div>
          `
            )
            .join('')}
        </div>

        <!-- Clean Unobstructed Cobblestone Sidewalk (Zero bottom clutter!) -->
        <div id="street-road-track" class="street-road" title="Nhấp lên vỉa hè để đi bộ hoặc dùng phím ← / → / A / D">
          <div class="street-curb-strip"></div>
          <div style="position:absolute;inset-inline:0;top:52%;border-top:2px dashed rgba(74,53,37,0.2);"></div>
          ${
            (s.dayPhase === 'night' || s.dayPhase === 'sunset')
              ? buildings
                  .filter((b) => !b.locked)
                  .map(
                    (b) =>
                      `<div style="position:absolute;top:-10px;left:${BUILDING_WORLD_X[b.id] - 140}px;width:280px;height:78%;background:radial-gradient(ellipse at 50% 10%, rgba(255,228,125,${s.dayPhase === 'night' ? 0.56 : 0.32}) 0%, rgba(255,176,72,${s.dayPhase === 'night' ? 0.24 : 0.12}) 52%, transparent 78%);pointer-events:none;z-index:2;"></div>`
                  )
                  .join('')
              : ''
          }
          <div id="dust-puff-layer" style="position:absolute;inset:0;pointer-events:none;"></div>

          <!-- 5 Living Full-Body Town NPCs (pointer-events:none so walking NPCs never block building buttons) -->
          ${townNpcs
            .map(
              (n, i) => `
            <div id="neighbor-actor-${i}" data-npc-greet="${i}" style="position:absolute;bottom:10px;left:0;transform:translate3d(${(n.x - 43).toFixed(1)}px, 0, 0);z-index:${20 + (i % 2)};pointer-events:none;">
              ${renderFullBodyPersonSvg(n, { size: 98, walking: true })}
              <div id="neighbor-pill-${i}" style="text-align:center;margin-top:-6px;transition:transform 0.16s ease;">
                <span class="badge-pill font-hanzi" style="background:rgba(255,253,247,0.96);font-size:13.5px;padding:2px 8px;white-space:nowrap;">${n.nameHanzi}</span>
              </div>
            </div>
          `
            )
            .join('')}

          <!-- Real Full-Body Hopping Phúc Thỏ Companion (pointer-events:none so patrol SVG never blocks building CTAs) -->
          <div id="rabbit-actor" style="position:absolute;bottom:12px;left:0;transform:translate3d(${(rabbitX - 38).toFixed(1)}px, 0, 0);z-index:22;pointer-events:none;">
            ${
              proverb
                ? `<div class="speech-bubble-puffy animate-pop-in" style="position:absolute;bottom:106%;left:50%;transform:translateX(-50%);width:280px;text-align:center;">
                    <div class="font-hanzi" style="font-size:18px;font-weight:900;color:var(--accent-main);">${escapeHtml(proverb.hanzi)}</div>
                    <div style="font-size:14px;font-weight:800;color:var(--accent-jade);">${escapeHtml(proverb.pinyin)}</div>
                    ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:13px;opacity:0.9;">${escapeHtml(proverb.zhuyin)}</div>` : ''}
                    <div style="font-size:14px;font-weight:800;">${escapeHtml(proverb.vi)}</div>
                  </div>`
                : ''
            }
            ${renderLuckyRabbitSvg({
              mood: proverb ? 'happy' : 'idle',
              size: 'md',
              showBubble: !proverb,
              hasCrown: s.storeTier >= 9,
            })}
          </div>

          <!-- Proportional Full-Body Player Avatar -->
          <div id="player-actor" style="position:absolute;bottom:8px;left:0;transform:translate3d(${(playerX - 46).toFixed(1)}px, 0, 0);z-index:24;pointer-events:none;">
            ${renderPlayerAvatarSvg(s.playerAvatar, { size: 108, facing })}
          </div>
        </div>
      </div>

      <!-- Dedicated Street Speech Bubble Overlay (z-index: 35 — strictly ABOVE shop CTA buttons & BELOW Top HUD/Modals) -->
      <div id="street-dialogue-overlay" class="street-dialogue-overlay">
        <div
          id="active-street-speech-bubble"
          class="speech-bubble-puffy street-dialogue-bubble hidden"
          role="button"
          tabindex="0"
          title="Chạm để nghe zh-TW &amp; gia hạn +3s · Di chuột để tạm dừng"
        ></div>
      </div>
    </div>
  `;

  // Bind auto-marquee overflow detection, touch/hover pause & tap-to-expand popover on the Day notification ticker
  const tickerBtn = container.querySelector('#street-context-ticker-btn');
  const tickerPopover = container.querySelector('#street-context-popover');
  const stageEl = container.querySelector('.fullscreen-street-stage');
  if (tickerBtn) {
    tickerBtn.addEventListener('pointerdown', () => {
      tickerBtn.classList.add('is-paused');
    });
    const clearTouchPause = () => {
      if (tickerPopover?.classList.contains('hidden')) {
        tickerBtn.classList.remove('is-paused');
      }
    };
    tickerBtn.addEventListener('pointerup', clearTouchPause);
    tickerBtn.addEventListener('pointercancel', clearTouchPause);
    tickerBtn.addEventListener('pointerleave', clearTouchPause);
    tickerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!tickerPopover) return;
      const willOpen = tickerPopover.classList.contains('hidden');
      tickerPopover.classList.toggle('hidden', !willOpen);
      tickerBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      tickerBtn.classList.toggle('is-paused', willOpen);
    });
  }
  if (tickerPopover) {
    tickerPopover.addEventListener('click', (e) => {
      e.stopPropagation();
      tickerPopover.classList.add('hidden');
      if (tickerBtn) {
        tickerBtn.setAttribute('aria-expanded', 'false');
        tickerBtn.classList.remove('is-paused');
      }
    });
  }

  // Bind hover pause/resume & tap-to-speak +3s study extension on the active street speech bubble
  const streetBubbleEl = container.querySelector('#active-street-speech-bubble');
  if (streetBubbleEl) {
    streetBubbleEl.addEventListener('pointerenter', () => {
      if (activeStreetChat) activeStreetChat.hovered = true;
    });
    streetBubbleEl.addEventListener('pointerleave', () => {
      if (activeStreetChat) activeStreetChat.hovered = false;
    });
    streetBubbleEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!activeStreetChat || activeStreetChat.phase === 'beat') return;
      const hanzi = streetBubbleEl.dataset.speakHanzi || '';
      if (hanzi) soundEngine.speakChinese(hanzi);
      activeStreetChat.remainingMs += STREET_CHAT_TAP_EXTEND_MS;
      activeStreetChat.totalMs = Math.max(activeStreetChat.totalMs, activeStreetChat.remainingMs);
      renderActiveStreetBubble(container, activeStreetChat, getState().showZhuyin);
    });
  }

  // Mouse-wheel / trackpad pan support
  if (stageEl) {
    stageEl.addEventListener(
      'wheel',
      (e) => {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(delta) > 0) {
          targetPlayerX = Math.max(70, Math.min(WORLD_WIDTH - 70, (targetPlayerX ?? playerX) + delta * 1.1));
        }
      },
      { passive: true }
    );
  }

  container.onclick = (e) => {
    const targetEl = e.target instanceof Element ? e.target : e.target?.parentElement;
    if (!targetEl) return;
    if (!targetEl.closest('#street-context-pill') && tickerPopover && !tickerPopover.classList.contains('hidden')) {
      tickerPopover.classList.add('hidden');
      if (tickerBtn) {
        tickerBtn.setAttribute('aria-expanded', 'false');
        tickerBtn.classList.remove('is-paused');
      }
    }

    const npcEl = targetEl.closest('[data-npc-greet]');
    if (npcEl) {
      e.stopPropagation();
      const idx = Number(npcEl.getAttribute('data-npc-greet'));
      const npc = townNpcs[idx];
      if (npc) {
        const g = NEIGHBOR_GREETINGS[Math.floor(Math.random() * NEIGHBOR_GREETINGS.length)];
        npc.pauseTimer = 3.0;
        npc.bubbleTimer = 3.4;
        setSpeechBubbleHtml(container.querySelector(`#neighbor-bubble-${idx}`), g.npcHanzi, g.npcPinyin, g.npcVi);
        soundEngine.playSfx('click');
        soundEngine.speakChinese(g.npcHanzi);
      }
      return;
    }

    const rabbitBtn = e.target.closest('#rabbit-actor');
    if (rabbitBtn) {
      e.stopPropagation();
      const idx = Math.floor(Math.random() * LUCKY_PROVERBS.length);
      activeProverbIdx = idx;
      soundEngine.playSfx('coin');
      soundEngine.speakChinese(LUCKY_PROVERBS[idx].hanzi);
      if (rabbitTimer) window.clearTimeout(rabbitTimer);
      rabbitTimer = window.setTimeout(() => {
        activeProverbIdx = null;
        if (getState().currentScreen === 'street') {
          renderStreetScreen(container, callbacks);
        }
      }, 4200);
      renderStreetScreen(container, callbacks);
      return;
    }

    const enterBtn = e.target.closest('[data-enter]');
    if (enterBtn) {
      e.stopPropagation();
      if (enterBtn.hasAttribute('disabled')) return;
      const dest = enterBtn.getAttribute('data-enter');
      enterBuildingNow(dest, s, totalStock, container);
      return;
    }

    const buildingEl = e.target.closest('[data-building-id]');
    if (buildingEl) {
      e.stopPropagation();
      const bid = buildingEl.getAttribute('data-building-id');
      const bObj = buildings.find((x) => x.id === bid);
      if (!bObj) return;

      if (bObj.locked) {
        soundEngine.playSfx('alert');
        const msg =
          bid === 'license'
            ? '🔒 營業執照 mở từ Ngày 2! Hôm nay hãy bấm vào 批發市場 bên phải nha~'
            : `🔒 ${bObj.lockText} — Cần 700 Uy tín & NT$2,000 để nâng cấp tiệm!`;
        showTemporaryBanner(container, msg);
        return;
      }

      if (Math.abs(playerX - BUILDING_WORLD_X[bid]) <= 170 || pendingEnterBuilding === bid) {
        enterBuildingNow(bid, s, totalStock, container);
      } else {
        targetPlayerX = BUILDING_WORLD_X[bid];
        pendingEnterBuilding = bid;
        showTemporaryBanner(container, `🏃 Đang đi tới ${bid === 'wholesale' ? '批發市場' : bid === 'shop' ? displayShopName : bid === 'teahouse' ? '茶館' : bid}...`);
      }
      return;
    }

    const walkEl = e.target.closest('[data-walk]');
    if (walkEl) {
      const stopId = walkEl.getAttribute('data-walk');
      if (BUILDING_WORLD_X[stopId] !== undefined) {
        targetPlayerX = BUILDING_WORLD_X[stopId];
        pendingEnterBuilding = null;
      }
      return;
    }

    const road = e.target.closest('#street-road-track');
    if (road) {
      const rect = road.getBoundingClientRect();
      targetPlayerX = Math.max(70, Math.min(WORLD_WIDTH - 70, e.clientX - rect.left));
      pendingEnterBuilding = null;
    }
  };

  startStreetPhysicsLoop(container, s);

  // Measure marquee overflow after initial layout & on ResizeObserver / font load
  requestAnimationFrame(() => syncStreetBannerMarquee(container));
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (getState().currentScreen === 'street') syncStreetBannerMarquee(container);
    });
  }
  if (typeof ResizeObserver === 'function' && stageEl) {
    bannerResizeObserver = new ResizeObserver(() => syncStreetBannerMarquee(container));
    bannerResizeObserver.observe(stageEl);
  }
  bannerResizeWinHandler = () => syncStreetBannerMarquee(container);
  window.addEventListener('resize', bannerResizeWinHandler, { passive: true });
}

// ==================== ZERO-SCROLL INTERIOR SCREENS ====================

export function renderLicenseScreen(container) {
  const s = getState();
  const lockedCats = CATEGORIES.filter((c) => !s.unlockedCategories.includes(c.id));

  if (examState.questions.length > 0 && !examState.done) {
    const q = examState.questions[examState.idx];
    const answered = examState.pickedId !== null;
    container.innerHTML = `
      <div class="interior-scroll-page">
        <div class="interior-room-frame interior-room-narrow" style="justify-content:center;">
          <div class="retro-card" style="padding:20px;flex:1;min-height:0;overflow-y:auto;">
            <div class="flex-row-between" style="margin-bottom:12px;">
              <span class="badge-pill" style="background:var(--accent-main);color:#FFFDF7;">Câu ${examState.idx + 1}/10 · Đúng ${examState.score}</span>
              <span style="font-size:13px;font-weight:800;">Cần ≥ 7/10 câu để cấp phép</span>
            </div>
            <div class="retro-card-sm" style="padding:18px;text-align:center;margin-bottom:14px;">
              <div class="font-hanzi" style="font-size:38px;font-weight:900;">${escapeHtml(q.target.hanzi)}</div>
              <div style="font-size:16px;font-weight:800;color:var(--accent-jade);margin-top:4px;">${escapeHtml(q.target.pinyin)}</div>
              ${s.showZhuyin ? `<div class="font-hanzi" style="font-size:14px;opacity:0.85;">${escapeHtml(q.target.zhuyin)}</div>` : ''}
              <button type="button" data-action="speak-q" class="btn-3d btn-cream" style="margin-top:8px;">🔊 Nghe zh-TW</button>
            </div>
            <div class="grid-2">
              ${q.choices
                .map((ch) => {
                  const isT = ch.id === q.target.id;
                  const isP = ch.id === examState.pickedId;
                  let style = 'background:#FFFDF7;';
                  if (answered) {
                    if (isT) style = 'background:#E6F4EE;border-color:var(--accent-jade);color:var(--accent-jade);';
                    else if (isP) style = 'background:#FCECEB;border-color:var(--accent-main);color:var(--accent-main);';
                  }
                  return `<button type="button" data-choice="${ch.id}" ${answered ? 'disabled' : ''} class="btn-3d" style="${style}padding:13px;">${escapeHtml(ch.meaning_vi)}</button>`;
                })
                .join('')}
            </div>
            ${
              answered
                ? `<div style="margin-top:14px;text-align:right;"><button type="button" data-action="next-q" class="btn-3d btn-jade">${examState.idx + 1 < 10 ? 'Câu tiếp →' : 'Xem kết quả →'}</button></div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    container.onclick = (e) => {
      if (e.target.closest('[data-action="speak-q"]')) {
        soundEngine.speakChinese(q.target.hanzi);
        return;
      }
      const chBtn = e.target.closest('[data-choice]');
      if (chBtn && examState.pickedId === null) {
        const picked = chBtn.getAttribute('data-choice');
        examState.pickedId = picked;
        if (picked === q.target.id) {
          examState.score += 1;
          soundEngine.playSfx('coin');
        } else {
          soundEngine.playSfx('error');
        }
        renderLicenseScreen(container);
        return;
      }
      if (e.target.closest('[data-action="next-q"]')) {
        if (examState.idx + 1 < 10) {
          examState.idx += 1;
          examState.pickedId = null;
        } else {
          examState.done = true;
          examState.passed = examState.score >= 7;
          if (examState.passed && examState.targetCategoryId) {
            grantCategoryLicense(examState.targetCategoryId);
            soundEngine.playSfx('coin');
          }
        }
        renderLicenseScreen(container);
      }
    };
    return;
  }

  container.innerHTML = `
    <div class="interior-scroll-page">
      <div class="interior-room-frame">
        <div class="retro-card" style="padding:10px 14px;flex-shrink:0;">
          <div class="subscreen-header-row">
            <div style="min-width:0;flex:1;">
              <h1 class="font-signboard subscreen-header-title" style="font-size:19px;margin:0;">📋 營業執照 · Cấp Phép 12 Nhóm Hàng</h1>
              <div class="subscreen-header-sub" style="font-size:12.5px;">Lệ phí: <strong>NT$100</strong> · Thi 10 câu (≥ 7 đạt) để mở thêm nhóm hàng.</div>
            </div>
            <button type="button" data-action="back-street" class="btn-3d btn-cream subscreen-back-btn">← Về 老街</button>
          </div>
        </div>

        ${
          examState.done
            ? `<div class="retro-card animate-pop-in flex-row-between" style="padding:12px 18px;flex-shrink:0;">
                <div class="font-signboard" style="font-size:18px;font-weight:900;color:${examState.passed ? 'var(--accent-jade)' : 'var(--accent-main)'};">
                  ${examState.passed ? '已核發 ✓ Cấp phép thành công!' : `Chưa đạt (${examState.score}/10)`} — Kết quả: ${examState.score}/10
                </div>
                <button type="button" data-action="reset-exam" class="btn-3d btn-gold">Xong</button>
              </div>`
            : ''
        }

        <div class="grid-4 market-list-scroll" style="flex:1;min-height:0;align-content:start;">
          ${CATEGORIES.map((cat) => {
            const unlocked = s.unlockedCategories.includes(cat.id);
            const stageLocked = (cat.stage ?? 1) > s.storeTier;
            return `
              <div class="retro-card-sm" style="padding:11px 12px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;background:${stageLocked ? '#F1F5F9' : '#FFFDF7'};">
                <div>
                  <div class="flex-row-between" style="gap:4px;">
                    <span class="font-hanzi" style="font-size:16px;font-weight:900;color:${cat.accentColor};">${cat.hanzi}</span>
                    <span class="badge-pill" style="font-size:11px;padding:1px 7px;background:${cat.bgTint};">GĐ${cat.stage ?? 1}</span>
                  </div>
                  <div style="font-size:12px;font-weight:800;">${cat.meaning_vi}</div>
                  <div style="font-size:11px;opacity:0.85;">${cat.pinyin} ${s.showZhuyin ? `· ${cat.zhuyin}` : ''}</div>
                </div>
                ${
                  unlocked
                    ? `<span class="badge-pill" style="justify-content:center;background:#E6F4EE;color:var(--accent-jade);">已核發 ✓</span>`
                    : stageLocked
                      ? `<span class="badge-pill" style="justify-content:center;background:#E2E8F0;color:#475569;">🔒 Mở ở GĐ${cat.stage}</span>`
                      : `<button type="button" data-start-exam="${cat.id}" ${s.examTakenToday || s.money < 100 || lockedCats.length === 0 ? 'disabled' : ''} class="btn-3d btn-gold" style="padding:6px 10px;font-size:12px;">Thi mở (NT$100)</button>`
                }
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  container.onclick = (e) => {
    if (e.target.closest('[data-action="back-street"]')) {
      setScreen('street');
      return;
    }
    if (e.target.closest('[data-action="reset-exam"]')) {
      examState.done = false;
      renderLicenseScreen(container);
      return;
    }
    const startBtn = e.target.closest('[data-start-exam]');
    if (startBtn && !startBtn.hasAttribute('disabled')) {
      const catId = startBtn.getAttribute('data-start-exam');
      if (!payExamFee(100)) return;
      const pool = VOCABULARY.filter((v) => s.unlockedCategories.includes(v.category) || v.category === catId);
      const targets = shuffle(pool).slice(0, 10);
      const qs = targets.map((target) => {
        const distractors = shuffle(VOCABULARY.filter((v) => v.id !== target.id)).slice(0, 3);
        return { target, choices: shuffle([target, ...distractors]) };
      });
      examState = { targetCategoryId: catId, questions: qs, idx: 0, score: 0, pickedId: null, done: false, passed: false };
      soundEngine.speakChinese(qs[0].target.hanzi);
      renderLicenseScreen(container);
    }
  };
}

export function renderTeaHouseScreen(container) {
  const s = getState();
  const activeWage = (s.npcAffinities?.hu_ge ?? 0) >= 60 ? SECURITY_DISCOUNT_WAGE : SECURITY_DAILY_WAGE;
  container.innerHTML = `
    <div class="interior-scroll-page">
      <div class="interior-room-frame interior-room-narrow" style="justify-content:center;">
        <div class="retro-card" style="padding:22px;">
          <div class="subscreen-header-row" style="margin-bottom:14px;">
            <h1 class="font-signboard subscreen-header-title" style="font-size:20px;margin:0;">🍵 茶館 · Bảo Vệ 虎哥 (Anh Hổ)</h1>
            <button type="button" data-action="back" class="btn-3d btn-cream subscreen-back-btn">← Về 老街</button>
          </div>
          <div class="retro-card-sm" style="padding:18px;background:var(--panel-bg-alt);">
            ${
              s.storeTier === 1
                ? `<div class="font-hanzi" style="font-size:20px;font-weight:900;color:var(--accent-main);">虎哥：「雜貨店太小了，不用保全。」</div>
                   <p style="font-size:15px;margin:10px 0 14px;">Tiệm Giai đoạn 1 còn nhỏ chưa cần thuê bảo vệ. Khi thấy kẻ trộm trong giờ mở tiệm, hãy bấm nhanh nút <strong>大喊「站住！」</strong> để tự đuổi trộm và nhận +5 Uy tín!</p>
                   <button type="button" data-action="practice-shout" class="btn-3d btn-red">📢 Tập hô 「站住！」</button>`
                : `<div class="font-hanzi" style="font-size:20px;font-weight:900;color:var(--accent-jade);">虎哥：「便利商店以上，我可以幫忙看店！」</div>
                   <p style="font-size:15px;margin:10px 0 14px;">Lương ngày: <strong>${formatNTD(activeWage)}/ngày</strong>. Khi thuê, 虎哥 tự động chặn trộm giúp bạn không bao giờ mất hàng!</p>
                   <button type="button" data-action="toggle-guard" class="btn-3d ${s.securityHired ? 'btn-gold' : 'btn-jade'}">
                     ${s.securityHired ? '✓ Đang thuê 虎哥 (Bấm để huỷ)' : `Thuê 虎哥 (${formatNTD(activeWage)}/ngày)`}
                   </button>`
            }
          </div>
        </div>
      </div>
    </div>
  `;
  container.onclick = (e) => {
    if (e.target.closest('[data-action="back"]')) setScreen('street');
    else if (e.target.closest('[data-action="practice-shout"]')) {
      soundEngine.speakChinese('站住！');
      soundEngine.playSfx('stamp');
    } else if (e.target.closest('[data-action="toggle-guard"]')) {
      toggleSecurityGuard();
      soundEngine.playSfx('coin');
    }
  };
}

export function renderPetShopScreen(container) {
  const s = getState();
  container.innerHTML = `
    <div class="interior-scroll-page">
      <div class="interior-room-frame">
        <div class="retro-card" style="padding:10px 14px;flex-shrink:0;">
          <div class="subscreen-header-row">
            <div style="min-width:0;flex:1;">
              <h1 class="font-signboard subscreen-header-title" style="font-size:19px;margin:0;">🐾 寵物店 · Đồ Dùng Thú Cưng</h1>
              <div class="subscreen-header-sub" style="font-size:12.5px;">Nhập trực tiếp đồ thú cưng (lưu &amp; cộng từ mới ngay)</div>
            </div>
            <button type="button" data-action="back" class="btn-3d btn-cream subscreen-back-btn">← Về 老街</button>
          </div>
        </div>
        <div class="grid-4 market-list-scroll" style="flex:1;min-height:0;align-content:start;">
          ${PET_VOCABULARY.map((item) => {
            const stock = s.inventory[item.id] ?? 0;
            return `
              <div class="retro-card-sm stack-sm" style="padding:10px;text-align:center;">
                <div style="display:flex;justify-content:center;">${renderItemIconSvg(item.id, 48)}</div>
                <div class="font-hanzi" style="font-size:18px;font-weight:900;">${item.hanzi}</div>
                <div style="font-size:12px;font-weight:800;color:var(--accent-jade);">${item.pinyin}</div>
                <div style="font-size:12px;">${item.meaning_vi} · Kho: ×${stock}</div>
                <button type="button" data-buy-pet="${item.id}" ${s.money < item.buy_price ? 'disabled' : ''} class="btn-3d btn-jade" style="width:100%;font-size:12px;padding:7px;">
                  Nhập 1 (${formatNTD(item.buy_price)})
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
  container.onclick = (e) => {
    if (e.target.closest('[data-action="back"]')) setScreen('street');
    const b = e.target.closest('[data-buy-pet]');
    if (b && !b.hasAttribute('disabled')) {
      const id = b.getAttribute('data-buy-pet');
      const item = PET_VOCABULARY.find((p) => p.id === id);
      if (item && purchasePetItem(id, 1)) {
        soundEngine.playSfx('coin');
        soundEngine.speakChinese(item.hanzi);
      }
    }
  };
}

export function clearStreetExamState() {
  examState = { targetCategoryId: null, questions: [], idx: 0, score: 0, pickedId: null, done: false, passed: false };
}
