// js/themes/lunar.theme.js — Tết Nguyên Đán (農曆新年)
export const lunarTheme = {
  id: 'lunar-new-year',
  cssHref: './css/themes/lunar-new-year.css',
  labelHanzi: '農曆新年',
  labelVi: 'Tết Nguyên Đán',
  badgeEmoji: '🧧',
  skyBackdrop: {
    celestial: 'imperial-sun',
  },
  lights: {
    kind: 'lanterns',
    colors: ['#D93829', '#FACC15', '#F97316'],
  },
  particles: {
    kind: 'petals-coins',
    count: 24,
    colors: ['#FDA4AF', '#F472B6', '#FACC15'],
  },
  shopDecor: {
    prop: 'red-couplets',
    couplets: true,
    luckyCharmHanzi: '金兔元寶座',
    luckyCharmVi: 'Thỏi Vàng Phúc Thỏ',
  },
  mascot: {
    outfit: 'caishen',
    bubbleHanzi: '新年快樂！',
  },
};
