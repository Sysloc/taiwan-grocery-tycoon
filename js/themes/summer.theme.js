// js/themes/summer.theme.js — Mùa Hạ (夏季 · 盛夏陽光)
export const summerTheme = {
  id: 'summer',
  seasonShort: '夏季',
  cssHref: './css/themes/summer.css',
  labelHanzi: '盛夏陽光',
  labelVi: 'Mùa Hạ (Ngày 15–21)',
  badgeEmoji: '☀️',
  skyBackdrop: {
    celestial: 'summer-sun',
  },
  lights: {
    kind: 'bulbs',
    colors: ['#FACC15', '#38BDF8', '#22C55E', '#FB923C'],
  },
  particles: {
    kind: 'fireflies',
    count: 24,
    colors: ['#FEF08A', '#FDE047', '#BBF7D0'],
  },
  shopDecor: {
    prop: 'sunflower',
    couplets: false,
    luckyCharmHanzi: '盛夏招財向日葵',
    luckyCharmVi: 'Hướng Dương Chiêu Tài',
  },
  mascot: {
    outfit: 'summer',
    bubbleHanzi: '喝冰消暑！',
  },
};
