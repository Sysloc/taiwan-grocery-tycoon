import { autumnTheme } from './autumn.theme.js';
import { christmasTheme } from './christmas.theme.js';
import { lunarTheme } from './lunar.theme.js';
import { summerTheme } from './summer.theme.js';
import { sunsetTheme } from './sunset.theme.js';

export const DEFAULT_THEME_ID = 'christmas';

// Automatic 4-season cycle (7 in-game days per season):
// Days 1-7: Winter/Noel -> Days 8-14: Spring/Lunar -> Days 15-21: Summer -> Days 22-28: Autumn
export const SEASON_ORDER = ['christmas', 'lunar-new-year', 'summer', 'autumn'];

export const DAY_PHASES = [
  { id: 'morning', hanzi: '早晨', vi: 'Sáng', emoji: '🌅', range: '05:00 – 10:59' },
  { id: 'noon', hanzi: '中午', vi: 'Trưa', emoji: '☀️', range: '11:00 – 14:59' },
  { id: 'sunset', hanzi: '黃昏', vi: 'Chiều', emoji: '🌆', range: '15:00 – 18:29' },
  { id: 'night', hanzi: '夜晚', vi: 'Tối', emoji: '🌙', range: '18:30 – 04:59' },
];

export const THEMES = [
  christmasTheme,
  lunarTheme,
  summerTheme,
  autumnTheme,
  sunsetTheme,
];

let activeThemeId = DEFAULT_THEME_ID;
const themeListeners = new Set();

export function getSeasonThemeForDay(day = 1) {
  const safeDay = Math.max(1, Math.floor(Number(day) || 1));
  const idx = Math.floor((safeDay - 1) / 7) % SEASON_ORDER.length;
  return SEASON_ORDER[idx];
}

// Resolve day phase from clock minutes (0 = 09:00, 150 = 11:30, 390 = 15:30, 510 = 17:30)
export function getDayPhaseForClockMinutes(minutesFrom9AM = 0) {
  const m = Number(minutesFrom9AM) || 0;
  if (m < 150) return 'morning'; // 08:30 - 11:30
  if (m < 390) return 'noon'; // 11:30 - 15:30
  if (m < 510) return 'sunset'; // 15:30 - 17:30
  return 'night'; // 17:30+
}

export function getDayPhaseMeta(phaseId = 'morning') {
  const normalized = phaseId === 'evening' ? 'sunset' : phaseId;
  return DAY_PHASES.find((p) => p.id === normalized) || DAY_PHASES[0];
}

export function getThemeById(themeId) {
  return THEMES.find((t) => t.id === themeId) || THEMES[0];
}

export function getActiveTheme() {
  return getThemeById(activeThemeId);
}

export function onThemeChange(fn) {
  themeListeners.add(fn);
  return () => themeListeners.delete(fn);
}

export function applySeasonalTheme(themeId) {
  const theme = getThemeById(themeId);
  activeThemeId = theme.id;

  if (typeof document !== 'undefined') {
    const linkEl = document.getElementById('seasonal-theme-css');
    if (linkEl && linkEl.getAttribute('href') !== theme.cssHref) {
      linkEl.setAttribute('href', theme.cssHref);
    }
    document.documentElement.dataset.theme = theme.id;
  }

  for (const fn of themeListeners) {
    fn(theme);
  }
  return theme;
}
