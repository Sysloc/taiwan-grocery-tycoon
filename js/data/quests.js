// 12 Daily Quest templates (今日任務) across 8 gameplay metrics — each auto-claims rewards on completion!
export const QUEST_TEMPLATES = [
  {
    id: 'sell_5_items',
    family: 'sell_items',
    metric: 'items_sold',
    target: 5,
    rewardMoney: 50,
    rewardRep: 10,
    titleHanzi: '賣出 5 件商品',
    titlePinyin: 'Màichū wǔ jiàn shāngpǐn',
    titleZhuyin: 'ㄇㄞˋ ㄔㄨ ㄨˇ ㄐㄧㄢˋ ㄕㄤ ㄆㄧㄣˇ',
    descVi: 'Bán thành công 5 món hàng tại tiệm',
  },
  {
    id: 'sell_8_items',
    family: 'sell_items',
    metric: 'items_sold',
    target: 8,
    rewardMoney: 80,
    rewardRep: 15,
    titleHanzi: '賣出 8 件商品',
    titlePinyin: 'Màichū bā jiàn shāngpǐn',
    titleZhuyin: 'ㄇㄞˋ ㄔㄨ ㄅㄚ ㄐㄧㄢˋ ㄕㄤ ㄆㄧㄣˇ',
    descVi: 'Bán thành công 8 món hàng tại tiệm',
  },
  {
    id: 'earn_200_ntd',
    family: 'earn_money',
    metric: 'ntd_earned',
    target: 200,
    rewardMoney: 50,
    rewardRep: 10,
    titleHanzi: '賺取 NT$200 營業額',
    titlePinyin: 'Zhuànqǔ liǎngbǎi kuài yíngyè-é',
    titleZhuyin: 'ㄓㄨㄢˋ ㄑㄩˇ ㄌㄧㄤˇ ㄅㄞˇ ㄎㄨㄞˋ',
    descVi: 'Thu vào NT$200 từ quầy thu ngân hôm nay',
  },
  {
    id: 'earn_350_ntd',
    family: 'earn_money',
    metric: 'ntd_earned',
    target: 350,
    rewardMoney: 80,
    rewardRep: 15,
    titleHanzi: '賺取 NT$350 營業額',
    titlePinyin: 'Zhuànqǔ sānbǎi wǔshí kuài',
    titleZhuyin: 'ㄓㄨㄢˋ ㄑㄩˇ ㄙㄢ ㄅㄞˇ ㄨˇ ㄕˊ ㄎㄨㄞˋ',
    descVi: 'Thu vào NT$350 từ quầy thu ngân hôm nay',
  },
  {
    id: 'cashier_streak_3',
    family: 'cashier_streak',
    metric: 'cashier_streak',
    target: 3,
    rewardMoney: 60,
    rewardRep: 12,
    titleHanzi: '收銀台連續答對 3 次',
    titlePinyin: 'Shōuyíntái liánxù dáduì sān cì',
    titleZhuyin: 'ㄕㄡ ㄧㄣˊ ㄊㄞˊ ㄌㄧㄢˊ ㄒㄩˋ ㄉㄚˊ ㄉㄨㄟˋ ㄙㄢ ㄘˋ',
    descVi: 'Đọc giá NT$ chính xác 3 lần liên tiếp ở 收銀台',
  },
  {
    id: 'cashier_streak_5',
    family: 'cashier_streak',
    metric: 'cashier_streak',
    target: 5,
    rewardMoney: 90,
    rewardRep: 18,
    titleHanzi: '收銀台連續答對 5 次',
    titlePinyin: 'Shōuyíntái liánxù dáduì wǔ cì',
    titleZhuyin: 'ㄕㄡ ㄧㄣˊ ㄊㄞˊ ㄌㄧㄢˊ ㄒㄩˋ ㄉㄚˊ ㄉㄨㄟˋ ㄨˇ ㄘˋ',
    descVi: 'Đọc giá NT$ chính xác 5 lần liên tiếp ở 收銀台',
  },
  {
    id: 'learn_3_words',
    family: 'learn_words',
    metric: 'words_learned',
    target: 3,
    rewardMoney: 50,
    rewardRep: 12,
    titleHanzi: '學會 3 個新單字',
    titlePinyin: 'Xuéhuì sān gè xīn dānzì',
    titleZhuyin: 'ㄒㄩㄝˊ ㄏㄨㄟˋ ㄙㄢ ㄍㄜˋ ㄒㄧㄣ ㄉㄢ ㄗˋ',
    descVi: 'Học & nhập tối thiểu 3 món mới tại 批發市場',
  },
  {
    id: 'learn_5_words',
    family: 'learn_words',
    metric: 'words_learned',
    target: 5,
    rewardMoney: 80,
    rewardRep: 18,
    titleHanzi: '學會 5 個新單字',
    titlePinyin: 'Xuéhuì wǔ gè xīn dānzì',
    titleZhuyin: 'ㄒㄩㄝˊ ㄏㄨㄟˋ ㄨˇ ㄍㄜˋ ㄒㄧㄣ ㄉㄢ ㄗˋ',
    descVi: 'Học & nhập 5 món mới tại 批發市場',
  },
  {
    id: 'read_live_news',
    family: 'read_news',
    metric: 'news_quiz_passed',
    target: 1,
    rewardMoney: 40,
    rewardRep: 10,
    titleHanzi: '閱讀老街日報',
    titlePinyin: 'Yuèdú Lǎojiē Rìbào',
    titleZhuyin: 'ㄩㄝˋ ㄉㄨˊ ㄌㄠˇ ㄐㄧㄝ ㄖˋ ㄅㄠˋ',
    descVi: 'Mở 老街日報 đọc tin Đài Loan (hoặc trả lời câu hỏi đọc hiểu)',
  },
  {
    id: 'loyal_tips_2',
    family: 'loyal_tips',
    metric: 'loyal_satisfied',
    target: 2,
    rewardMoney: 60,
    rewardRep: 15,
    titleHanzi: '讓 2 位熟客滿意',
    titlePinyin: 'Ràng liǎng wèi shúkè mǎnyì',
    titleZhuyin: 'ㄖㄤˋ ㄌㄧㄤˇ ㄨㄟˋ ㄕㄨˊ ㄎㄜˋ ㄇㄢˇ ㄧˋ',
    descVi: 'Phục vụ & thu ngân chuẩn cho 2 khách quen (熟客 ♥)',
  },
  {
    id: 'serve_4_customers',
    family: 'serve_customers',
    metric: 'customers_served',
    target: 4,
    rewardMoney: 50,
    rewardRep: 10,
    titleHanzi: '親切接待 4 位顧客',
    titlePinyin: 'Qīnqiè jiēdài sì wèi gùkè',
    titleZhuyin: 'ㄑㄧㄣ ㄑㄧㄝˋ ㄐㄧㄝ ㄉㄞˋ ㄙˋ ㄨㄟˋ ㄍㄨˋ ㄎㄜˋ',
    descVi: 'Hoàn tất phục vụ & thu tiền 4 lượt khách',
  },
  {
    id: 'sell_3_drinks',
    family: 'sell_drinks',
    metric: 'drinks_sold',
    target: 3,
    rewardMoney: 50,
    rewardRep: 10,
    titleHanzi: '賣出 3 杯冷飲解渴',
    titlePinyin: 'Màichū sān bēi lěngyǐn jiěkě',
    titleZhuyin: 'ㄇㄞˋ ㄔㄨ ㄙㄢ ㄅㄟ ㄌㄥˇ ㄧㄣˇ',
    descVi: 'Bán 3 món thuộc nhóm Đồ uống (飲料)',
  },
];

