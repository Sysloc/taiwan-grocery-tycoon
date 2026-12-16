import { APRON_OPTIONS } from '../data/avatarOptions.js';
import { SEASONAL_LUCKY_CHARMS } from '../data/quests.js';
import { getActiveTheme } from '../themes/themeRegistry.js';
import { escapeHtml } from '../core/format.js';

export function renderEmbossedNtdCoinSvg() {
  return `
    <svg width="28" height="28" viewBox="0 0 32 32" style="flex-shrink:0;">
      <circle cx="16" cy="16" r="14.5" fill="#F2B749" stroke="#3B2313" stroke-width="2.4"/>
      <circle cx="16" cy="16" r="11" fill="#FDE68A" stroke="#B45309" stroke-width="1.4"/>
      <text x="16" y="19.5" text-anchor="middle" font-size="9.5" font-weight="900" fill="#7C2D12" font-family="sans-serif">NT$</text>
    </svg>
  `;
}

export function renderCalendarIconSvg() {
  return `
    <svg width="19" height="19" viewBox="0 0 24 24" style="flex-shrink:0;">
      <rect x="3" y="4" width="18" height="17" rx="3" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/>
      <path d="M3 8.5 H21 V6.5 A2.5 2.5 0 0 0 18.5 4 H5.5 A2.5 2.5 0 0 0 3 6.5 Z" fill="#D93829"/>
      <line x1="8" y1="2.5" x2="8" y2="6" stroke="#3B2313" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="16" y1="2.5" x2="16" y2="6" stroke="#3B2313" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="9" cy="13" r="1.3" fill="#3B2313"/>
      <circle cx="15" cy="13" r="1.3" fill="#3B2313"/>
      <circle cx="9" cy="17" r="1.3" fill="#3B2313"/>
      <circle cx="15" cy="17" r="1.3" fill="#D93829"/>
    </svg>
  `;
}

export function renderLuckyRabbitSvg({
  mood = 'idle',
  size = 'md',
  showBubble = false,
  bubbleText,
  outfitOverride,
  hasCrown = false,
} = {}) {
  const dims = size === 'sm' ? { w: 66, h: 82 } : size === 'lg' ? { w: 118, h: 146 } : { w: 92, h: 114 };
  const theme = getActiveTheme();
  const outfit = outfitOverride || theme.mascot?.outfit || 'classic';
  const defaultBubble =
    mood === 'happy' || mood === 'cheering'
      ? theme.mascot?.bubbleHanzi || '好運到！'
      : '蹦蹦~';
  const bubble = bubbleText ?? defaultBubble;
  const joyful = mood === 'happy' || mood === 'cheering';

  const bubbleHtml = showBubble
    ? `<div style="margin-bottom:2px;border-radius:999px;border:2.2px solid #4A3525;background:#FFFDF7;padding:3px 11px;font-size:12px;font-weight:900;color:#D93829;white-space:nowrap;box-shadow:0 2px 0 #4A3525;" class="font-hanzi">${escapeHtml(bubble)}</div>`
    : '';

  // Seasonal headwear + Stage 9 Golden Crown (黃金皇冠)
  let hatSvg = '';
  if (hasCrown) {
    hatSvg = `
      <g style="filter:drop-shadow(0 0 8px rgba(250,204,21,0.9));">
        <path d="M36 42 L39 24 L48 34 L55 20 L62 34 L71 24 L74 42 Z" fill="#FACC15" stroke="#4A3525" stroke-width="2.4"/>
        <rect x="35" y="38" width="40" height="6" rx="2.5" fill="#F59E0B" stroke="#4A3525" stroke-width="2"/>
        <circle cx="55" cy="34" r="3.2" fill="#EF4444" stroke="#4A3525" stroke-width="1.4"/>
        <circle cx="44" cy="36" r="2.2" fill="#38BDF8"/>
        <circle cx="66" cy="36" r="2.2" fill="#22C55E"/>
      </g>
    `;
  } else if (outfit === 'santa') {
    hatSvg = `
      <g>
        <path d="M35 42 Q47 19 70 37 L76 44 Q55 39 35 42 Z" fill="#D93829" stroke="#4A3525" stroke-width="2.4"/>
        <circle cx="77" cy="45" r="5" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.2"/>
        <rect x="32" y="39" width="40" height="8" rx="4" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.3"/>
      </g>
    `;
  } else if (outfit === 'caishen') {
    hatSvg = `
      <g>
        <rect x="37" y="32" width="36" height="12" rx="4" fill="#D93829" stroke="#4A3525" stroke-width="2.3"/>
        <circle cx="55" cy="38" r="4.8" fill="#FACC15" stroke="#4A3525" stroke-width="1.9"/>
        <ellipse cx="31" cy="39" rx="7.5" ry="3.4" fill="#FACC15" stroke="#4A3525" stroke-width="1.9"/>
        <ellipse cx="79" cy="39" rx="7.5" ry="3.4" fill="#FACC15" stroke="#4A3525" stroke-width="1.9"/>
      </g>
    `;
  } else if (outfit === 'summer') {
    hatSvg = `
      <g>
        <path d="M27 42 Q55 24 83 42 Z" fill="#F2B749" stroke="#4A3525" stroke-width="2.4"/>
        <rect x="35" y="36" width="40" height="5" rx="2.5" fill="#1B7A56" stroke="#4A3525" stroke-width="1.8"/>
      </g>
    `;
  } else if (outfit === 'autumn') {
    hatSvg = `
      <g>
        <path d="M32 42 Q55 24 78 42 Q55 46 32 42 Z" fill="#B45309" stroke="#4A3525" stroke-width="2.4"/>
        <circle cx="55" cy="29" r="3.5" fill="#F2B749" stroke="#4A3525" stroke-width="1.8"/>
      </g>
    `;
  }

  let propSvg = '';
  if (mood === 'happy' || outfit === 'caishen') {
    propSvg = `
      <g>
        <path d="M41 96 Q55 103 69 96 L66 105 Q55 109 44 105 Z" fill="#F2B749" stroke="#4A3525" stroke-width="2.4"/>
        <ellipse cx="55" cy="95" rx="8.5" ry="4" fill="#FDE68A" stroke="#4A3525" stroke-width="2.2"/>
        <circle cx="38" cy="97" r="5.4" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
        <circle cx="72" cy="97" r="5.4" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
      </g>
    `;
  } else if (mood === 'reading') {
    propSvg = `
      <g>
        <rect x="39" y="90" width="32" height="21" rx="4" fill="#FAF3E0" stroke="#4A3525" stroke-width="2.4"/>
        <rect x="42" y="93" width="26" height="4.5" rx="1.5" fill="#D93829"/>
        <line x1="43" y1="101" x2="67" y2="101" stroke="#4A3525" stroke-width="1.9"/>
        <line x1="43" y1="105" x2="62" y2="105" stroke="#7B583E" stroke-width="1.9"/>
        <circle cx="36" cy="98" r="5.2" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
        <circle cx="74" cy="98" r="5.2" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
      </g>
    `;
  } else {
    propSvg = `
      <g>
        <g transform="translate(76, 94) rotate(22)">
          <path d="M-3 -8 L0 -15 L3 -8" fill="none" stroke="#1B7A56" stroke-width="2.5"/>
          <path d="M-5.5 -8 Q0 -10 5.5 -8 L1 12 Q0 14 -1 12 Z" fill="#F59E0B" stroke="#4A3525" stroke-width="2.3"/>
        </g>
        <circle cx="38" cy="96" r="5.5" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
        <circle cx="70" cy="96" r="5.5" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
      </g>
    `;
  }

  return `
    <div style="display:inline-flex;flex-direction:column;align-items:center;user-select:none;">
      ${bubbleHtml}
      <svg width="${dims.w}" height="${dims.h}" viewBox="0 0 110 136" data-rabbit-svg="true" style="overflow:visible;">
        <!-- Ground Shadow -->
        <ellipse data-limb="rabbit-shadow" cx="55" cy="128" rx="24" ry="5" fill="rgba(59,35,19,0.24)"/>
        <!-- Fluffy Cotton Tail -->
        <circle cx="29" cy="103" r="9.5" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.5"/>
        <!-- Articulated Hind Feet -->
        <g data-limb="rabbit-foot-l">
          <ellipse cx="42" cy="119" rx="11" ry="7.5" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.5"/>
          <ellipse cx="42" cy="120" rx="5" ry="3.2" fill="#FAD2E1"/>
        </g>
        <g data-limb="rabbit-foot-r">
          <ellipse cx="68" cy="119" rx="11" ry="7.5" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.5"/>
          <ellipse cx="68" cy="120" rx="5" ry="3.2" fill="#FAD2E1"/>
        </g>
        <!-- Full-Body Upright Rabbit -->
        <g data-limb="rabbit-body">
          ${joyful ? '<path d="M16 34 L18 39 L23 41 L18 43 L16 48 L14 43 L9 41 L14 39 Z" fill="#F2B749" stroke="#4A3525" stroke-width="1.5"/><path d="M94 30 L95.5 34 L99.5 35.5 L95.5 37 L94 41 L92.5 37 L88.5 35.5 L92.5 34 Z" fill="#F2B749" stroke="#4A3525" stroke-width="1.5"/>' : ''}
          <!-- Tall Wiggling Ears -->
          <g class="animate-ear-wiggle">
            <ellipse cx="41" cy="28" rx="9" ry="24" transform="rotate(-10 41 28)" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.6"/>
            <ellipse cx="41" cy="29" rx="4.6" ry="15.5" transform="rotate(-10 41 29)" fill="#FAD2E1"/>
          </g>
          <g class="animate-ear-wiggle-delay">
            <ellipse cx="69" cy="28" rx="9" ry="24" transform="rotate(10 69 28)" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.6"/>
            <ellipse cx="69" cy="29" rx="4.6" ry="15.5" transform="rotate(10 69 29)" fill="#FAD2E1"/>
          </g>
          <!-- Plump Bunny Torso & Cozy Festive Vest -->
          <ellipse cx="55" cy="96" rx="24" ry="21" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.7"/>
          <path d="M35 84 Q55 92 75 84 L77 104 Q55 110 33 104 Z" fill="#D93829" opacity="0.92" stroke="#4A3525" stroke-width="2.3"/>
          <ellipse cx="55" cy="97" rx="12" ry="11" fill="#FFFDF7"/>
          <!-- Round Bunny Head -->
          <ellipse cx="55" cy="61" rx="27" ry="22" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.7"/>
          ${hatSvg}
          <!-- Rosy Cheeks -->
          <ellipse cx="36" cy="66" rx="5.4" ry="3.4" fill="#F49AC1" opacity="0.88"/>
          <ellipse cx="74" cy="66" rx="5.4" ry="3.4" fill="#F49AC1" opacity="0.88"/>
          <!-- Expressive Eyes -->
          ${
            joyful
              ? '<path d="M39 59 Q43 53 47 59" fill="none" stroke="#4A3525" stroke-width="2.8"/><path d="M63 59 Q67 53 71 59" fill="none" stroke="#4A3525" stroke-width="2.8"/>'
              : '<circle cx="43" cy="58" r="3.6" fill="#4A3525"/><circle cx="44.4" cy="56.6" r="1.3" fill="#FFFDF7"/><circle cx="67" cy="58" r="3.6" fill="#4A3525"/><circle cx="68.4" cy="56.6" r="1.3" fill="#FFFDF7"/>'
          }
          ${
            mood === 'reading'
              ? '<circle cx="43" cy="58" r="6.8" fill="rgba(255,253,247,0.22)" stroke="#4A3525" stroke-width="2.1"/><circle cx="67" cy="58" r="6.8" fill="rgba(255,253,247,0.22)" stroke="#4A3525" stroke-width="2.1"/><line x1="49.8" y1="58" x2="60.2" y2="58" stroke="#4A3525" stroke-width="2.1"/>'
              : ''
          }
          <!-- Buck-Tooth Smile & Twitching Pink Nose -->
          <rect x="51.6" y="68.5" width="3.2" height="4" rx="1" fill="#FFFDF7" stroke="#4A3525" stroke-width="1.6"/>
          <rect x="55.2" y="68.5" width="3.2" height="4" rx="1" fill="#FFFDF7" stroke="#4A3525" stroke-width="1.6"/>
          <path d="M48.5 67 Q52 70 55 67 Q58 70 61.5 67" fill="none" stroke="#4A3525" stroke-width="2.3"/>
          <ellipse cx="55" cy="63.5" rx="3.2" ry="2.3" fill="#F49AC1" stroke="#4A3525" stroke-width="1.7" class="animate-nose-twitch"/>
          <!-- Red Festive Collar & Golden Bell -->
          <path d="M33 79 Q55 88 77 79" fill="none" stroke="#D93829" stroke-width="7"/>
          <circle cx="55" cy="86" r="5.6" fill="#F2B749" stroke="#4A3525" stroke-width="2.3"/>
          <line x1="52.5" y1="86.5" x2="57.5" y2="86.5" stroke="#4A3525" stroke-width="1.6"/>
          ${propSvg}
        </g>
      </svg>
    </div>
  `;
}

