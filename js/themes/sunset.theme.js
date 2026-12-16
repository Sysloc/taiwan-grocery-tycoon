// js/themes/sunset.theme.js — Hoàng hôn Phố Cổ (老街夕陽)
export const sunsetTheme = {
  id: 'classic-sunset',
  cssHref: './css/themes/classic-sunset.css',
  labelHanzi: '老街夕陽',
  labelVi: 'Hoàng Hôn Phố Cổ',
  badgeEmoji: '🏮',
  skyBackdrop: {
    celestial: 'sunset-sun',
  },
  lights: {
    kind: 'lanterns',
    colors: ['#D93829', '#F2B749'],
  },
  particles: {
    kind: 'sunset-dust',
    count: 22,
    colors: ['#FFE49E', '#FDE68A'],
  },
  shopDecor: {
    prop: 'wooden-bench',
    couplets: false,
    luckyCharmHanzi: '夕陽福燈籠',
    luckyCharmVi: 'Đèn Lồng Hoàng Hôn',
  },
  mascot: {
    outfit: 'classic',
    bubbleHanzi: '好運到！',
  },
};