export const QUEST_TEMPLATE_MAP = QUEST_TEMPLATES.reduce((acc, tpl) => {
  acc[tpl.id] = tpl;
  return acc;
}, {});

export function normalizeDailyQuest(q) {
  const tpl = QUEST_TEMPLATE_MAP[q?.id];
  const target = Math.max(1, Number(q?.target ?? tpl?.target ?? 1));
  const progress = Math.min(target, Math.max(0, Number(q?.progress ?? 0)));
  const completed = Boolean(q?.completed || progress >= target);
  return {
    ...(tpl || {}),
    ...q,
    target,
    progress,
    completed,
    rewardMoney: Number(q?.rewardMoney ?? tpl?.rewardMoney ?? 50),
    rewardRep: Number(q?.rewardRep ?? tpl?.rewardRep ?? 10),
    rewardClaimed: Boolean(q?.rewardClaimed),
  };
}

export const SEASONAL_LUCKY_CHARMS = {
  christmas: {
    id: 'christmas',
    hanzi: '聖誕招財鈴',
    pinyin: 'Shèngdàn zhāocái líng',
    zhuyin: 'ㄕㄥˋ ㄉㄢˋ ㄓㄠ ㄘㄞˊ ㄌㄧㄥˊ',
    vi: 'Chuông Vàng Giáng Sinh (+5% Tip)',
    emoji: '🔔',
  },
  'lunar-new-year': {
    id: 'lunar-new-year',
    hanzi: '金兔元寶座',
    pinyin: 'Jīntù yuánbǎo zuò',
    zhuyin: 'ㄐㄧㄣ ㄊㄨˋ ㄩㄢˊ ㄅㄠˇ ㄗㄨㄛˋ',
    vi: 'Thỏi Vàng Phúc Thỏ (+5% Tip)',
    emoji: '🧧',
  },
  summer: {
    id: 'summer',
    hanzi: '盛夏招財向日葵',
    pinyin: 'Shèngxià zhāocái xiàngrìkuí',
    zhuyin: 'ㄕㄥˋ ㄒㄧㄚˋ ㄓㄠ ㄘㄞˊ ㄒㄧㄤˋ ㄖˋ ㄎㄨㄟˊ',
    vi: 'Hướng Dương Chiêu Tài (+5% Tip)',
    emoji: '🌻',
  },
  autumn: {
    id: 'autumn',
    hanzi: '中秋玉兔燈籠',
    pinyin: 'Zhōngqiū yùtù dēnglóng',
    zhuyin: 'ㄓㄨㄥ ㄑㄧㄡ ㄩˋ ㄊㄨˋ ㄉㄥ ㄌㄨㄥˊ',
    vi: 'Đèn Lồng Ngọc Thỏ (+5% Tip)',
    emoji: '🍁',
  },
  'classic-sunset': {
    id: 'classic-sunset',
    hanzi: '夕陽福燈籠',
    pinyin: 'Xīyáng fú dēnglóng',
    zhuyin: 'ㄒㄧ ㄧㄤˊ ㄈㄨˊ ㄉㄥ ㄌㄨㄥˊ',
    vi: 'Đèn Lồng Hoàng Hôn (+5% Tip)',
    emoji: '🏮',
  },
};

function shuffleArr(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function generateDailyQuests(day = 1, context = {}) {
  const byFamily = new Map();
  const hasUnlearnedLimit = typeof context.unlearnedCount === 'number';
  for (const tpl of shuffleArr(QUEST_TEMPLATES)) {
    // Keep Day 1 quests beginner-friendly while remaining randomized from pool
    if (day === 1 && tpl.target >= 8) continue;
    // Avoid rolling word-learning quests when fewer unlearned words remain in unlocked categories
    if (hasUnlearnedLimit && tpl.metric === 'words_learned' && tpl.target > context.unlearnedCount) {
      continue;
    }
    if (!byFamily.has(tpl.family)) {
      byFamily.set(tpl.family, tpl);
    }
  }

  const picked = [];
  for (const tpl of byFamily.values()) {
    if (picked.length >= 3) break;
    picked.push({
      ...tpl,
      progress: 0,
      completed: false,
      rewardClaimed: false,
    });
  }
  return picked;
}
