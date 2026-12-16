export const DEFAULT_PLAYER_AVATAR = {
    gender: 'female',
    skinColor: '#FAD4B8',
    hairStyle: 'bun',
    hairColor: '#2C221E',
    outfit: 'tangzhuang',
    fabricColor: '#1B7A56',
    apron: 'mint',
    accessory: 'bamboo_hat',
};
export const GENDER_OPTIONS = [
    { id: 'female', hanzi: '女', pinyin: 'nǚ', zhuyin: 'ㄋㄩˇ', vi: 'Nữ' },
    { id: 'male', hanzi: '男', pinyin: 'nán', zhuyin: 'ㄋㄢˊ', vi: 'Nam' },
];
export const SKIN_TONES = [
    { id: 'fair', hanzi: '白皙', pinyin: 'báixī', zhuyin: 'ㄅㄞˊ ㄒㄧ', vi: 'Trắng sáng', hex: '#FDE4CF' },
    { id: 'natural', hanzi: '自然', pinyin: 'zìrán', zhuyin: 'ㄗˋ ㄖㄢˊ', vi: 'Tự nhiên', hex: '#FAD4B8' },
    { id: 'wheat', hanzi: '小麥', pinyin: 'xiǎomài', zhuyin: 'ㄒㄧㄠˇ ㄇㄞˋ', vi: 'Lúa mì', hex: '#E8B892' },
    { id: 'healthy', hanzi: '健康', pinyin: 'jiànkāng', zhuyin: 'ㄐㄧㄢˋ ㄎㄤ', vi: 'Ngăm khỏe', hex: '#C89265' },
    { id: 'bronze', hanzi: '古銅', pinyin: 'gǔtóng', zhuyin: 'ㄍㄨˇ ㄊㄨㄥˊ', vi: 'Bánh mật', hex: '#9A6744' },
];
export const HAIRSTYLE_OPTIONS = [
    { id: 'short', hanzi: '短髮', pinyin: 'duǎnfà', zhuyin: 'ㄉㄨㄢˇ ㄈㄚˇ', vi: 'Tóc ngắn' },
    { id: 'curly', hanzi: '捲髮', pinyin: 'juǎnfà', zhuyin: 'ㄐㄩㄢˇ ㄈㄚˇ', vi: 'Tóc xoăn' },
    { id: 'parted', hanzi: '分頭', pinyin: 'fēntóu', zhuyin: 'ㄈㄣ ㄊㄡˊ', vi: 'Rẽ ngôi' },
    { id: 'buzz', hanzi: '寸頭', pinyin: 'cùntóu', zhuyin: 'ㄘㄨㄣˋ ㄊㄡˊ', vi: 'Đầu đinh' },
    { id: 'spiky', hanzi: '刺頭', pinyin: 'cìtóu', zhuyin: 'ㄘˋ ㄊㄡˊ', vi: 'Tóc dựng' },
    { id: 'bun', hanzi: '丸子頭', pinyin: 'wánzitóu', zhuyin: 'ㄨㄢˊ ㄗ˙ ㄊㄡˊ', vi: 'Búi củ tỏi' },
];
export const HAIR_COLORS = [
    { id: 'black', hanzi: '黑色', pinyin: 'hēisè', zhuyin: 'ㄏㄟ ㄙㄜˋ', vi: 'Đen', hex: '#2C221E' },
    { id: 'brown', hanzi: '棕色', pinyin: 'zōngsè', zhuyin: 'ㄗㄨㄥ ㄙㄜˋ', vi: 'Nâu', hex: '#5C3A21' },
    { id: 'chestnut', hanzi: '栗色', pinyin: 'lìsè', zhuyin: 'ㄌㄧˋ ㄙㄜˋ', vi: 'Hạt dẻ', hex: '#A45A2A' },
    { id: 'gold', hanzi: '金色', pinyin: 'jīnsè', zhuyin: 'ㄐㄧㄣ ㄙㄜˋ', vi: 'Vàng kim', hex: '#D9A441' },
    { id: 'wine', hanzi: '酒紅', pinyin: 'jiǔhóng', zhuyin: 'ㄐㄧㄡˇ ㄏㄨㄥˊ', vi: 'Đỏ rượu', hex: '#B83B3B' },
    { id: 'silver', hanzi: '銀灰', pinyin: 'yínhuī', zhuyin: 'ㄧㄣˊ ㄏㄨㄟ', vi: 'Xám bạc', hex: '#6B7280' },
];
export const OUTFIT_OPTIONS = [
    { id: 'tshirt', hanzi: 'T恤', pinyin: 'T xù', zhuyin: 'ㄊㄧ ㄒㄩˋ', vi: 'Áo thun' },
    { id: 'tangzhuang', hanzi: '唐裝', pinyin: 'Tángzhuāng', zhuyin: 'ㄊㄤˊ ㄓㄨㄤ', vi: 'Áo Đường' },
    { id: 'hanfu', hanzi: '漢服', pinyin: 'Hànfú', zhuyin: 'ㄏㄢˋ ㄈㄨˊ', vi: 'Hán phục' },
    { id: 'kungfu', hanzi: '功夫服', pinyin: 'gōngfufú', zhuyin: 'ㄍㄨㄥ ㄈㄨ˙ ㄈㄨˊ', vi: 'Võ phục' },
    { id: 'panda', hanzi: '熊貓裝', pinyin: 'xióngmāozhuāng', zhuyin: 'ㄒㄩㄥˊ ㄇㄠ ㄓㄨㄤ', vi: 'Gấu trúc' },
    { id: 'shirt', hanzi: '襯衫', pinyin: 'chènshān', zhuyin: 'ㄔㄣˋ ㄕㄢ', vi: 'Sơ mi' },
];
export const FABRIC_COLORS = [
    { id: 'jade', hanzi: '翡翠綠', pinyin: 'fěicuìlǜ', zhuyin: 'ㄈㄟˇ ㄘㄨㄟˋ ㄌㄩˋ', vi: 'Xanh ngọc', hex: '#1B7A56' },
    { id: 'red', hanzi: '喜氣紅', pinyin: 'xǐqìhóng', zhuyin: 'ㄒㄧˇ ㄑㄧˋ ㄏㄨㄥˊ', vi: 'Đỏ may mắn', hex: '#C83E37' },
    { id: 'blue', hanzi: '寶藍色', pinyin: 'bǎolánsè', zhuyin: 'ㄅㄠˇ ㄌㄢˊ ㄙㄜˋ', vi: 'Xanh dương', hex: '#2563EB' },
    { id: 'gold', hanzi: '鵝黃色', pinyin: 'éhuángsè', zhuyin: 'ㄜˊ ㄏㄨㄤˊ ㄙㄜˋ', vi: 'Vàng nhạt', hex: '#E5A93C' },
    { id: 'purple', hanzi: '香芋紫', pinyin: 'xiāngyùzǐ', zhuyin: 'ㄒㄧㄤ ㄩˋ ㄗˇ', vi: 'Tím khoai', hex: '#7C3AED' },
    { id: 'cream', hanzi: '米白色', pinyin: 'mǐbáisè', zhuyin: 'ㄇㄧˇ ㄅㄞˊ ㄙㄜˋ', vi: 'Trắng kem', hex: '#FFFDF7' },
];
export const APRON_OPTIONS = [
    { id: 'mint', hanzi: '薄荷圍裙', pinyin: 'bòhé wéiqún', zhuyin: 'ㄅㄛˋ ㄏㄜˊ ㄨㄟˊ ㄑㄩㄣˊ', vi: 'Mint', hex: '#34D399' },
    { id: 'red', hanzi: '紅圍裙', pinyin: 'hóng wéiqún', zhuyin: 'ㄏㄨㄥˊ ㄨㄟˊ ㄑㄩㄣˊ', vi: 'Đỏ', hex: '#C83E37' },
    { id: 'brown', hanzi: '棕圍裙', pinyin: 'zōng wéiqún', zhuyin: 'ㄗㄨㄥ ㄨㄟˊ ㄑㄩㄣˊ', vi: 'Nâu', hex: '#7B583E' },
    { id: 'none', hanzi: '不戴圍裙', pinyin: 'bù dài wéiqún', zhuyin: 'ㄅㄨˋ ㄉㄞˋ ㄨㄟˊ ㄑㄩㄣˊ', vi: 'Không đeo', hex: 'transparent' },
];
export const ACCESSORY_OPTIONS = [
    { id: 'none', hanzi: '無', pinyin: 'wú', zhuyin: 'ㄨˊ', vi: 'Không' },
    { id: 'melon_cap', hanzi: '瓜皮帽', pinyin: 'guāpímào', zhuyin: 'ㄍㄨㄚ ㄆㄧˊ ㄇㄠˋ', vi: 'Mũ quả dưa' },
    { id: 'bamboo_hat', hanzi: '斗笠', pinyin: 'dǒulì', zhuyin: 'ㄉㄡˇ ㄌㄧˋ', vi: 'Nón tre' },
    { id: 'hair_flower', hanzi: '髮花', pinyin: 'fàhuā', zhuyin: 'ㄈㄚˇ ㄏㄨㄚ', vi: 'Hoa cài' },
    { id: 'glasses', hanzi: '眼鏡', pinyin: 'yǎnjìng', zhuyin: 'ㄧㄢˇ ㄐㄧㄥˋ', vi: 'Kính tròn' },
    { id: 'paper_fan', hanzi: '紙扇', pinyin: 'zhǐshàn', zhuyin: 'ㄓˇ ㄕㄢˋ', vi: 'Quạt giấy' },
];
function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}
export function randomizePlayerAvatar() {
    return {
        gender: pickRandom(GENDER_OPTIONS).id,
        skinColor: pickRandom(SKIN_TONES).hex ?? '#FAD4B8',
        hairStyle: pickRandom(HAIRSTYLE_OPTIONS).id,
        hairColor: pickRandom(HAIR_COLORS).hex ?? '#2C221E',
        outfit: pickRandom(OUTFIT_OPTIONS).id,
        fabricColor: pickRandom(FABRIC_COLORS).hex ?? '#1B7A56',
        apron: pickRandom(APRON_OPTIONS).id,
        accessory: pickRandom(ACCESSORY_OPTIONS).id,
    };
}
export function getAvatarTagLabels(cfg) {
    const genderOpt = GENDER_OPTIONS.find((g) => g.id === cfg.gender) ?? GENDER_OPTIONS[0];
    const hairOpt = HAIRSTYLE_OPTIONS.find((h) => h.id === cfg.hairStyle) ?? HAIRSTYLE_OPTIONS[0];
    const outfitOpt = OUTFIT_OPTIONS.find((o) => o.id === cfg.outfit) ?? OUTFIT_OPTIONS[0];
    const apronOpt = APRON_OPTIONS.find((a) => a.id === cfg.apron) ?? APRON_OPTIONS[0];
    const accOpt = ACCESSORY_OPTIONS.find((a) => a.id === cfg.accessory) ?? ACCESSORY_OPTIONS[0];
    const list = [genderOpt, hairOpt, outfitOpt];
    if (apronOpt.id !== 'none')
        list.push(apronOpt);
    if (accOpt.id !== 'none')
        list.push(accOpt);
    return list;
}