function getSeedIndex(person) {
  const key = String(person?.id || person?.nameHanzi || person?.shirtColor || 'npc');
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function getSeasonalPlayerOverlay(config, themeId) {
  const hasHeadAcc = config.accessory === 'melon_cap' || config.accessory === 'bamboo_hat' || config.accessory === 'hair_flower';
  const hasGlasses = config.accessory === 'glasses';
  if (themeId === 'christmas') {
    return {
      torsoOverlay: `
        <!-- Cozy Winter Knit Scarf & White Fur Hem -->
        <path d="M27 88 Q48 93 69 88 L70 93 Q48 97 26 93 Z" fill="#FFFDF7" stroke="#3B2313" stroke-width="2"/>
        <path d="M31 58 Q48 67 65 58" fill="none" stroke="#C83E37" stroke-width="8" stroke-linecap="round"/>
        <path d="M35 60 Q48 66 61 60" fill="none" stroke="#FDE047" stroke-width="2.2" stroke-dasharray="5 5"/>
        <path d="M54 61 L59 79" stroke="#C83E37" stroke-width="6.5" stroke-linecap="round"/>
        <line x1="55" y1="68" x2="58.5" y2="68" stroke="#FDE047" stroke-width="2.2"/>
        <line x1="56.5" y1="74" x2="59.5" y2="74" stroke="#FDE047" stroke-width="2.2"/>
      `,
      headOverlay: hasHeadAcc
        ? ''
        : `<g>
            <path d="M27 27 Q39 6 66 15 L70 27 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
            <rect x="25" y="23" width="46" height="8" rx="4" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.3"/>
            <circle cx="71" cy="18" r="5.5" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/>
          </g>`,
    };
  }
  if (themeId === 'lunar-new-year') {
    return {
      torsoOverlay: `
        <!-- Golden Festive Knot Collar & Lucky Red Envelope (紅包) -->
        <path d="M34 59 Q48 65 62 59" fill="none" stroke="#F2B749" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="48" cy="64" r="3.6" fill="#C83E37" stroke="#F2B749" stroke-width="1.8"/>
        <g transform="translate(11, 78) rotate(-14)">
          <rect x="0" y="0" width="12" height="16" rx="2.5" fill="#C83E37" stroke="#3B2313" stroke-width="1.8"/>
          <path d="M0 4 L6 8 L12 4" fill="none" stroke="#F2B749" stroke-width="1.6"/>
          <circle cx="6" cy="9" r="2.2" fill="#F2B749"/>
        </g>
      `,
      headOverlay: hasHeadAcc
        ? ''
        : `<g>
            <path d="M30 26 Q36 13 48 13 Q60 13 66 26 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
            <rect x="28" y="23" width="40" height="5.5" rx="2.6" fill="#F2B749" stroke="#3B2313" stroke-width="2"/>
            <circle cx="48" cy="12" r="3.8" fill="#F2B749" stroke="#3B2313" stroke-width="1.8"/>
          </g>`,
    };
  }
  if (themeId === 'summer') {
    return {
      torsoOverlay: `
        <!-- Refreshing Tropical Hibiscus Pin -->
        <g transform="translate(36, 70)">
          <circle cx="0" cy="-3" r="3" fill="#FB7185" stroke="#3B2313" stroke-width="1.2"/>
          <circle cx="3" cy="1" r="3" fill="#FB7185" stroke="#3B2313" stroke-width="1.2"/>
          <circle cx="-3" cy="1" r="3" fill="#FB7185" stroke="#3B2313" stroke-width="1.2"/>
          <circle cx="0" cy="0" r="1.8" fill="#FDE047"/>
        </g>
      `,
      headOverlay: `
        ${
          hasGlasses
            ? ''
            : `<g>
                <rect x="34" y="36.5" width="12.5" height="8" rx="3.5" fill="#0F172A" stroke="#3B2313" stroke-width="2"/>
                <rect x="49.5" y="36.5" width="12.5" height="8" rx="3.5" fill="#0F172A" stroke="#3B2313" stroke-width="2"/>
                <line x1="46.5" y1="40" x2="49.5" y2="40" stroke="#3B2313" stroke-width="2.2"/>
                <line x1="36.5" y1="39" x2="40" y2="39" stroke="#38BDF8" stroke-width="1.4"/>
                <line x1="52" y1="39" x2="55.5" y2="39" stroke="#38BDF8" stroke-width="1.4"/>
              </g>`
        }
        ${
          hasHeadAcc
            ? ''
            : `<g>
                <ellipse cx="48" cy="24" rx="28" ry="6.5" fill="#FDE047" stroke="#3B2313" stroke-width="2.4"/>
                <path d="M31 23 Q34 11 48 11 Q62 11 65 23 Z" fill="#FACC15" stroke="#3B2313" stroke-width="2.4"/>
                <path d="M31 21 Q48 25 65 21" fill="none" stroke="#0284C7" stroke-width="3.6"/>
              </g>`
        }
      `,
    };
  }
  if (themeId === 'autumn') {
    return {
      torsoOverlay: `
        <!-- Warm Maple-Amber Autumn Scarf -->
        <path d="M32 58 Q48 66 64 58" fill="none" stroke="#D97706" stroke-width="7.5" stroke-linecap="round"/>
        <path d="M36 60 Q48 65 60 60" fill="none" stroke="#FEF3C7" stroke-width="2" stroke-dasharray="4 4"/>
        <path d="M39 61 L35 78" stroke="#EA580C" stroke-width="6" stroke-linecap="round"/>
      `,
      headOverlay: hasHeadAcc
        ? ''
        : `<g>
            <path d="M26 26 Q32 13 50 14 Q67 15 69 26 Q48 29 26 26 Z" fill="#9A3412" stroke="#3B2313" stroke-width="2.4"/>
            <line x1="48" y1="14" x2="50" y2="9" stroke="#3B2313" stroke-width="2.4"/>
          </g>`,
    };
  }
  return { torsoOverlay: '', headOverlay: '' };
}

export function renderPlayerAvatarSvg(
  config,
  { size = 104, facing = 'right', walking = false, showShadow = true, applySeasonalWear = true } = {}
) {
  const themeId = getActiveTheme().id;
  const seasonal = applySeasonalWear ? getSeasonalPlayerOverlay(config, themeId) : { torsoOverlay: '', headOverlay: '' };
  const height = Math.round(size * 1.25);
  const apronOpt = APRON_OPTIONS.find((a) => a.id === config.apron);
  const apronHex = apronOpt?.hex && apronOpt.hex !== 'transparent' ? apronOpt.hex : null;
  const isPanda = config.outfit === 'panda';
  const bodyFill = isPanda ? '#FFFDF7' : config.fabricColor;

  let outfitDetail = '';
  if (config.outfit === 'tshirt') {
    outfitDetail = '<path d="M38 59 Q48 67 58 59" fill="none" stroke="#FFFDF7" stroke-width="2.8" stroke-linecap="round"/>';
  } else if (config.outfit === 'tangzhuang') {
    outfitDetail = `<rect x="40" y="55" width="16" height="6" rx="2.5" fill="${bodyFill}" stroke="#3B2313" stroke-width="2.4"/><line x1="48" y1="61" x2="48" y2="91" stroke="#3B2313" stroke-width="2.4"/><line x1="42" y1="67" x2="54" y2="67" stroke="#F2B749" stroke-width="2.8" stroke-linecap="round"/><line x1="42" y1="75" x2="54" y2="75" stroke="#F2B749" stroke-width="2.8" stroke-linecap="round"/><line x1="42" y1="83" x2="54" y2="83" stroke="#F2B749" stroke-width="2.8" stroke-linecap="round"/>`;
  } else if (config.outfit === 'hanfu') {
    outfitDetail = '<path d="M35 59 L51 73 L61 59" fill="none" stroke="#FFFDF7" stroke-width="3.2" stroke-linecap="round"/><rect x="28" y="75" width="40" height="6" rx="2.5" fill="#F2B749" stroke="#3B2313" stroke-width="2.4"/>';
  } else if (config.outfit === 'kungfu') {
    outfitDetail = '<path d="M37 59 L48 69 L59 59" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.4"/><rect x="27" y="75" width="42" height="5.5" rx="2" fill="#3B2313"/><path d="M48 79 L42 89 M48 79 L54 89" stroke="#D93829" stroke-width="2.8" stroke-linecap="round"/>';
  } else if (config.outfit === 'panda') {
    outfitDetail = '<ellipse cx="48" cy="78" rx="13" ry="11" fill="#E6F4EE" stroke="#3B2313" stroke-width="2.2"/><path d="M30 59 Q48 65 66 59" fill="none" stroke="#2C221E" stroke-width="4.5" stroke-linecap="round"/><circle cx="48" cy="77" r="4.5" fill="#2C221E"/><circle cx="48" cy="77" r="1.6" fill="#FFFDF7"/>';
  } else {
    outfitDetail = '<polygon points="38,58 48,69 43,58" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/><polygon points="58,58 48,69 53,58" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/><line x1="48" y1="69" x2="48" y2="91" stroke="#3B2313" stroke-width="2.2"/>';
  }

  let hairSvg = '';
  if (config.hairStyle === 'short') {
    hairSvg = `<path d="M27 39 Q28 17 48 17 Q68 17 69 39 Q61 30 53 33 Q43 28 35 33 Z" fill="${config.hairColor}" stroke="#3B2313" stroke-width="2.8" stroke-linejoin="round"/>`;
  } else if (config.hairStyle === 'curly') {
    hairSvg = `<g fill="${config.hairColor}" stroke="#3B2313" stroke-width="2.6"><circle cx="30" cy="29" r="7.5"/><circle cx="39" cy="22" r="8"/><circle cx="49" cy="21" r="8.5"/><circle cx="59" cy="22" r="8"/><circle cx="66" cy="29" r="7.5"/><circle cx="27" cy="39" r="5.5"/><circle cx="69" cy="39" r="5.5"/></g>`;
  } else if (config.hairStyle === 'parted') {
    hairSvg = `<path d="M27 40 Q27 18 48 18 Q69 18 69 40 Q58 31 50 28 Q44 35 27 40 Z" fill="${config.hairColor}" stroke="#3B2313" stroke-width="2.8" stroke-linejoin="round"/>`;
  } else if (config.hairStyle === 'buzz') {
    hairSvg = `<path d="M30 34 Q34 19 48 19 Q62 19 66 34 Q48 28 30 34 Z" fill="${config.hairColor}" stroke="#3B2313" stroke-width="2.6" stroke-linejoin="round"/>`;
  } else if (config.hairStyle === 'spiky') {
    hairSvg = `<path d="M27 36 L25 23 L35 26 L38 12 L47 22 L54 11 L59 22 L68 17 L66 28 L72 33 Q58 27 48 29 Q37 27 27 36 Z" fill="${config.hairColor}" stroke="#3B2313" stroke-width="2.6" stroke-linejoin="round"/>`;
  } else {
    hairSvg = `<path d="M27 39 Q28 19 48 19 Q68 19 69 39 Q57 28 48 30 Q39 28 27 39 Z" fill="${config.hairColor}" stroke="#3B2313" stroke-width="2.8" stroke-linejoin="round"/>`;
  }

  let accBehindFaceSvg = '';
  let accSvg = '';
  if (config.accessory === 'glasses') {
    accSvg = '<circle cx="40.5" cy="40.5" r="6" fill="rgba(255,253,247,0.22)" stroke="#3B2313" stroke-width="2.4"/><circle cx="55.5" cy="40.5" r="6" fill="rgba(255,253,247,0.22)" stroke="#3B2313" stroke-width="2.4"/><line x1="46.5" y1="40.5" x2="49.5" y2="40.5" stroke="#3B2313" stroke-width="2.4"/>';
  } else if (config.accessory === 'melon_cap') {
    accSvg = '<path d="M29 27 Q34 13 48 13 Q62 13 67 27 Z" fill="#D93829" stroke="#3B2313" stroke-width="2.8"/><rect x="28" y="25" width="40" height="5" rx="2.5" fill="#3B2313"/><circle cx="48" cy="12" r="3.6" fill="#F2B749" stroke="#3B2313" stroke-width="2"/>';
  } else if (config.accessory === 'bamboo_hat') {
    // Chin-strap renders behind/under face so it frames the jaw and never crosses eyes/cheeks
    accBehindFaceSvg = '<path d="M29 29 Q26 53 48 61.5 Q70 53 67 29" fill="none" stroke="#D93829" stroke-width="2.4" stroke-linecap="round"/><circle cx="48" cy="61.5" r="2.2" fill="#D93829" stroke="#3B2313" stroke-width="1.2"/>';
    accSvg = '<path d="M14 27 L48 6 L82 27 Q48 33 14 27 Z" fill="#F2B749" stroke="#3B2313" stroke-width="2.8" stroke-linejoin="round"/>';
  } else if (config.accessory === 'hair_flower') {
    accSvg = '<g transform="translate(64,24)"><circle cx="0" cy="-5" r="4" fill="#F49AC1" stroke="#3B2313" stroke-width="1.8"/><circle cx="4.8" cy="-1.5" r="4" fill="#F49AC1" stroke="#3B2313" stroke-width="1.8"/><circle cx="3" cy="4.2" r="4" fill="#F49AC1" stroke="#3B2313" stroke-width="1.8"/><circle cx="-3" cy="4.2" r="4" fill="#F49AC1" stroke="#3B2313" stroke-width="1.8"/><circle cx="-4.8" cy="-1.5" r="4" fill="#F49AC1" stroke="#3B2313" stroke-width="1.8"/><circle cx="0" cy="0" r="3" fill="#F2B749" stroke="#3B2313" stroke-width="1.8"/></g>';
  } else if (config.accessory === 'paper_fan') {
    accSvg = '<g transform="translate(79,80) rotate(20)"><path d="M0 12 L-14 -7 A17 17 0 0 1 14 -7 Z" fill="#FEF3C7" stroke="#3B2313" stroke-width="2.4"/><line x1="0" y1="12" x2="0" y2="-9" stroke="#D93829" stroke-width="1.8"/></g>';
  }

  const transformStyle = `${facing === 'left' ? 'transform:scaleX(-1);' : ''}`;
  const bodyCls = walking ? '' : 'animate-idle-breath';

  return `
    <svg width="${size}" height="${height}" viewBox="0 0 96 120" data-avatar-svg="true" style="overflow:visible;flex-shrink:0;${transformStyle}">
      ${showShadow ? '<ellipse data-limb="shadow" cx="48" cy="114" rx="24" ry="5" fill="rgba(59,35,19,0.24)"/>' : ''}
      <g data-limb="leg-l">
        <rect x="33.5" y="88" width="11" height="20" rx="5" fill="#475569" stroke="#3B2313" stroke-width="2.6"/>
        <rect x="32" y="103" width="14" height="9" rx="4.5" fill="#3B2313"/>
      </g>
      <g data-limb="leg-r">
        <rect x="51.5" y="88" width="11" height="20" rx="5" fill="#475569" stroke="#3B2313" stroke-width="2.6"/>
        <rect x="50" y="103" width="14" height="9" rx="4.5" fill="#3B2313"/>
      </g>
      <g data-limb="body" class="${bodyCls}">
        ${config.hairStyle === 'bun' ? `<circle cx="48" cy="18" r="10" fill="${config.hairColor}" stroke="#3B2313" stroke-width="2.8"/>` : ''}
        <g data-limb="arm-l">
          <path d="M28 65 Q17 73 20 83" fill="none" stroke="#3B2313" stroke-width="9.5" stroke-linecap="round"/>
          <path d="M28 65 Q17 73 20 83" fill="none" stroke="${isPanda ? '#2C221E' : bodyFill}" stroke-width="4.8" stroke-linecap="round"/>
          <circle cx="19" cy="84" r="5" fill="${config.skinColor}" stroke="#3B2313" stroke-width="2.5"/>
        </g>
        <g data-limb="arm-r">
          <path d="M68 65 Q79 73 76 83" fill="none" stroke="#3B2313" stroke-width="9.5" stroke-linecap="round"/>
          <path d="M68 65 Q79 73 76 83" fill="none" stroke="${isPanda ? '#2C221E' : bodyFill}" stroke-width="4.8" stroke-linecap="round"/>
          <circle cx="77" cy="84" r="5" fill="${config.skinColor}" stroke="#3B2313" stroke-width="2.5"/>
        </g>
        ${
          config.outfit === 'hanfu'
            ? `<path d="M27 59 L69 59 L75 96 Q48 101 21 96 Z" fill="${bodyFill}" stroke="#3B2313" stroke-width="2.8" stroke-linejoin="round"/>`
            : `<path d="M27 59 Q48 55 69 59 L71 92 Q48 96 25 92 Z" fill="${bodyFill}" stroke="#3B2313" stroke-width="2.8" stroke-linejoin="round"/>`
        }
        ${outfitDetail}
        ${
          apronHex
            ? `<path d="M32 64 L64 64 L67 93 Q48 97 29 93 Z" fill="${apronHex}" stroke="#3B2313" stroke-width="2.5"/><line x1="36" y1="58" x2="36" y2="64" stroke="#3B2313" stroke-width="2.4"/><line x1="60" y1="58" x2="60" y2="64" stroke="#3B2313" stroke-width="2.4"/><rect x="40" y="74" width="16" height="11" rx="3" fill="#FFFDF7" stroke="#3B2313" stroke-width="2"/>`
            : ''
        }
        ${seasonal.torsoOverlay}
        ${accBehindFaceSvg}
        <circle cx="27" cy="41" r="4.4" fill="${config.skinColor}" stroke="#3B2313" stroke-width="2.5"/>
        <circle cx="69" cy="41" r="4.4" fill="${config.skinColor}" stroke="#3B2313" stroke-width="2.5"/>
        <circle cx="48" cy="40" r="20" fill="${config.skinColor}" stroke="#3B2313" stroke-width="2.8"/>
        <ellipse cx="35" cy="46" rx="4.2" ry="2.5" fill="#F49AC1" opacity="${config.gender === 'female' ? 0.82 : 0.5}"/>
        <ellipse cx="61" cy="46" rx="4.2" ry="2.5" fill="#F49AC1" opacity="${config.gender === 'female' ? 0.82 : 0.5}"/>
        <circle cx="40.5" cy="40" r="2.9" fill="#3B2313"/>
        <circle cx="41.7" cy="38.8" r="1.1" fill="#FFFDF7"/>
        <circle cx="55.5" cy="40" r="2.9" fill="#3B2313"/>
        <circle cx="56.7" cy="38.8" r="1.1" fill="#FFFDF7"/>
        <path d="M42.5 48 Q48 52.5 53.5 48" fill="none" stroke="#3B2313" stroke-width="2.5" stroke-linecap="round"/>
        ${hairSvg}
        ${accSvg}
        ${seasonal.headOverlay}
      </g>
    </svg>
  `;
}

export function renderFullBodyPersonSvg(
  person = {},
  { size = 104, walking = false, facing = 'right' } = {}
) {
  const themeId = getActiveTheme().id;
  const seed = getSeedIndex(person);
  const height = Math.round(size * 1.25);
  const skin = person.skinColor || '#F6D5B8';
  const hair = person.hairColor || '#3B2313';
  const flip = facing === 'left' ? 'transform:scaleX(-1);' : '';
  const bobCls = walking ? 'npc-walk-bob' : 'animate-idle-breath';
  const legLCls = walking ? 'npc-leg-l' : '';
  const legRCls = walking ? 'npc-leg-r' : '';

  // Seasonal wardrobe palette, outfit details & hats for every neighbor/customer!
  let shirt = person.shirtColor || '#1B7A56';
  let pants = person.pantsColor || '#475569';
  let sleeveFill = shirt;
  let isShorts = false;
  let seasonalTorsoDetail = '<path d="M39 59 L48 68 L57 59" fill="none" stroke="#FFFDF7" stroke-width="2.5" stroke-linecap="round"/>';
  let seasonalHeadgear = '';
  let seasonalHandProp = '';

  if (themeId === 'christmas') {
    const winterCoats = ['#C83E37', '#1B7A56', '#1D4ED8', '#991B1B', '#0F766E'];
    const scarfColors = ['#FDE047', '#C83E37', '#38BDF8', '#16A34A', '#F97316'];
    shirt = winterCoats[seed % winterCoats.length];
    sleeveFill = shirt;
    pants = '#1E293B';
    const sc = scarfColors[(seed + 1) % scarfColors.length];
    seasonalTorsoDetail = `
      <!-- Puffy Winter Coat Fur Trim & Knit Scarf -->
      <line x1="48" y1="62" x2="48" y2="91" stroke="#3B2313" stroke-width="2.2"/>
      <circle cx="48" cy="72" r="2.2" fill="#FFFDF7"/>
      <circle cx="48" cy="82" r="2.2" fill="#FFFDF7"/>
      <path d="M27 88 Q48 93 69 88 L70 93 Q48 97 26 93 Z" fill="#FFFDF7" stroke="#3B2313" stroke-width="2"/>
      <path d="M32 58 Q48 66 64 58" fill="none" stroke="${sc}" stroke-width="7.5" stroke-linecap="round"/>
      <path d="M53 60 L57 77" stroke="${sc}" stroke-width="6" stroke-linecap="round"/>
    `;
    seasonalHeadgear =
      seed % 2 === 0
        ? `<g>
            <path d="M28 26 Q40 7 65 16 L68 26 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.4"/>
            <rect x="26" y="23" width="44" height="7.5" rx="3.8" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/>
            <circle cx="69" cy="18" r="5" fill="#FFFDF7" stroke="#3B2313" stroke-width="2"/>
          </g>`
        : `<g>
            <path d="M29 27 Q34 11 48 11 Q62 11 67 27 Z" fill="${sc}" stroke="#3B2313" stroke-width="2.4"/>
            <rect x="27" y="23" width="42" height="6.5" rx="3.2" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/>
            <circle cx="48" cy="9" r="5.5" fill="#FFFDF7" stroke="#3B2313" stroke-width="2"/>
          </g>`;
  } else if (themeId === 'lunar-new-year') {
    const lunarSilks = ['#C83E37', '#B91C1C', '#D97706', '#15803D', '#BE123C'];
    shirt = lunarSilks[seed % lunarSilks.length];
    sleeveFill = shirt;
    pants = '#3B2313';
    seasonalTorsoDetail = `
      <!-- Traditional Tangzhuang (唐裝) Mandarin Collar & Gold Frog Buttons -->
      <rect x="41" y="55" width="14" height="6" rx="2.5" fill="${shirt}" stroke="#3B2313" stroke-width="2.2"/>
      <line x1="48" y1="61" x2="48" y2="92" stroke="#3B2313" stroke-width="2.2"/>
      <line x1="42" y1="68" x2="54" y2="68" stroke="#FDE047" stroke-width="2.6"/>
      <line x1="42" y1="76" x2="54" y2="76" stroke="#FDE047" stroke-width="2.6"/>
      <line x1="42" y1="84" x2="54" y2="84" stroke="#FDE047" stroke-width="2.6"/>
      <path d="M27 89 Q48 94 69 89" fill="none" stroke="#FDE047" stroke-width="2.8"/>
    `;
    seasonalHeadgear =
      seed % 2 === 0
        ? `<g>
            <path d="M30 26 Q36 13 48 13 Q60 13 66 26 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.4"/>
            <rect x="28" y="23" width="40" height="5.5" rx="2.6" fill="#FDE047" stroke="#3B2313" stroke-width="2"/>
            <circle cx="48" cy="12" r="3.6" fill="#FDE047" stroke="#3B2313" stroke-width="1.8"/>
          </g>`
        : `<g transform="translate(64, 24)">
            <circle cx="0" cy="-4.5" r="3.8" fill="#FB7185" stroke="#3B2313" stroke-width="1.6"/>
            <circle cx="4.5" cy="0" r="3.8" fill="#FB7185" stroke="#3B2313" stroke-width="1.6"/>
            <circle cx="-4.5" cy="0" r="3.8" fill="#FB7185" stroke="#3B2313" stroke-width="1.6"/>
            <circle cx="0" cy="4.5" r="3.8" fill="#FB7185" stroke="#3B2313" stroke-width="1.6"/>
            <circle cx="0" cy="0" r="2.6" fill="#FDE047"/>
          </g>`;
    seasonalHandProp = `
      <g transform="translate(70, 77) rotate(12)">
        <rect x="0" y="0" width="11" height="15" rx="2" fill="#DC2626" stroke="#3B2313" stroke-width="1.8"/>
        <circle cx="5.5" cy="7.5" r="2.4" fill="#FDE047"/>
      </g>
    `;
  } else if (themeId === 'summer') {
    const summerTops = ['#0EA5E9', '#F59E0B', '#10B981', '#FB7185', '#38BDF8'];
    const summerShorts = ['#1E3A8A', '#78350F', '#0F766E', '#475569', '#9A3412'];
    shirt = summerTops[seed % summerTops.length];
    sleeveFill = skin; // Short-sleeve cool summer arms!
    pants = summerShorts[seed % summerShorts.length];
    isShorts = true;
    seasonalTorsoDetail = `
      <!-- Breezy Summer Hawaiian Stripes & Collar -->
      <path d="M38 58 L48 67 L58 58" fill="#FFFDF7" stroke="#3B2313" stroke-width="2"/>
      <line x1="30" y1="73" x2="66" y2="73" stroke="rgba(255,253,247,0.75)" stroke-width="3.2"/>
      <line x1="29" y1="82" x2="67" y2="82" stroke="rgba(255,253,247,0.75)" stroke-width="3.2"/>
      <circle cx="38" cy="78" r="2.8" fill="#FDE047"/>
      <circle cx="58" cy="70" r="2.8" fill="#FDE047"/>
    `;
    seasonalHeadgear =
      seed % 2 === 0
        ? `<g>
            <ellipse cx="48" cy="24" rx="27" ry="6" fill="#FDE047" stroke="#3B2313" stroke-width="2.3"/>
            <path d="M32 23 Q36 12 48 12 Q60 12 64 23 Z" fill="#FACC15" stroke="#3B2313" stroke-width="2.3"/>
            <path d="M32 21 Q48 25 64 21" fill="none" stroke="#EF4444" stroke-width="3.4"/>
          </g>`
        : `<g>
            <rect x="34.5" y="36.5" width="12" height="7.5" rx="3" fill="#0F172A" stroke="#3B2313" stroke-width="2"/>
            <rect x="49.5" y="36.5" width="12" height="7.5" rx="3" fill="#0F172A" stroke="#3B2313" stroke-width="2"/>
            <line x1="46.5" y1="40" x2="49.5" y2="40" stroke="#3B2313" stroke-width="2"/>
          </g>`;
    seasonalHandProp = `
      <g transform="translate(75, 81) rotate(18)">
        <path d="M0 10 L-11 -6 A14 14 0 0 1 11 -6 Z" fill="#FEF3C7" stroke="#3B2313" stroke-width="2"/>
        <line x1="0" y1="10" x2="0" y2="-7" stroke="#0EA5E9" stroke-width="1.6"/>
      </g>
    `;
  } else if (themeId === 'autumn') {
    const autumnCardigans = ['#C2410C', '#B45309', '#9A3412', '#4D7C0F', '#92400E'];
    shirt = autumnCardigans[seed % autumnCardigans.length];
    sleeveFill = shirt;
    pants = '#44403C';
    seasonalTorsoDetail = `
      <!-- Cozy Autumn Cardigan Vest over Cream Shirt & Maple Scarf -->
      <polygon points="37,58 48,76 59,58" fill="#FFFDF7" stroke="#3B2313" stroke-width="2"/>
      <line x1="48" y1="76" x2="48" y2="92" stroke="#3B2313" stroke-width="2"/>
      <circle cx="48" cy="81" r="2" fill="#FDE68A"/>
      <circle cx="48" cy="88" r="2" fill="#FDE68A"/>
      <path d="M33 58 Q48 65 63 58" fill="none" stroke="#F59E0B" stroke-width="6" stroke-linecap="round"/>
      <path d="M38 61 L35 76" stroke="#F59E0B" stroke-width="5" stroke-linecap="round"/>
    `;
    seasonalHeadgear = `<g>
      <path d="M27 26 Q33 13 50 14 Q66 15 68 26 Q48 29 27 26 Z" fill="${seed % 2 === 0 ? '#7C2D12' : '#B45309'}" stroke="#3B2313" stroke-width="2.3"/>
      <line x1="48" y1="14" x2="50" y2="9" stroke="#3B2313" stroke-width="2.2"/>
    </g>`;
  }

  let hairPath = `<path d="M28 38 Q29 19 48 19 Q67 19 68 38 Q58 29 48 31 Q38 29 28 38 Z" fill="${hair}" stroke="#3B2313" stroke-width="2.6"/>`;
  if (person.hairStyle === 'bun') {
    hairPath = `<circle cx="48" cy="17" r="8.5" fill="${hair}" stroke="#3B2313" stroke-width="2.5"/><path d="M28 40 Q29 20 48 20 Q67 20 68 40 Q56 30 48 31 Q40 30 28 40 Z" fill="${hair}" stroke="#3B2313" stroke-width="2.6"/>`;
  } else if (person.hairStyle === 'bob') {
    hairPath = `<path d="M26 48 Q26 19 48 19 Q70 19 70 48 Q64 38 56 32 Q46 28 38 33 Q30 39 26 48 Z" fill="${hair}" stroke="#3B2313" stroke-width="2.6"/>`;
  }

  let accSvg = '';
  if (person.accessory === 'glasses' && !(themeId === 'summer' && seed % 2 !== 0)) {
    accSvg = '<circle cx="41" cy="40" r="5.5" fill="rgba(255,253,247,0.2)" stroke="#3B2313" stroke-width="2.2"/><circle cx="55" cy="40" r="5.5" fill="rgba(255,253,247,0.2)" stroke="#3B2313" stroke-width="2.2"/><line x1="46.5" y1="40" x2="49.5" y2="40" stroke="#3B2313" stroke-width="2.2"/>';
  } else if (person.accessory === 'hat' && !seasonalHeadgear) {
    accSvg = '<path d="M22 28 Q48 11 74 28 Z" fill="#F2B749" stroke="#3B2313" stroke-width="2.5"/><rect x="20" y="26" width="56" height="5" rx="2.5" fill="#3B2313"/>';
  } else if (person.accessory === 'ribbon' && !seasonalHeadgear) {
    accSvg = '<circle cx="64" cy="24" r="5.5" fill="#F472B6" stroke="#3B2313" stroke-width="2.2"/><circle cx="64" cy="24" r="2" fill="#FDE68A"/>';
  } else if (person.accessory === 'scarf' && themeId === 'classic-sunset') {
    accSvg = '<path d="M32 58 Q48 66 64 58" fill="none" stroke="#D93829" stroke-width="7" stroke-linecap="round"/><path d="M53 60 L57 76" stroke="#D93829" stroke-width="5.5" stroke-linecap="round"/>';
  }

  return `
    <svg width="${size}" height="${height}" viewBox="0 0 96 120" style="overflow:visible;flex-shrink:0;${flip}">
      <ellipse cx="48" cy="114" rx="22" ry="4.8" fill="rgba(59,35,19,0.22)"/>
      <g class="${legLCls}">
        ${
          isShorts
            ? `<rect x="34" y="88" width="10.5" height="11" rx="4" fill="${pants}" stroke="#3B2313" stroke-width="2.4"/>
               <rect x="35.5" y="98" width="7.5" height="8" rx="3" fill="${skin}" stroke="#3B2313" stroke-width="2"/>`
            : `<rect x="34" y="88" width="10.5" height="20" rx="5" fill="${pants}" stroke="#3B2313" stroke-width="2.5"/>`
        }
        <rect x="32.5" y="103" width="13.5" height="8.5" rx="4" fill="${isShorts ? '#0EA5E9' : '#3B2313'}"/>
      </g>
      <g class="${legRCls}">
        ${
          isShorts
            ? `<rect x="51.5" y="88" width="10.5" height="11" rx="4" fill="${pants}" stroke="#3B2313" stroke-width="2.4"/>
               <rect x="53" y="98" width="7.5" height="8" rx="3" fill="${skin}" stroke="#3B2313" stroke-width="2"/>`
            : `<rect x="51.5" y="88" width="10.5" height="20" rx="5" fill="${pants}" stroke="#3B2313" stroke-width="2.5"/>`
        }
        <rect x="50" y="103" width="13.5" height="8.5" rx="4" fill="${isShorts ? '#0EA5E9' : '#3B2313'}"/>
      </g>
      <g class="${bobCls}">
        <path d="M29 65 Q19 74 22 83" fill="none" stroke="#3B2313" stroke-width="9" stroke-linecap="round"/>
        <path d="M29 65 Q19 74 22 83" fill="none" stroke="${sleeveFill}" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="21" cy="84" r="4.6" fill="${skin}" stroke="#3B2313" stroke-width="2.2"/>
        <path d="M67 65 Q77 74 74 83" fill="none" stroke="#3B2313" stroke-width="9" stroke-linecap="round"/>
        <path d="M67 65 Q77 74 74 83" fill="none" stroke="${sleeveFill}" stroke-width="4.5" stroke-linecap="round"/>
        <circle cx="75" cy="84" r="4.6" fill="${skin}" stroke="#3B2313" stroke-width="2.2"/>
        <path d="M28 59 Q48 56 68 59 L70 92 Q48 96 26 92 Z" fill="${shirt}" stroke="#3B2313" stroke-width="2.7"/>
        ${seasonalTorsoDetail}
        ${person.accessory === 'apron' ? '<path d="M33 64 L63 64 L65 92 Q48 96 31 92 Z" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.3"/>' : ''}
        ${seasonalHandProp}
        <circle cx="28" cy="41" r="4.2" fill="${skin}" stroke="#3B2313" stroke-width="2.3"/>
        <circle cx="68" cy="41" r="4.2" fill="${skin}" stroke="#3B2313" stroke-width="2.3"/>
        <circle cx="48" cy="40" r="19" fill="${skin}" stroke="#3B2313" stroke-width="2.7"/>
        <ellipse cx="36" cy="45.5" rx="3.8" ry="2.2" fill="#F49AC1" opacity="0.65"/>
        <ellipse cx="60" cy="45.5" rx="3.8" ry="2.2" fill="#F49AC1" opacity="0.65"/>
        <circle cx="41" cy="40" r="2.7" fill="#3B2313"/>
        <circle cx="42" cy="38.9" r="1" fill="#FFFDF7"/>
        <circle cx="55" cy="40" r="2.7" fill="#3B2313"/>
        <circle cx="56" cy="38.9" r="1" fill="#FFFDF7"/>
        <path d="M43 47.5 Q48 51.5 53 47.5" fill="none" stroke="#3B2313" stroke-width="2.4" stroke-linecap="round"/>
        ${hairPath}
        ${accSvg}
        ${seasonalHeadgear}
      </g>
    </svg>
  `;
}

export function renderCustomerSvg(person, size = 72) {
  const themeId = getActiveTheme().id;
  const shirt =
    themeId === 'christmas'
      ? '#C83E37'
      : themeId === 'lunar-new-year'
        ? '#B91C1C'
        : themeId === 'summer'
          ? '#0EA5E9'
          : themeId === 'autumn'
            ? '#C2410C'
            : person.shirtColor;
  let acc = '';
  if (person.accessory === 'glasses') {
    acc = '<circle cx="33" cy="35" r="5" fill="none" stroke="#3B2313" stroke-width="1.8"/><circle cx="47" cy="35" r="5" fill="none" stroke="#3B2313" stroke-width="1.8"/><line x1="38" y1="35" x2="42" y2="35" stroke="#3B2313" stroke-width="1.8"/>';
  } else if (themeId === 'christmas') {
    acc = '<path d="M22 22 Q34 5 55 13 L58 22 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2"/><rect x="20" y="19" width="40" height="6" rx="3" fill="#FFFDF7" stroke="#3B2313" stroke-width="1.8"/>';
  } else if (themeId === 'lunar-new-year') {
    acc = '<path d="M24 22 Q40 8 56 22 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2"/><rect x="22" y="20" width="36" height="4.5" rx="2" fill="#FDE047" stroke="#3B2313" stroke-width="1.6"/>';
  } else if (themeId === 'summer') {
    acc = '<ellipse cx="40" cy="20" rx="24" ry="5" fill="#FDE047" stroke="#3B2313" stroke-width="2"/><path d="M26 20 Q40 9 54 20 Z" fill="#FACC15" stroke="#3B2313" stroke-width="2"/>';
  } else if (themeId === 'autumn') {
    acc = '<path d="M22 22 Q29 10 42 11 Q56 12 58 22 Z" fill="#9A3412" stroke="#3B2313" stroke-width="2"/>';
  } else if (person.accessory === 'hat') {
    acc = '<path d="M20 22 Q40 8 60 22 Z" fill="#F2B749" stroke="#3B2313" stroke-width="2"/><rect x="18" y="21" width="44" height="4" rx="2" fill="#3B2313"/>';
  } else if (person.accessory === 'ribbon') {
    acc = '<circle cx="53" cy="21" r="4.5" fill="#F472B6" stroke="#3B2313" stroke-width="1.8"/>';
  }

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 80 80" style="flex-shrink:0;">
      <circle cx="40" cy="40" r="37" fill="#FAF3E0" stroke="#3B2313" stroke-width="2.8"/>
      <path d="M16 70 Q18 52 40 52 Q62 52 64 70 Z" fill="${shirt}" stroke="#3B2313" stroke-width="2.5"/>
      ${themeId === 'christmas' ? '<path d="M24 54 Q40 61 56 54" fill="none" stroke="#FDE047" stroke-width="5" stroke-linecap="round"/>' : ''}
      ${themeId === 'lunar-new-year' ? '<line x1="40" y1="53" x2="40" y2="70" stroke="#3B2313" stroke-width="1.8"/><line x1="35" y1="59" x2="45" y2="59" stroke="#FDE047" stroke-width="2.2"/><line x1="35" y1="65" x2="45" y2="65" stroke="#FDE047" stroke-width="2.2"/>' : ''}
      ${person.accessory === 'apron' ? '<path d="M27 54 L53 54 L55 70 L25 70 Z" fill="#FFFDF7" stroke="#3B2313" stroke-width="1.8"/>' : ''}
      <circle cx="40" cy="31" r="19" fill="${person.hairColor}" stroke="#3B2313" stroke-width="2.2"/>
      <circle cx="40" cy="35" r="15" fill="${person.skinColor}" stroke="#3B2313" stroke-width="2.3"/>
      <circle cx="33.5" cy="35" r="2" fill="#3B2313"/>
      <circle cx="46.5" cy="35" r="2" fill="#3B2313"/>
      <path d="M35 41 Q40 45 45 41" fill="none" stroke="#3B2313" stroke-width="2" stroke-linecap="round"/>
      ${acc}
    </svg>
  `;
}

export function renderStorefrontFacadeSvg(shopName, unlockedLuckyCharms = []) {
  const theme = getActiveTheme();
  const hasCharm = unlockedLuckyCharms.includes(theme.id);
  const charmInfo = SEASONAL_LUCKY_CHARMS[theme.id];

  // Seasonal porch prop (Christmas pine tree vs Lunar couplets vs Sunset bench)
  let seasonalPropSvg = '';
  if (theme.shopDecor?.prop === 'pine-tree') {
    seasonalPropSvg = `
      <g transform="translate(18, 66)">
        <rect x="6" y="42" width="6" height="9" fill="#5C3A21" stroke="#3B2313" stroke-width="1.4"/>
        <polygon points="9,8 22,26 -4,26" fill="#1B7A56" stroke="#3B2313" stroke-width="1.6"/>
        <polygon points="9,18 24,35 -6,35" fill="#1B7A56" stroke="#3B2313" stroke-width="1.6"/>
        <polygon points="9,26 26,44 -8,44" fill="#15803D" stroke="#3B2313" stroke-width="1.6"/>
        <circle cx="9" cy="6" r="3" fill="#FACC15" stroke="#3B2313" stroke-width="1.2"/>
        <circle cx="6" cy="24" r="2" fill="#D93829"/>
        <circle cx="13" cy="31" r="2" fill="#F2B749"/>
        <circle cx="4" cy="39" r="2" fill="#38BDF8"/>
      </g>
    `;
  } else if (theme.shopDecor?.couplets) {
    seasonalPropSvg = `
      <g>
        <rect x="8" y="34" width="11" height="46" rx="2" fill="#D93829" stroke="#3B2313" stroke-width="1.4"/>
        <rect x="221" y="34" width="11" height="46" rx="2" fill="#D93829" stroke="#3B2313" stroke-width="1.4"/>
        <text x="13.5" y="48" text-anchor="middle" font-size="8" font-weight="900" fill="#FDE68A">招</text>
        <text x="13.5" y="59" text-anchor="middle" font-size="8" font-weight="900" fill="#FDE68A">財</text>
        <text x="13.5" y="70" text-anchor="middle" font-size="8" font-weight="900" fill="#FDE68A">寶</text>
        <text x="226.5" y="48" text-anchor="middle" font-size="8" font-weight="900" fill="#FDE68A">福</text>
        <text x="226.5" y="59" text-anchor="middle" font-size="8" font-weight="900" fill="#FDE68A">滿</text>
        <text x="226.5" y="70" text-anchor="middle" font-size="8" font-weight="900" fill="#FDE68A">門</text>
      </g>
    `;
  }

  return `
    <svg viewBox="0 0 240 128" style="width:100%;border-radius:12px;border:2px solid #3B2313;background:#5C3A21;display:block;margin-bottom:8px;">
      <defs>
        <radialGradient id="facadeGlow" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stop-color="#FFF7D6"/>
          <stop offset="55%" stop-color="#FFE49E"/>
          <stop offset="100%" stop-color="#D99B58"/>
        </radialGradient>
      </defs>
      <rect x="0" y="22" width="240" height="106" fill="url(#facadeGlow)"/>
      <rect x="22" y="42" width="196" height="4" fill="#5C3A21" stroke="#3B2313" stroke-width="1.2"/>
      <rect x="22" y="66" width="196" height="4" fill="#5C3A21" stroke="#3B2313" stroke-width="1.2"/>
      <rect x="30" y="28" width="12" height="14" rx="2" fill="#FDE68A" stroke="#3B2313" stroke-width="1.4"/>
      <rect x="46" y="29" width="12" height="13" rx="2" fill="#FCA5A5" stroke="#3B2313" stroke-width="1.4"/>
      <rect x="62" y="28" width="12" height="14" rx="2" fill="#A7F3D0" stroke="#3B2313" stroke-width="1.4"/>
      <rect x="166" y="29" width="14" height="13" rx="2" fill="#BFDBFE" stroke="#3B2313" stroke-width="1.4"/>
      <rect x="184" y="28" width="12" height="14" rx="2" fill="#FDBA74" stroke="#3B2313" stroke-width="1.4"/>
      <rect x="200" y="29" width="12" height="13" rx="2" fill="#E9D5FF" stroke="#3B2313" stroke-width="1.4"/>
      <line x1="120" y1="22" x2="120" y2="33" stroke="#3B2313" stroke-width="1.8"/>
      <path d="M108 38 Q120 29 132 38 Z" fill="var(--roof-base)" stroke="#3B2313" stroke-width="1.6"/>
      <circle cx="120" cy="40" r="3" fill="#FFFDF7"/>
      <rect x="4" y="22" width="12" height="106" fill="#5C3A21" stroke="#3B2313" stroke-width="1.8"/>
      <rect x="224" y="22" width="12" height="106" fill="#5C3A21" stroke="#3B2313" stroke-width="1.8"/>
      <rect x="16" y="92" width="208" height="36" fill="#8B5B38" stroke="#3B2313" stroke-width="1.8"/>
      <rect x="24" y="88" width="54" height="24" rx="2" fill="#B8804C" stroke="#3B2313" stroke-width="1.6"/>
      <ellipse cx="36" cy="85" rx="6.5" ry="9" fill="#F2B749" stroke="#3B2313" stroke-width="1.4"/>
      <ellipse cx="50" cy="87" rx="7" ry="5.5" fill="#F97316" stroke="#3B2313" stroke-width="1.4"/>
      <ellipse cx="64" cy="86" rx="6.5" ry="5" fill="#FACC15" stroke="#3B2313" stroke-width="1.4"/>
      <rect x="88" y="88" width="64" height="24" rx="2" fill="#B8804C" stroke="#3B2313" stroke-width="1.6"/>
      <path d="M97 89 Q101 78 107 89 Z" fill="#D93829" stroke="#3B2313" stroke-width="1.4"/>
      <path d="M109 89 Q113 78 119 89 Z" fill="#DC2626" stroke="#3B2313" stroke-width="1.4"/>
      <path d="M126 88 Q136 79 146 86" fill="none" stroke="#FACC15" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="162" y="88" width="56" height="24" rx="2" fill="#B8804C" stroke="#3B2313" stroke-width="1.6"/>
      <circle cx="174" cy="86" r="5.5" fill="#FB923C" stroke="#3B2313" stroke-width="1.4"/>
      <circle cx="187" cy="85" r="5.5" fill="#F97316" stroke="#3B2313" stroke-width="1.4"/>
      <circle cx="201" cy="86" r="5.5" fill="#F2B749" stroke="#3B2313" stroke-width="1.4"/>
      ${seasonalPropSvg}
      ${
        hasCharm && charmInfo
          ? `<g transform="translate(204, 72)"><circle cx="0" cy="0" r="12" fill="#FDE68A" stroke="#3B2313" stroke-width="2"/><text x="0" y="4" text-anchor="middle" font-size="12">${charmInfo.emoji}</text></g>`
          : ''
      }
      <path d="M0 4 Q120 0 240 4 L236 22 Q120 19 4 22 Z" fill="var(--roof-base)" stroke="#3B2313" stroke-width="2"/>
      <rect x="68" y="16" width="104" height="20" rx="4" fill="#5C3A21" stroke="#3B2313" stroke-width="2"/>
      <text x="120" y="30" text-anchor="middle" font-size="12" font-weight="900" fill="#FBF2DC" font-family="Noto Serif TC, serif">${escapeHtml(shopName.slice(0, 7))}</text>
      <circle cx="26" cy="36" r="7.5" fill="#D93829" stroke="#3B2313" stroke-width="1.6"/>
      <circle cx="214" cy="36" r="7.5" fill="#D93829" stroke="#3B2313" stroke-width="1.6"/>
    </svg>
  `;
}

export function renderAtmosphereOverlayHtml(dayPhase = 'morning') {
  const theme = getActiveTheme();
  const colors = theme.lights?.colors || ['#D93829', '#F2B749'];
  const pColors = theme.particles?.colors || ['#FFFFFF'];
  const pCount = theme.particles?.count || 22;
  const pKind = theme.particles?.kind || 'snow';
  const isDust = pKind === 'sunset-dust';
  const isFireflies = pKind === 'fireflies';
  const isMaple = pKind === 'maple-leaves';
  const isPetalsCoins = pKind === 'petals-coins';
  const isBulbs = theme.lights?.kind === 'bulbs';
  const isNight = dayPhase === 'night';
  const isSunset = dayPhase === 'sunset';
  const isLit = isNight || isSunset;

  const lightItems = Array.from({ length: 13 })
    .map((_, i) => {
      const x = 48 + i * 92;
      const y = 18 + Math.sin(i * 0.85) * 6;
      const c = colors[i % colors.length];
      if (isBulbs) {
        return `
          <g class="animate-lantern-sway" style="animation-delay:${i * 0.22}s;filter:var(--lantern-glow);">
            <circle class="${isLit ? 'animate-lantern-pulse' : ''}" cx="${x}" cy="${y + 12}" r="${isNight ? 34 : isSunset ? 24 : 15}" fill="#FFE082" opacity="${isNight ? 0.48 : isSunset ? 0.32 : 0.16}"/>
            <circle cx="${x}" cy="${y + 12}" r="${isNight ? 18 : 12}" fill="${c}" opacity="${isNight ? 0.55 : 0.26}"/>
            <rect x="${x - 3}" y="${y + 1}" width="6" height="5" rx="1" fill="#3B2313"/>
            <circle cx="${x}" cy="${y + 12}" r="7.5" fill="${isNight ? '#FFF8DC' : c}" stroke="${c}" stroke-width="${isNight ? 2.6 : 1.8}"/>
            <circle cx="${x}" cy="${y + 12}" r="7.8" fill="none" stroke="#3B2313" stroke-width="1.6"/>
            <circle cx="${x - 2}" cy="${y + 9.5}" r="2.2" fill="#FFFFFF" opacity="0.95"/>
          </g>
        `;
      }
      return `
        <g class="animate-lantern-sway" style="animation-delay:${i * 0.25}s;filter:var(--lantern-glow);">
          <circle class="${isLit ? 'animate-lantern-pulse' : ''}" cx="${x}" cy="${y + 20}" r="${isNight ? 42 : isSunset ? 30 : 20}" fill="#FFD56B" opacity="${isNight ? 0.52 : isSunset ? 0.34 : 0.18}"/>
          <line x1="${x}" y1="${y - 2}" x2="${x}" y2="${y + 8}" stroke="#3B2313" stroke-width="1.8"/>
          <rect x="${x - 5}" y="${y + 7}" width="10" height="3.5" rx="1" fill="#F2B749" stroke="#3B2313" stroke-width="1.4"/>
          <ellipse cx="${x}" cy="${y + 20}" rx="10.5" ry="11.5" fill="${c}" stroke="#3B2313" stroke-width="2"/>
          ${isLit ? `<ellipse cx="${x}" cy="${y + 20}" rx="6.5" ry="7.5" fill="#FFF3B0" opacity="${isNight ? 0.85 : 0.55}"/>` : ''}
          <rect x="${x - 4.5}" y="${y + 30}" width="9" height="3" rx="1" fill="#F2B749" stroke="#3B2313" stroke-width="1.3"/>
          <line x1="${x}" y1="${y + 33}" x2="${x}" y2="${y + 41}" stroke="#D93829" stroke-width="2"/>
        </g>
      `;
    })
    .join('');

  const particleHtml = Array.from({ length: pCount })
    .map((_, i) => {
      const left = `${(i * 4.5 + (i % 3) * 2.1) % 96}%`;
      const delay = `${(i * 0.42) % 5.5}s`;
      const dur = `${5 + (i % 4) * 1.3}s`;
      const color = pColors[i % pColors.length];
      if (isDust || isFireflies) {
        const top = `${22 + ((i * 11) % 64)}%`;
        const size = isFireflies ? (isNight ? 7 : 5) : 4 + (i % 3) * 2.5;
        return `<span class="animate-dust-float" style="position:absolute;left:${left};top:${top};width:${size}px;height:${size}px;border-radius:50%;background:${color};box-shadow:0 0 ${isFireflies ? 14 : 10}px ${color};animation-delay:${delay};animation-duration:${dur};"></span>`;
      }
      if (isMaple) {
        const size = 10 + (i % 3) * 2;
        return `<span class="animate-particle-fall" style="position:absolute;top:-16px;left:${left};width:${size}px;height:${size}px;background:${color};border-radius:70% 10% 70% 10%;border:1px solid #4A3525;animation-delay:${delay};animation-duration:${dur};"></span>`;
      }
      if (isPetalsCoins) {
        const isCoin = i % 4 === 0;
        const size = isCoin ? 11 : 8 + (i % 2) * 3;
        const border = isCoin ? 'border:1.5px solid #3B2313;border-radius:50%;' : 'border-radius:60% 0 60% 0;';
        return `<span class="animate-particle-fall" style="position:absolute;top:-16px;left:${left};width:${size}px;height:${size}px;background:${isCoin ? '#FACC15' : color};${border}animation-delay:${delay};animation-duration:${dur};"></span>`;
      }
      const size = 5 + (i % 3) * 2;
      return `<span class="animate-particle-fall" style="position:absolute;top:-16px;left:${left};width:${size}px;height:${size}px;border-radius:50%;background:${color};box-shadow:0 0 8px rgba(255,255,255,0.9);animation-delay:${delay};animation-duration:${dur};"></span>`;
    })
    .join('');

  let celestialHtml = '';
  if (dayPhase === 'night') {
    const stars = Array.from({ length: 18 })
      .map((_, i) => `<span class="animate-star-twinkle" style="position:absolute;left:${4 + ((i * 5.7) % 92)}%;top:${6 + ((i * 4.9) % 24)}%;width:${3 + (i % 3)}px;height:${3 + (i % 3)}px;border-radius:50%;background:#FEF9C3;animation-delay:${(i * 0.35) % 2.4}s;"></span>`)
      .join('');
    celestialHtml = `
      ${stars}
      <div style="position:absolute;right:68px;top:92px;width:54px;height:54px;border-radius:50%;box-shadow:-14px 4px 0 3px #FDE68A;filter:drop-shadow(0 0 18px rgba(253,230,138,0.85));pointer-events:none;"></div>
    `;
  } else if (dayPhase === 'sunset') {
    celestialHtml = `<div style="position:absolute;right:14%;top:112px;width:96px;height:96px;border-radius:50%;background:radial-gradient(circle,#FFF7D6 18%,#F97316 65%,rgba(232,141,103,0) 100%);pointer-events:none;opacity:0.95;"></div>`;
  } else if (dayPhase === 'noon') {
    celestialHtml = `<div style="position:absolute;left:48%;top:86px;width:82px;height:82px;border-radius:50%;background:radial-gradient(circle,#FFFFFF 25%,#FDE047 68%,rgba(253,224,71,0) 100%);pointer-events:none;opacity:0.95;"></div>`;
  } else {
    celestialHtml = `<div style="position:absolute;left:14%;top:104px;width:86px;height:86px;border-radius:50%;background:radial-gradient(circle,#FFFBEB 25%,#FDE68A 66%,rgba(253,230,138,0) 100%);pointer-events:none;opacity:0.95;"></div>`;
  }

  return `
    <!-- Sky backdrop tint & stars/moon/sun BEHIND buildings so shop lanterns glow vividly -->
    <div style="pointer-events:none;position:absolute;inset:0;z-index:6;overflow:hidden;">
      <div style="position:absolute;inset:0;background:var(--night-overlay, transparent);transition:background 1.2s ease;"></div>
      ${celestialHtml}
    </div>
    <!-- Foreground string lights & weather particles -->
    <div style="pointer-events:none;position:absolute;inset:0;z-index:26;overflow:hidden;">
      <svg viewBox="0 0 1200 72" preserveAspectRatio="none" style="width:100%;height:56px;overflow:visible;margin-top:4px;">
        <path d="M0 10 Q 150 34, 300 14 T 600 14 T 900 14 T 1200 10" fill="none" stroke="#4A3525" stroke-width="2.5"/>
        ${lightItems}
      </svg>
      ${particleHtml}
    </div>
  `;
}

export { renderArchitecturalFacadeSvg } from './buildingFacades.js';

export function renderVendorStallIllustrationSvg(themeId = 'christmas') {
  const vendorShirt =
    themeId === 'christmas'
      ? '#C83E37'
      : themeId === 'lunar-new-year'
        ? '#B91C1C'
        : themeId === 'summer'
          ? '#0EA5E9'
          : themeId === 'autumn'
            ? '#B45309'
            : '#FFFDF7';
  const vendorHat =
    themeId === 'christmas'
      ? `<path d="M132 140 Q144 114 174 124 L178 140 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/><rect x="130" y="136" width="52" height="9" rx="4.5" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.4"/><circle cx="182" cy="127" r="6" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/>`
      : themeId === 'lunar-new-year'
        ? `<path d="M132 140 Q156 118 180 140 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/><rect x="130" y="135" width="52" height="7" rx="3" fill="#FDE047" stroke="#3B2313" stroke-width="2.2"/><circle cx="156" cy="120" r="4.5" fill="#FDE047" stroke="#3B2313" stroke-width="2"/>`
        : themeId === 'summer'
          ? `<ellipse cx="156" cy="138" rx="34" ry="7" fill="#FDE047" stroke="#3B2313" stroke-width="2.4"/><path d="M134 137 Q156 118 178 137 Z" fill="#FACC15" stroke="#3B2313" stroke-width="2.4"/><path d="M134 134 Q156 139 178 134" fill="none" stroke="#0284C7" stroke-width="4"/>`
          : themeId === 'autumn'
            ? `<path d="M130 140 Q142 122 162 124 Q180 126 182 140 Z" fill="#7C2D12" stroke="#3B2313" stroke-width="2.5"/><line x1="156" y1="124" x2="158" y2="118" stroke="#3B2313" stroke-width="2.5"/>`
            : `<path d="M132 140 Q156 122 180 140 Z" fill="#1B7A56" stroke="#3B2313" stroke-width="2.5"/>`;
  return `
    <svg viewBox="0 0 420 260" preserveAspectRatio="xMidYMid meet" style="width:100%;max-width:420px;height:100%;max-height:100%;display:block;">
      <!-- Back shop buildings -->
      <rect x="18" y="34" width="102" height="190" rx="8" fill="#F5E1BE" stroke="#3B2313" stroke-width="2.8"/>
      <rect x="34" y="54" width="26" height="30" rx="4" fill="#BAE6FD" stroke="#3B2313" stroke-width="2.4"/>
      <rect x="74" y="54" width="26" height="30" rx="4" fill="#BAE6FD" stroke="#3B2313" stroke-width="2.4"/>
      <rect x="296" y="18" width="110" height="206" rx="8" fill="#F5E1BE" stroke="#3B2313" stroke-width="2.8"/>
      <rect x="316" y="42" width="28" height="34" rx="4" fill="#BAE6FD" stroke="#3B2313" stroke-width="2.4"/>
      <rect x="358" y="42" width="28" height="34" rx="4" fill="#BAE6FD" stroke="#3B2313" stroke-width="2.4"/>

      <!-- Carved Signboard -->
      <rect x="114" y="32" width="182" height="44" rx="10" fill="#C83E37" stroke="#3B2313" stroke-width="3"/>
      <rect x="120" y="38" width="170" height="32" rx="6" fill="none" stroke="#FDE68A" stroke-width="1.8"/>
      <text x="205" y="61" text-anchor="middle" font-size="24" font-weight="900" fill="#FDE68A" class="font-signboard">批發市場</text>

      <!-- Striped Market Awning -->
      <path d="M54 96 L366 96 L380 132 L40 132 Z" fill="#FFFDF7" stroke="#3B2313" stroke-width="3"/>
      <path d="M54 96 L100 96 L96 132 L40 132 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <path d="M148 96 L196 96 L194 132 L144 132 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <path d="M244 96 L292 96 L294 132 L246 132 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <path d="M334 96 L366 96 L380 132 L338 132 Z" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="68" cy="136" r="14" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="96" cy="136" r="14" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="124" cy="136" r="14" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="152" cy="136" r="14" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="180" cy="136" r="14" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="208" cy="136" r="14" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="236" cy="136" r="14" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="264" cy="136" r="14" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="292" cy="136" r="14" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="320" cy="136" r="14" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.5"/>
      <circle cx="348" cy="136" r="14" fill="#C83E37" stroke="#3B2313" stroke-width="2.5"/>

      <!-- Cheerful Boss Pang (老闆) behind counter in seasonal attire -->
      <rect x="64" y="132" width="12" height="92" fill="#5C3A21" stroke="#3B2313" stroke-width="2.4"/>
      <rect x="344" y="132" width="12" height="92" fill="#5C3A21" stroke="#3B2313" stroke-width="2.4"/>
      <path d="M126 198 Q128 172 156 172 Q184 172 186 198 Z" fill="${vendorShirt}" stroke="#3B2313" stroke-width="2.6"/>
      ${
        themeId === 'lunar-new-year'
          ? '<line x1="156" y1="173" x2="156" y2="198" stroke="#3B2313" stroke-width="2"/><line x1="148" y1="181" x2="164" y2="181" stroke="#FDE047" stroke-width="2.8"/><line x1="148" y1="190" x2="164" y2="190" stroke="#FDE047" stroke-width="2.8"/>'
          : themeId === 'christmas'
            ? '<path d="M134 176 Q156 184 178 176" fill="none" stroke="#FDE047" stroke-width="6" stroke-linecap="round"/>'
            : '<line x1="138" y1="178" x2="138" y2="198" stroke="#D93829" stroke-width="3.5"/><line x1="174" y1="178" x2="174" y2="198" stroke="#D93829" stroke-width="3.5"/>'
      }
      <circle cx="156" cy="154" r="24" fill="#F6D5B8" stroke="#3B2313" stroke-width="2.8"/>
      <ellipse cx="140" cy="160" rx="4.5" ry="2.6" fill="#F49AC1" opacity="0.8"/>
      <ellipse cx="172" cy="160" rx="4.5" ry="2.6" fill="#F49AC1" opacity="0.8"/>
      <path d="M144 152 Q147 148 150 152" fill="none" stroke="#3B2313" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M162 152 Q165 148 168 152" fill="none" stroke="#3B2313" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M145 162 Q151 157 156 162 Q161 157 167 162" fill="#5C3A21" stroke="#3B2313" stroke-width="1.8"/>
      <path d="M150 168 Q156 172 162 168" fill="none" stroke="#3B2313" stroke-width="2.2" stroke-linecap="round"/>
      ${vendorHat}

      <!-- Wooden Counter & Goodies -->
      <rect x="190" y="168" width="58" height="28" rx="4" fill="#A47148" stroke="#3B2313" stroke-width="2.4"/>
      <ellipse cx="204" cy="166" rx="13" ry="9" fill="#F59E0B" stroke="#3B2313" stroke-width="2.2"/>
      <path d="M222 168 A14 14 0 0 0 248 168 Z" fill="#EF4444" stroke="#3B2313" stroke-width="2.2"/>

      <rect x="262" y="166" width="66" height="30" rx="4" fill="#A47148" stroke="#3B2313" stroke-width="2.4"/>
      <rect x="268" y="142" width="16" height="24" rx="3" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/>
      <rect x="270" y="148" width="12" height="8" fill="#0284C7"/>
      <rect x="290" y="142" width="16" height="24" rx="3" fill="#FFFDF7" stroke="#3B2313" stroke-width="2.2"/>
      <rect x="292" y="148" width="12" height="8" fill="#1B7A56"/>
      <ellipse cx="322" cy="156" rx="12" ry="14" fill="#991B1B" stroke="#3B2313" stroke-width="2.2"/>

      <!-- Main Stall Counter -->
      <rect x="44" y="194" width="332" height="14" rx="5" fill="#7B4E2D" stroke="#3B2313" stroke-width="2.8"/>
      <rect x="52" y="208" width="316" height="44" rx="4" fill="#B8875A" stroke="#3B2313" stroke-width="2.8"/>
      <line x1="156" y1="208" x2="156" y2="252" stroke="#7B4E2D" stroke-width="2.4"/>
      <line x1="264" y1="208" x2="264" y2="252" stroke="#7B4E2D" stroke-width="2.4"/>
    </svg>
  `;
}
