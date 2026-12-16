const DIGIT_HANZI = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DIGIT_PINYIN = ['líng', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
const DIGIT_ZHUYIN = ['ㄌㄧㄥˊ', 'ㄧ', 'ㄦˋ', 'ㄙㄢ', 'ㄙˋ', 'ㄨˇ', 'ㄌㄧㄡˋ', 'ㄑㄧ', 'ㄅㄚ', 'ㄐㄧㄡˇ'];
export function formatQuantityWord(qty) {
    switch (qty) {
        case 1:
            return { hanzi: '一', pinyin: 'yī', zhuyin: 'ㄧ' };
        case 2:
            return { hanzi: '兩', pinyin: 'liǎng', zhuyin: 'ㄌㄧㄤˇ' };
        case 3:
            return { hanzi: '三', pinyin: 'sān', zhuyin: 'ㄙㄢ' };
        case 5:
            return { hanzi: '五', pinyin: 'wǔ', zhuyin: 'ㄨˇ' };
    }
}
function buildUnderThousand(n) {
    if (n === 0) {
        return { hanzi: '零', pinyin: 'líng', zhuyin: 'ㄌㄧㄥˊ' };
    }
    const hundreds = Math.floor(n / 100);
    const tens = Math.floor((n % 100) / 10);
    const ones = n % 10;
    const hParts = [];
    const pParts = [];
    const zParts = [];
    if (hundreds > 0) {
        if (hundreds === 2) {
            hParts.push('兩百');
            pParts.push('liǎngbǎi');
            zParts.push('ㄌㄧㄤˇ ㄅㄞˇ');
        }
        else {
            hParts.push(`${DIGIT_HANZI[hundreds]}百`);
            pParts.push(`${DIGIT_PINYIN[hundreds]}bǎi`);
            zParts.push(`${DIGIT_ZHUYIN[hundreds]} ㄅㄞˇ`);
        }
    }
    if (tens > 0) {
        if (tens === 1 && hundreds === 0) {
            hParts.push('十');
            pParts.push('shí');
            zParts.push('ㄕˊ');
        }
        else {
            hParts.push(`${DIGIT_HANZI[tens]}十`);
            pParts.push(`${DIGIT_PINYIN[tens]}shí`);
            zParts.push(`${DIGIT_ZHUYIN[tens]} ㄕˊ`);
        }
    }
    else if (hundreds > 0 && ones > 0) {
        hParts.push('零');
        pParts.push('líng');
        zParts.push('ㄌㄧㄥˊ');
    }
    if (ones > 0) {
        hParts.push(DIGIT_HANZI[ones]);
        pParts.push(DIGIT_PINYIN[ones]);
        zParts.push(DIGIT_ZHUYIN[ones]);
    }
    // Natural Taiwanese spoken Pinyin concatenation for tens+ones (e.g. sìshíwǔ)
    let pinyinStr = pParts.join(' ');
    if (hundreds === 0 && tens > 0 && ones > 0) {
        pinyinStr = `${pParts[0]}${pParts[1]}`;
    }
    else if (hundreds > 0 && tens > 0 && ones > 0) {
        pinyinStr = `${pParts[0]} ${pParts[1]}${pParts[2]}`;
    }
    return {
        hanzi: hParts.join(''),
        pinyin: pinyinStr,
        zhuyin: zParts.join(' '),
    };
}
function buildUnderTenThousand(n, isWanPrefix = false) {
    if (n === 0) {
        return { hanzi: '零', pinyin: 'líng', zhuyin: 'ㄌㄧㄥˊ' };
    }
    if (n === 2 && isWanPrefix) {
        return { hanzi: '兩', pinyin: 'liǎng', zhuyin: 'ㄌㄧㄤˇ' };
    }
    const thousands = Math.floor(n / 1000);
    const remainder = n % 1000;
    if (thousands === 0) {
        return buildUnderThousand(n);
    }
    const thHanzi = thousands === 2 ? '兩千' : `${DIGIT_HANZI[thousands]}千`;
    const thPinyin = thousands === 2 ? 'liǎngqiān' : `${DIGIT_PINYIN[thousands]}qiān`;
    const thZhuyin = thousands === 2 ? 'ㄌㄧㄤˇ ㄑㄧㄢ' : `${DIGIT_ZHUYIN[thousands]} ㄑㄧㄢ`;
    if (remainder === 0) {
        return { hanzi: thHanzi, pinyin: thPinyin, zhuyin: thZhuyin };
    }
    const needZero = remainder < 100;
    const rem = buildUnderThousand(remainder);
    return {
        hanzi: `${thHanzi}${needZero ? '零' : ''}${rem.hanzi}`,
        pinyin: `${thPinyin}${needZero ? ' líng' : ''} ${rem.pinyin}`,
        zhuyin: `${thZhuyin}${needZero ? ' ㄌㄧㄥˊ' : ''} ${rem.zhuyin}`,
    };
}

export function numberToTaiwanesePrice(amount) {
    const safe = Math.max(1, Math.min(99999999, Math.round(amount)));
    if (safe === 2) {
        return {
            amount: 2,
            hanzi: '兩塊',
            pinyin: 'liǎng kuài',
            zhuyin: 'ㄌㄧㄤˇ ㄎㄨㄞˋ',
        };
    }
    const wan = Math.floor(safe / 10000);
    const low = safe % 10000;
    if (wan === 0) {
        const base = buildUnderTenThousand(safe, false);
        return {
            amount: safe,
            hanzi: `${base.hanzi}塊`,
            pinyin: `${base.pinyin} kuài`,
            zhuyin: `${base.zhuyin} ㄎㄨㄞˋ`,
        };
    }
    const wanPart = buildUnderTenThousand(wan, true);
    if (low === 0) {
        return {
            amount: safe,
            hanzi: `${wanPart.hanzi}萬塊`,
            pinyin: `${wanPart.pinyin} wàn kuài`,
            zhuyin: `${wanPart.zhuyin} ㄨㄢˋ ㄎㄨㄞˋ`,
        };
    }
    const needZero = low < 1000;
    const lowPart = buildUnderTenThousand(low, false);
    return {
        amount: safe,
        hanzi: `${wanPart.hanzi}萬${needZero ? '零' : ''}${lowPart.hanzi}塊`,
        pinyin: `${wanPart.pinyin} wàn${needZero ? ' líng' : ''} ${lowPart.pinyin} kuài`,
        zhuyin: `${wanPart.zhuyin} ㄨㄢˋ${needZero ? ' ㄌㄧㄥˊ' : ''} ${lowPart.zhuyin} ㄎㄨㄞˋ`,
    };
}

export function generateLargePriceChoices(correctAmount) {
    const candidates = new Set();
    if (correctAmount >= 100000) {
        // Common 萬-unit traps: off-by-10x, swapped ten-thousands digits, ±50k/100k/200k
        const wan = Math.round(correctAmount / 10000);
        if (wan >= 10 && wan < 100) {
            const t = Math.floor(wan / 10);
            const o = wan % 10;
            if (o > 0 && o !== t) candidates.add((o * 10 + t) * 10000);
        }
        const offsets = [100000, -100000, 50000, -50000, 200000, -200000, 300000, 150000];
        for (const off of offsets) {
            const v = correctAmount + off;
            if (v >= 50000 && v !== correctAmount) candidates.add(v);
        }
        if (correctAmount >= 1000000) {
            candidates.add(Math.round(correctAmount / 10));
        }
    } else {
        // Livestream thousands-level traps (NT$1,000 - NT$9,999)
        const offsets = [100, -100, 200, -200, 1000, -1000, 50, -50, 300, -300];
        for (const off of offsets) {
            const v = correctAmount + off;
            if (v >= 200 && v !== correctAmount) candidates.add(v);
        }
    }
    const pool = Array.from(candidates);
    const distractors = [];
    while (distractors.length < 3 && pool.length > 0) {
        const idx = Math.floor(Math.random() * pool.length);
        const [picked] = pool.splice(idx, 1);
        if (picked !== correctAmount) distractors.push(picked);
    }
    let step = correctAmount >= 100000 ? 100000 : 120;
    while (distractors.length < 3) {
        const v = correctAmount + step;
        if (!distractors.includes(v)) distractors.push(v);
        step += correctAmount >= 100000 ? 50000 : 80;
    }
    const all = [correctAmount, ...distractors];
    for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
    }
    return all.map((amt) => numberToTaiwanesePrice(amt));
}

const ZHE_META = {
    5: { hanzi: '五折', pinyin: 'wǔ zhé', zhuyin: 'ㄨˇ ㄓㄜˊ' },
    6: { hanzi: '六折', pinyin: 'liù zhé', zhuyin: 'ㄌㄧㄡˋ ㄓㄜˊ' },
    6.5: { hanzi: '六五折', pinyin: 'liùwǔ zhé', zhuyin: 'ㄌㄧㄡˋ ㄨˇ ㄓㄜˊ' },
    7: { hanzi: '七折', pinyin: 'qī zhé', zhuyin: 'ㄑㄧ ㄓㄜˊ' },
    7.5: { hanzi: '七五折', pinyin: 'qīwǔ zhé', zhuyin: 'ㄑㄧ ㄨˇ ㄓㄜˊ' },
    8: { hanzi: '八折', pinyin: 'bā zhé', zhuyin: 'ㄅㄚ ㄓㄜˊ' },
    8.5: { hanzi: '八五折', pinyin: 'bāwǔ zhé', zhuyin: 'ㄅㄚ ㄨˇ ㄓㄜˊ' },
    8.8: { hanzi: '八八折', pinyin: 'bābā zhé', zhuyin: 'ㄅㄚ ㄅㄚ ㄓㄜˊ' },
    9: { hanzi: '九折', pinyin: 'jiǔ zhé', zhuyin: 'ㄐㄧㄡˇ ㄓㄜˊ' },
    9.2: { hanzi: '九二折', pinyin: 'jiǔèr zhé', zhuyin: 'ㄐㄧㄡˇ ㄦˋ ㄓㄜˊ' },
    9.5: { hanzi: '九五折', pinyin: 'jiǔwǔ zhé', zhuyin: 'ㄐㄧㄡˇ ㄨˇ ㄓㄜˊ' },
};

/**
 * Chinese discount math (打折):
 * 七折 (7) = pay 70% (30% OFF), 八五折 (8.5) = pay 85% (15% OFF).
 */
export function calculateChineseDiscount(originalPrice, zhe) {
    const safePrice = Math.max(0, Number(originalPrice) || 0);
    const safeZhe = Math.max(1, Math.min(9.9, Number(zhe) || 9));
    const payRatio = Number((safeZhe / 10).toFixed(4));
    const discountPercent = Math.round((1 - payRatio) * 100);
    const finalPrice = Math.round(safePrice * payRatio);
    const savings = safePrice - finalPrice;
    const meta = ZHE_META[safeZhe] || {
        hanzi: `${safeZhe}折`,
        pinyin: `${safeZhe} zhé`,
        zhuyin: 'ㄓㄜˊ',
    };
    return {
        originalPrice: safePrice,
        zhe: safeZhe,
        payRatio,
        payPercent: Math.round(payRatio * 100),
        discountPercent,
        finalPrice,
        savings,
        labelHanzi: meta.hanzi,
        labelPinyin: meta.pinyin,
        labelZhuyin: meta.zhuyin,
        labelVi: `Giảm ${discountPercent}% (trả ${Math.round(payRatio * 100)}%)`,
    };
}
export function generatePriceChoices(correctAmount) {
    const candidates = new Set();
    // Digit swap (e.g. 45 -> 54, 15 -> 51)
    if (correctAmount >= 10 && correctAmount < 100) {
        const tens = Math.floor(correctAmount / 10);
        const ones = correctAmount % 10;
        if (ones !== 0 && ones !== tens) {
            candidates.add(ones * 10 + tens);
        }
    }
    else if (correctAmount >= 100) {
        const tens = Math.floor((correctAmount % 100) / 10);
        const ones = correctAmount % 10;
        const baseHundreds = Math.floor(correctAmount / 100) * 100;
        if (ones !== tens) {
            candidates.add(baseHundreds + ones * 10 + tens);
        }
        candidates.add(correctAmount + 100);
        if (correctAmount > 100)
            candidates.add(correctAmount - 100);
    }
    const offsets = [-10, 10, -5, 5, 20, -15, 15, 2, -2, 30];
    for (const offset of offsets) {
        const val = correctAmount + offset;
        if (val >= 5 && val !== correctAmount) {
            candidates.add(val);
        }
    }
    const distractorAmounts = [];
    const pool = Array.from(candidates);
    while (distractorAmounts.length < 3 && pool.length > 0) {
        const idx = Math.floor(Math.random() * pool.length);
        const [picked] = pool.splice(idx, 1);
        if (picked !== correctAmount) {
            distractorAmounts.push(picked);
        }
    }
    // Fallback if somehow short
    let fallback = correctAmount + 7;
    while (distractorAmounts.length < 3) {
        if (fallback !== correctAmount && !distractorAmounts.includes(fallback)) {
            distractorAmounts.push(fallback);
        }
        fallback += 6;
    }
    const allAmounts = [correctAmount, ...distractorAmounts];
    // Fisher-Yates shuffle
    for (let i = allAmounts.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [allAmounts[i], allAmounts[j]] = [allAmounts[j], allAmounts[i]];
    }
    return allAmounts.map((amt) => numberToTaiwanesePrice(amt));
}
