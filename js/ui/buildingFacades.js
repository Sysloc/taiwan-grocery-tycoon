import { SEASONAL_LUCKY_CHARMS } from '../data/quests.js';
import { getActiveTheme } from '../themes/themeRegistry.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSeasonalRoofAndWallDecor(themeId, isLit, isNight, locked) {
  if (themeId === 'christmas') {
    const glow = isLit && !locked ? 'filter:drop-shadow(0 0 8px #FFE066);' : '';
    return `
      <!-- Soft snow drifts perched along curved roof eaves -->
      <path d="M12 96 Q38 86 64 93 Q96 82 128 89 Q162 79 196 89 Q228 82 260 93 Q288 86 308 96 Q296 105 276 101 Q244 97 212 100 Q160 92 108 100 Q76 97 44 101 Q22 105 12 96 Z" fill="#FFFDF7" stroke="#4A3525" stroke-width="2" opacity="0.95"/>
      <!-- Festive Christmas Wreath above signboard -->
      <g transform="translate(160, 108)">
        <circle cx="0" cy="0" r="13" fill="none" stroke="#15803D" stroke-width="7"/>
        <circle cx="0" cy="0" r="13" fill="none" stroke="#4A3525" stroke-width="1.8" stroke-dasharray="4 3"/>
        <circle cx="-7" cy="-5" r="2.3" fill="#EF4444" style="${glow}"/>
        <circle cx="7" cy="-4" r="2.3" fill="#FACC15" style="${glow}"/>
        <circle cx="0" cy="8" r="2.3" fill="#38BDF8" style="${glow}"/>
        <path d="M-7 -12 L0 -8 L7 -12 L5 -5 L0 -8 L-5 -5 Z" fill="#D93829" stroke="#4A3525" stroke-width="1.4"/>
      </g>
      <!-- Mini glowing Christmas tree on right corner -->
      <g transform="translate(274, 314)">
        <rect x="8" y="48" width="8" height="12" rx="2" fill="#5C3A21" stroke="#4A3525" stroke-width="1.8"/>
        <polygon points="12,6 26,28 -2,28" fill="#1B7A56" stroke="#4A3525" stroke-width="2"/>
        <polygon points="12,18 28,44 -4,44" fill="#15803D" stroke="#4A3525" stroke-width="2"/>
        <circle cx="12" cy="4" r="4" fill="#FACC15" stroke="#4A3525" stroke-width="1.4" style="${glow}"/>
        <circle cx="7" cy="24" r="2.4" fill="#FF595E" style="${glow}"/>
        <circle cx="17" cy="34" r="2.4" fill="#FFCA3A" style="${glow}"/>
        <circle cx="7" cy="38" r="2.4" fill="#38BDF8" style="${glow}"/>
      </g>
    `;
  }

  if (themeId === 'lunar-new-year') {
    return `
      <!-- Red Lunar New Year Couplets (春聯) on side wooden pillars -->
      <g>
        <rect x="20" y="182" width="16" height="96" rx="4" fill="#C83E37" stroke="#4A3525" stroke-width="2"/>
        <text x="28" y="201" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">招</text>
        <text x="28" y="222" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">財</text>
        <text x="28" y="243" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">進</text>
        <text x="28" y="264" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">寶</text>

        <rect x="284" y="182" width="16" height="96" rx="4" fill="#C83E37" stroke="#4A3525" stroke-width="2"/>
        <text x="292" y="201" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">吉</text>
        <text x="292" y="222" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">祥</text>
        <text x="292" y="243" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">如</text>
        <text x="292" y="264" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">意</text>
      </g>
      <!-- Red diamond 福 plaque -->
      <g transform="translate(160, 108)">
        <polygon points="0,-13 13,0 0,13 -13,0" fill="#C83E37" stroke="#4A3525" stroke-width="2"/>
        <text x="0" y="4.5" text-anchor="middle" font-size="12" font-weight="900" fill="#FDE68A" class="font-hanzi">福</text>
      </g>
      <!-- Potted kumquat & peach blossom at porch -->
      <g transform="translate(274, 326)">
        <path d="M2 28 L22 28 L19 46 L5 46 Z" fill="#C83E37" stroke="#4A3525" stroke-width="2"/>
        <circle cx="12" cy="18" r="13" fill="#15803D" stroke="#4A3525" stroke-width="2"/>
        <circle cx="7" cy="14" r="3.4" fill="#FB923C" stroke="#4A3525" stroke-width="1.2"/>
        <circle cx="17" cy="16" r="3.4" fill="#FACC15" stroke="#4A3525" stroke-width="1.2"/>
        <circle cx="12" cy="23" r="3.4" fill="#FB923C" stroke="#4A3525" stroke-width="1.2"/>
      </g>
    `;
  }

  if (themeId === 'summer') {
    return `
      <!-- Glass Wind Chime (風鈴) hanging under eave -->
      <g class="animate-lantern-sway" transform="translate(160, 100)">
        <line x1="0" y1="0" x2="0" y2="8" stroke="#4A3525" stroke-width="1.8"/>
        <path d="M-8 14 A8 8 0 0 1 8 14 Z" fill="#7DD3FC" stroke="#4A3525" stroke-width="1.8"/>
        <line x1="0" y1="14" x2="0" y2="23" stroke="#4A3525" stroke-width="1.4"/>
        <rect x="-4" y="22" width="8" height="12" rx="1.5" fill="#FEF08A" stroke="#4A3525" stroke-width="1.3"/>
      </g>
      <!-- Bright potted sunflower on porch corner -->
      <g transform="translate(274, 326)">
        <path d="M2 28 L22 28 L19 46 L5 46 Z" fill="#C2410C" stroke="#4A3525" stroke-width="2"/>
        <line x1="12" y1="28" x2="12" y2="12" stroke="#15803D" stroke-width="3"/>
        <ellipse cx="6" cy="22" rx="5" ry="2.8" fill="#22C55E" stroke="#4A3525" stroke-width="1.4" transform="rotate(-20 6 22)"/>
        <circle cx="12" cy="10" r="10" fill="#FACC15" stroke="#4A3525" stroke-width="2"/>
        <circle cx="12" cy="10" r="4.8" fill="#78350F" stroke="#4A3525" stroke-width="1.5"/>
      </g>
    `;
  }

  if (themeId === 'autumn') {
    const moonGlow = isLit && !locked ? 'filter:drop-shadow(0 0 10px #FDE047);' : '';
    return `
      <!-- Autumn Maple Garland along eave -->
      <g>
        <path d="M24 111 Q92 122 160 112 Q228 122 296 111" fill="none" stroke="#9A3412" stroke-width="2.2"/>
        <circle cx="96" cy="117" r="4.5" fill="#EA580C" stroke="#4A3525" stroke-width="1.4"/>
        <circle cx="126" cy="115" r="4" fill="#DC2626" stroke="#4A3525" stroke-width="1.4"/>
        <circle cx="194" cy="115" r="4" fill="#F59E0B" stroke="#4A3525" stroke-width="1.4"/>
        <circle cx="224" cy="117" r="4.5" fill="#EA580C" stroke="#4A3525" stroke-width="1.4"/>
      </g>
      <!-- Mid-Autumn Moon Emblem -->
      <circle cx="160" cy="108" r="10" fill="#FDE047" stroke="#4A3525" stroke-width="2" style="${moonGlow}"/>
      <!-- Potted golden chrysanthemums -->
      <g transform="translate(274, 326)">
        <path d="M2 28 L22 28 L19 46 L5 46 Z" fill="#9A3412" stroke="#4A3525" stroke-width="2"/>
        <circle cx="12" cy="20" r="11" fill="#15803D" stroke="#4A3525" stroke-width="1.8"/>
        <circle cx="7" cy="15" r="4.5" fill="#F59E0B" stroke="#4A3525" stroke-width="1.4"/>
        <circle cx="16" cy="14" r="4.5" fill="#EA580C" stroke="#4A3525" stroke-width="1.4"/>
        <circle cx="12" cy="22" r="4.5" fill="#FACC15" stroke="#4A3525" stroke-width="1.4"/>
      </g>
    `;
  }

  // Classic sunset potted plant accent
  return `
    <g transform="translate(275, 328)">
      <path d="M2 26 L20 26 L18 44 L4 44 Z" fill="#B45309" stroke="#4A3525" stroke-width="2"/>
      <ellipse cx="11" cy="18" rx="10" ry="11" fill="#15803D" stroke="#4A3525" stroke-width="2"/>
      <circle cx="8" cy="14" r="2.6" fill="#FDE68A"/>
      <circle cx="15" cy="18" r="2.6" fill="#FCA5A5"/>
    </g>
  `;
}

function renderUpperFloorWindows(buildingId, upperWindowFill, upperWindowFilter, isLit, locked) {
  const frameStroke = '#4A3525';
  const flowerBox = (x) => `
    <rect x="${x - 4}" y="77" width="76" height="10" rx="4" fill="#8B5B38" stroke="${frameStroke}" stroke-width="2"/>
    <circle cx="${x + 10}" cy="75" r="5" fill="#22C55E" stroke="${frameStroke}" stroke-width="1.5"/>
    <circle cx="${x + 22}" cy="74" r="4.5" fill="#F43F5E" stroke="${frameStroke}" stroke-width="1.5"/>
    <circle cx="${x + 35}" cy="75" r="5" fill="#16A34A" stroke="${frameStroke}" stroke-width="1.5"/>
    <circle cx="${x + 48}" cy="74" r="4.5" fill="#FACC15" stroke="${frameStroke}" stroke-width="1.5"/>
    <circle cx="${x + 59}" cy="75" r="4.5" fill="#22C55E" stroke="${frameStroke}" stroke-width="1.5"/>
  `;

  if (buildingId === 'robotshop') {
    const ledGlow = isLit && !locked ? 'filter:drop-shadow(0 0 10px #38BDF8);' : '';
    return `
      <!-- Tech Antenna & Solar Roof Dish -->
      <line x1="160" y1="2" x2="160" y2="18" stroke="${frameStroke}" stroke-width="3"/>
      <circle cx="160" cy="2" r="5" fill="#38BDF8" stroke="${frameStroke}" stroke-width="2" style="${ledGlow}"/>
      <!-- Panoramic Tech Studio Windows -->
      <rect x="48" y="32" width="102" height="44" rx="10" fill="${isLit && !locked ? '#BAE6FD' : '#E0F2FE'}" stroke="${frameStroke}" stroke-width="2.5" style="${upperWindowFilter}"/>
      <path d="M62 60 L78 46 L94 56 L114 40 L136 52" fill="none" stroke="#0284C7" stroke-width="2.6"/>
      <rect x="170" y="32" width="102" height="44" rx="10" fill="${isLit && !locked ? '#BAE6FD' : '#E0F2FE'}" stroke="${frameStroke}" stroke-width="2.5" style="${upperWindowFilter}"/>
      <circle cx="204" cy="54" r="10" fill="none" stroke="#0284C7" stroke-width="2.4"/>
      <circle cx="240" cy="54" r="6" fill="#38BDF8" stroke="${frameStroke}" stroke-width="1.8"/>
    `;
  }

  // Traditional Taiwanese gridded wooden upper windows + curtains + flower boxes
  return `
    <!-- Left Lattice Window -->
    <rect x="56" y="30" width="76" height="48" rx="8" fill="${upperWindowFill}" stroke="${frameStroke}" stroke-width="2.5" style="${upperWindowFilter}"/>
    <path d="M58 32 Q72 46 58 64 Z" fill="#C83E37" opacity="0.55"/>
    <path d="M130 32 Q116 46 130 64 Z" fill="#C83E37" opacity="0.55"/>
    <line x1="94" y1="30" x2="94" y2="78" stroke="${frameStroke}" stroke-width="2.2"/>
    <line x1="56" y1="54" x2="132" y2="54" stroke="${frameStroke}" stroke-width="2"/>
    ${flowerBox(56)}

    <!-- Center Round Attic Ornament -->
    <circle cx="160" cy="52" r="15" fill="${upperWindowFill}" stroke="${frameStroke}" stroke-width="2.4" style="${upperWindowFilter}"/>
    <line x1="160" y1="37" x2="160" y2="67" stroke="${frameStroke}" stroke-width="1.8"/>
    <line x1="145" y1="52" x2="175" y2="52" stroke="${frameStroke}" stroke-width="1.8"/>

    <!-- Right Lattice Window -->
    <rect x="188" y="30" width="76" height="48" rx="8" fill="${upperWindowFill}" stroke="${frameStroke}" stroke-width="2.5" style="${upperWindowFilter}"/>
    <path d="M190 32 Q204 46 190 64 Z" fill="#C83E37" opacity="0.55"/>
    <path d="M262 32 Q248 46 262 64 Z" fill="#C83E37" opacity="0.55"/>
    <line x1="226" y1="30" x2="226" y2="78" stroke="${frameStroke}" stroke-width="2.2"/>
    <line x1="188" y1="54" x2="264" y2="54" stroke="${frameStroke}" stroke-width="2"/>
    ${flowerBox(188)}
  `;
}

function renderBuildingInterior(buildingId, { uid, tier, hasCharm, charmInfo, upperWindowFilter, isNight, isLit, locked }) {
  // 1. 雜貨店 / 便利商店 / 超市 (Main Store)
  if (buildingId === 'shop') {
    return `
      <!-- Mini Striped Awning over Display Window -->
      <path d="M40 172 L148 172 L154 196 L34 196 Z" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
      <path d="M40 172 L62 172 L58 196 L34 196 Z" fill="#C83E37" stroke="#4A3525" stroke-width="1.8"/>
      <path d="M84 172 L106 172 L106 196 L82 196 Z" fill="#C83E37" stroke="#4A3525" stroke-width="1.8"/>
      <path d="M126 172 L148 172 L154 196 L128 196 Z" fill="#C83E37" stroke="#4A3525" stroke-width="1.8"/>

      <!-- Warm Glowing 3-Tier Display Window packed with goods -->
      <rect x="42" y="196" width="104" height="122" rx="10" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="3" style="${upperWindowFilter}"/>
      <line x1="44" y1="234" x2="144" y2="234" stroke="#6D452B" stroke-width="4"/>
      <line x1="44" y1="274" x2="144" y2="274" stroke="#6D452B" stroke-width="4"/>
      <!-- Row 1: Candy Jars -->
      <rect x="52" y="208" width="16" height="22" rx="4" fill="#FCA5A5" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="54" y="205" width="12" height="4" rx="1" fill="#C83E37" stroke="#4A3525" stroke-width="1.4"/>
      <rect x="74" y="208" width="16" height="22" rx="4" fill="#FDE047" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="76" y="205" width="12" height="4" rx="1" fill="#1B7A56" stroke="#4A3525" stroke-width="1.4"/>
      <rect x="96" y="208" width="16" height="22" rx="4" fill="#86EFAC" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="98" y="205" width="12" height="4" rx="1" fill="#F59E0B" stroke="#4A3525" stroke-width="1.4"/>
      <rect x="118" y="208" width="18" height="22" rx="4" fill="#93C5FD" stroke="#4A3525" stroke-width="1.8"/>
      <!-- Row 2: Bubble Tea Cups & Milk Cartons -->
      <path d="M52 246 L68 246 L65 270 L55 270 Z" fill="#D99B66" stroke="#4A3525" stroke-width="1.8"/>
      <line x1="60" y1="238" x2="60" y2="248" stroke="#1E293B" stroke-width="2.4"/>
      <path d="M74 246 L90 246 L87 270 L77 270 Z" fill="#E8B482" stroke="#4A3525" stroke-width="1.8"/>
      <line x1="82" y1="238" x2="82" y2="248" stroke="#1E293B" stroke-width="2.4"/>
      <rect x="96" y="246" width="16" height="24" rx="3" fill="#FFFDF7" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="97" y="253" width="14" height="7" fill="#0284C7"/>
      <rect x="118" y="246" width="18" height="24" rx="3" fill="#FDBA74" stroke="#4A3525" stroke-width="1.8"/>
      <!-- Row 3: Snacks & Instant Noodles -->
      <rect x="52" y="286" width="24" height="26" rx="4" fill="#EF4444" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="82" y="286" width="24" height="26" rx="4" fill="#F59E0B" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="112" y="286" width="24" height="26" rx="4" fill="#22C55E" stroke="#4A3525" stroke-width="1.8"/>

      <!-- Open Wooden Doorway with Warm Pendant Light & OPEN Sign -->
      <rect x="158" y="198" width="112" height="178" rx="12" fill="#5C3A21" stroke="#4A3525" stroke-width="3"/>
      <rect x="168" y="208" width="92" height="168" rx="8" fill="url(#warmShopGlow-${uid})" opacity="${isNight ? 0.98 : 0.9}" style="${upperWindowFilter}"/>
      <!-- Interior Back Shelves Silhouette -->
      <rect x="174" y="266" width="80" height="4" fill="#8B5B38" opacity="0.6"/>
      <rect x="174" y="302" width="80" height="4" fill="#8B5B38" opacity="0.6"/>
      <!-- Hanging Enamel Pendant Lamp -->
      <line x1="214" y1="208" x2="214" y2="226" stroke="#4A3525" stroke-width="2.2"/>
      <path d="M196 238 Q214 220 232 238 Z" fill="#1B7A56" stroke="#4A3525" stroke-width="2.2"/>
      <circle cx="214" cy="240" r="${isNight ? 7 : 4.5}" fill="#FFFDE7" style="${isLit ? 'filter:drop-shadow(0 0 12px #FFE066);' : ''}"/>
      <!-- Hanging 營業中 wooden tag -->
      <rect x="190" y="170" width="48" height="20" rx="6" fill="#C83E37" stroke="#4A3525" stroke-width="2"/>
      <text x="214" y="184" text-anchor="middle" font-size="10.5" font-weight="900" fill="#FDE68A" class="font-hanzi">營業中</text>

      <!-- Overflowing Wooden Fruit Crates on Porch -->
      <rect x="40" y="330" width="52" height="44" rx="7" fill="#C49A6C" stroke="#4A3525" stroke-width="2.4"/>
      <line x1="42" y1="348" x2="90" y2="348" stroke="#6D452B" stroke-width="2"/>
      <circle cx="54" cy="324" r="9.5" fill="#F59E0B" stroke="#4A3525" stroke-width="2"/>
      <circle cx="70" cy="322" r="9.5" fill="#EF4444" stroke="#4A3525" stroke-width="2"/>
      <circle cx="82" cy="326" r="8.5" fill="#FACC15" stroke="#4A3525" stroke-width="2"/>

      <rect x="96" y="330" width="54" height="44" rx="7" fill="#B8804C" stroke="#4A3525" stroke-width="2.4"/>
      <line x1="98" y1="348" x2="148" y2="348" stroke="#6D452B" stroke-width="2"/>
      <ellipse cx="110" cy="324" rx="8" ry="10" fill="#22C55E" stroke="#4A3525" stroke-width="2"/>
      <circle cx="126" cy="323" r="9" fill="#FB923C" stroke="#4A3525" stroke-width="2"/>
      <circle cx="140" cy="325" r="8.5" fill="#DC2626" stroke="#4A3525" stroke-width="2"/>

      ${hasCharm && charmInfo ? `<circle cx="288" cy="296" r="16" fill="#FEF3C7" stroke="#4A3525" stroke-width="2.2"/><text x="288" y="302" text-anchor="middle" font-size="16">${charmInfo.emoji}</text>` : ''}
      ${tier >= 2 ? `<rect x="218" y="168" width="56" height="22" rx="11" fill="#1B7A56" stroke="#4A3525" stroke-width="2"/><text x="246" y="183" text-anchor="middle" font-size="11" font-weight="900" fill="#FFFDF7">GĐ ${tier}</text>` : ''}
    `;
  }

  // 2. 茶館 (Traditional Taiwanese Teahouse — Moon Window, Bamboo, Noren Curtain & Tea Set!)
  if (buildingId === 'teahouse') {
    return `
      <!-- Vertical calligraphy wood plaque on left pillar -->
      <rect x="38" y="172" width="16" height="58" rx="4" fill="#5C3A21" stroke="#4A3525" stroke-width="2"/>
      <text x="46" y="191" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">高</text>
      <text x="46" y="206" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">山</text>
      <text x="46" y="221" text-anchor="middle" font-size="11" font-weight="900" fill="#FDE68A" class="font-hanzi">茶</text>

      <!-- Circular Traditional Moon Window (月洞窗) with Wooden Lattice & Clay Teapot -->
      <circle cx="104" cy="242" r="48" fill="url(#warmShopGlow-${uid})" stroke="#5C3A21" stroke-width="6" style="${upperWindowFilter}"/>
      <circle cx="104" cy="242" r="48" fill="none" stroke="#4A3525" stroke-width="2.6"/>
      <line x1="60" y1="262" x2="148" y2="262" stroke="#6D452B" stroke-width="3.5"/>
      <!-- Clay Teapot & 2 Tea Cups steaming inside -->
      <ellipse cx="96" cy="250" rx="14" ry="11" fill="#B45309" stroke="#4A3525" stroke-width="2.2"/>
      <path d="M109 246 Q118 244 117 252 Q115 256 108 254" fill="none" stroke="#4A3525" stroke-width="2.2"/>
      <path d="M83 248 Q75 243 74 238" fill="none" stroke="#B45309" stroke-width="3.6"/>
      <circle cx="96" cy="238" r="4" fill="#92400E" stroke="#4A3525" stroke-width="1.8"/>
      <!-- Steaming wisps -->
      <path d="M90 228 Q87 221 92 215" fill="none" stroke="#FFFDF7" stroke-width="2.2" opacity="0.85"/>
      <path d="M102 226 Q105 219 100 213" fill="none" stroke="#FFFDF7" stroke-width="2.2" opacity="0.85"/>
      <!-- Two Jade Tea Cups -->
      <path d="M118 251 L130 251 L128 261 L120 261 Z" fill="#1B7A56" stroke="#4A3525" stroke-width="1.8"/>
      <path d="M133 253 L143 253 L141 261 L135 261 Z" fill="#1B7A56" stroke="#4A3525" stroke-width="1.8"/>
      <!-- Tea Canister on upper shelf inside window -->
      <rect x="82" y="206" width="14" height="18" rx="3" fill="#C83E37" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="108" y="206" width="14" height="18" rx="3" fill="#15803D" stroke="#4A3525" stroke-width="1.8"/>

      <!-- Traditional Sliding Wooden Door + Indigo Noren Curtain (暖簾) -->
      <rect x="166" y="198" width="104" height="176" rx="10" fill="#6D452B" stroke="#4A3525" stroke-width="3"/>
      <!-- Shoji Paper Lattice Door -->
      <rect x="176" y="208" width="84" height="114" rx="6" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="2.2" style="${upperWindowFilter}"/>
      <line x1="218" y1="208" x2="218" y2="322" stroke="#5C3A21" stroke-width="2.4"/>
      <line x1="176" y1="246" x2="260" y2="246" stroke="#5C3A21" stroke-width="2"/>
      <line x1="176" y1="284" x2="260" y2="284" stroke="#5C3A21" stroke-width="2"/>
      <!-- Noren Curtain Hanging Across Top of Door -->
      <line x1="162" y1="196" x2="274" y2="196" stroke="#4A3525" stroke-width="3.5"/>
      <rect x="168" y="198" width="32" height="36" rx="3" fill="#1E3A5F" stroke="#4A3525" stroke-width="2"/>
      <rect x="202" y="198" width="32" height="36" rx="3" fill="#1E3A5F" stroke="#4A3525" stroke-width="2"/>
      <rect x="236" y="198" width="32" height="36" rx="3" fill="#1E3A5F" stroke="#4A3525" stroke-width="2"/>
      <text x="184" y="222" text-anchor="middle" font-size="14" font-weight="900" fill="#FBF2DC" class="font-hanzi">茗</text>
      <text x="218" y="222" text-anchor="middle" font-size="14" font-weight="900" fill="#FDE68A" class="font-hanzi">茶</text>
      <text x="252" y="222" text-anchor="middle" font-size="14" font-weight="900" fill="#FBF2DC" class="font-hanzi">館</text>
      <circle cx="248" cy="340" r="4.5" fill="#F2B749" stroke="#4A3525" stroke-width="1.8"/>

      <!-- Outdoor Wooden Tea Bench & Bamboo Planter -->
      <rect x="66" y="330" width="84" height="12" rx="4" fill="#A47148" stroke="#4A3525" stroke-width="2.4"/>
      <rect x="74" y="342" width="10" height="32" rx="2" fill="#6D452B" stroke="#4A3525" stroke-width="2"/>
      <rect x="132" y="342" width="10" height="32" rx="2" fill="#6D452B" stroke="#4A3525" stroke-width="2"/>
      <!-- Little teapot on outdoor bench -->
      <ellipse cx="108" cy="323" rx="10" ry="7" fill="#C2410C" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="122" y="323" width="8" height="7" rx="2" fill="#FFFDF7" stroke="#4A3525" stroke-width="1.6"/>

      <!-- Tall Potted Green Bamboo (青竹) on left side -->
      <rect x="40" y="340" width="22" height="34" rx="4" fill="#7C2D12" stroke="#4A3525" stroke-width="2.2"/>
      <line x1="47" y1="340" x2="47" y2="278" stroke="#15803D" stroke-width="4.5"/>
      <line x1="55" y1="340" x2="55" y2="292" stroke="#16A34A" stroke-width="4"/>
      <ellipse cx="40" cy="290" rx="8" ry="3.5" fill="#22C55E" stroke="#4A3525" stroke-width="1.4" transform="rotate(-24 40 290)"/>
      <ellipse cx="56" cy="284" rx="8" ry="3.5" fill="#22C55E" stroke="#4A3525" stroke-width="1.4" transform="rotate(22 56 284)"/>
      <ellipse cx="62" cy="306" rx="7" ry="3" fill="#16A34A" stroke="#4A3525" stroke-width="1.4" transform="rotate(15 62 306)"/>
    `;
  }

  // 3. 營業執照 (License & Registry Office — Civic Crest, Framed Certificate, Notice Board & Postbox)
  if (buildingId === 'license') {
    return `
      <!-- Official Seal Crest Above Window -->
      <circle cx="98" cy="182" r="14" fill="#F2B749" stroke="#4A3525" stroke-width="2.2"/>
      <text x="98" y="187" text-anchor="middle" font-size="12" font-weight="900" fill="#4A3525" class="font-hanzi">證</text>

      <!-- Display Window showing Framed Business License Certificate & Red Stamp -->
      <rect x="44" y="202" width="106" height="104" rx="10" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="3" style="${upperWindowFilter}"/>
      <rect x="58" y="214" width="78" height="62" rx="6" fill="#FFFDF7" stroke="#B45309" stroke-width="2.8"/>
      <text x="97" y="232" text-anchor="middle" font-size="11" font-weight="900" fill="#4A3525" class="font-hanzi">營業執照</text>
      <line x1="68" y1="242" x2="126" y2="242" stroke="#94A3B8" stroke-width="2"/>
      <line x1="68" y1="252" x2="112" y2="252" stroke="#94A3B8" stroke-width="2"/>
      <line x1="68" y1="262" x2="104" y2="262" stroke="#94A3B8" stroke-width="2"/>
      <!-- Official Red Stamp -->
      <rect x="112" y="254" width="16" height="16" rx="2" fill="none" stroke="#DC2626" stroke-width="2"/>
      <text x="120" y="266" text-anchor="middle" font-size="9" font-weight="900" fill="#DC2626" class="font-hanzi">核</text>
      <!-- Desk books below certificate -->
      <rect x="54" y="286" width="38" height="12" rx="3" fill="#1D4ED8" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="96" y="286" width="42" height="12" rx="3" fill="#15803D" stroke="#4A3525" stroke-width="1.8"/>

      <!-- Cork Notice Board under Window (公告欄) -->
      <rect x="44" y="316" width="106" height="54" rx="8" fill="#B8804C" stroke="#4A3525" stroke-width="2.6"/>
      <rect x="52" y="324" width="26" height="32" rx="2" fill="#FEF9C3" stroke="#4A3525" stroke-width="1.5"/>
      <rect x="84" y="324" width="26" height="36" rx="2" fill="#FFFDF7" stroke="#4A3525" stroke-width="1.5"/>
      <rect x="116" y="326" width="26" height="28" rx="2" fill="#DBEAFE" stroke="#4A3525" stroke-width="1.5"/>
      <circle cx="65" cy="326" r="2.2" fill="#DC2626"/>
      <circle cx="97" cy="326" r="2.2" fill="#DC2626"/>
      <circle cx="129" cy="328" r="2.2" fill="#2563EB"/>

      <!-- Arch-Top Official Wooden Door + Taiwanese Green Postbox -->
      <rect x="166" y="198" width="102" height="176" rx="12" fill="#78350F" stroke="#4A3525" stroke-width="3"/>
      <path d="M180 250 A37 32 0 0 1 254 250 L254 294 L180 294 Z" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="2.4" style="${upperWindowFilter}"/>
      <rect x="190" y="256" width="54" height="22" rx="6" fill="#1B7A56" stroke="#4A3525" stroke-width="1.8"/>
      <text x="217" y="271" text-anchor="middle" font-size="11" font-weight="900" fill="#FFFDF7" class="font-hanzi">考照處</text>
      <circle cx="250" cy="316" r="5" fill="#F2B749" stroke="#4A3525" stroke-width="1.8"/>
      <!-- Iconic Taiwanese Green Mail Pillar beside Door -->
      <rect x="274" y="318" width="22" height="56" rx="6" fill="#15803D" stroke="#4A3525" stroke-width="2.2"/>
      <rect x="278" y="328" width="14" height="4" rx="1" fill="#1E293B"/>
      <text x="285" y="352" text-anchor="middle" font-size="10" font-weight="900" fill="#FFFDF7" class="font-hanzi">郵</text>
    `;
  }

  // 4. 批發市場 (Wholesale Market — Bustling Stall, Striped Canopy, Hanging Market Bulbs, Produce Crates & Scale)
  if (buildingId === 'wholesale') {
    const bulbGlow = isLit ? 'filter:drop-shadow(0 0 10px #FFE066);' : '';
    return `
      <!-- Wide Green & Cream Market Canopy -->
      <path d="M26 168 L294 168 L308 202 L12 202 Z" fill="#1B7A56" stroke="#4A3525" stroke-width="3"/>
      <path d="M62 168 L62 202 M112 168 L112 202 M162 168 L162 202 M212 168 L212 202 M260 168 L260 202" stroke="#FBF2DC" stroke-width="9" stroke-linecap="butt"/>
      <!-- Scalloped valance & hanging market lightbulbs -->
      <circle cx="76" cy="208" r="5.5" fill="#FFFDE7" stroke="#4A3525" stroke-width="1.6" style="${bulbGlow}"/>
      <circle cx="160" cy="208" r="5.5" fill="#FFFDE7" stroke="#4A3525" stroke-width="1.6" style="${bulbGlow}"/>
      <circle cx="244" cy="208" r="5.5" fill="#FFFDE7" stroke="#4A3525" stroke-width="1.6" style="${bulbGlow}"/>

      <!-- Open Market Stall Backboard with Chalk Price Sign -->
      <rect x="38" y="216" width="244" height="156" rx="12" fill="${isNight ? `url(#warmShopGlow-${uid})` : '#FFFDF7'}" stroke="#4A3525" stroke-width="2.8" style="${upperWindowFilter}"/>
      <rect x="64" y="226" width="192" height="34" rx="8" fill="#1E3A2F" stroke="#4A3525" stroke-width="2.2"/>
      <text x="160" y="248" text-anchor="middle" font-size="16" font-weight="900" fill="#FDE68A" class="font-hanzi">新鮮直送 · 批發特價</text>

      <!-- 3 overflowing produce & drink wooden bins -->
      <rect x="48" y="302" width="68" height="68" rx="8" fill="#D99B58" stroke="#4A3525" stroke-width="2.5"/>
      <line x1="50" y1="326" x2="114" y2="326" stroke="#7B4E2D" stroke-width="2.2"/>
      <!-- Watermelon & Apples -->
      <ellipse cx="70" cy="292" rx="16" ry="13" fill="#16A34A" stroke="#4A3525" stroke-width="2.2"/>
      <path d="M64 281 Q68 292 64 303 M74 281 Q78 292 74 303" fill="none" stroke="#14532D" stroke-width="2"/>
      <circle cx="96" cy="293" r="11" fill="#EF4444" stroke="#4A3525" stroke-width="2"/>
      <circle cx="106" cy="285" r="8" fill="#FACC15" stroke="#4A3525" stroke-width="1.8"/>

      <rect x="126" y="302" width="68" height="68" rx="8" fill="#C49A6C" stroke="#4A3525" stroke-width="2.5"/>
      <line x1="128" y1="326" x2="192" y2="326" stroke="#7B4E2D" stroke-width="2.2"/>
      <!-- Bananas, Oranges & Green Dial Market Scale -->
      <path d="M134 294 Q148 280 162 292" fill="none" stroke="#FACC15" stroke-width="6.5"/>
      <circle cx="176" cy="294" r="10" fill="#FB923C" stroke="#4A3525" stroke-width="2"/>
      <circle cx="160" cy="276" r="11" fill="#FFFDF7" stroke="#15803D" stroke-width="3"/>
      <line x1="160" y1="276" x2="165" y2="271" stroke="#DC2626" stroke-width="2"/>

      <rect x="204" y="302" width="68" height="68" rx="8" fill="#D99B58" stroke="#4A3525" stroke-width="2.5"/>
      <line x1="206" y1="326" x2="270" y2="326" stroke="#7B4E2D" stroke-width="2.2"/>
      <!-- Drink Bottles & Milk Crates -->
      <rect x="214" y="274" width="14" height="28" rx="4" fill="#38BDF8" stroke="#4A3525" stroke-width="2"/>
      <rect x="232" y="274" width="14" height="28" rx="4" fill="#FFFDF7" stroke="#4A3525" stroke-width="2"/>
      <rect x="233" y="282" width="12" height="8" fill="#2563EB"/>
      <rect x="250" y="276" width="14" height="26" rx="4" fill="#FB923C" stroke="#4A3525" stroke-width="2"/>
    `;
  }

  // 5. 寵物店 (Pet Shop — Pastel Awning, Corgi & Cat Window Display, Paw Sign, Doghouse)
  if (buildingId === 'petshop') {
    return `
      <!-- Pink & Cream Striped Awning -->
      <path d="M40 172 L152 172 L158 196 L34 196 Z" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.4"/>
      <path d="M40 172 L64 172 L60 196 L34 196 Z" fill="#EC4899" stroke="#4A3525" stroke-width="1.8"/>
      <path d="M84 172 L108 172 L108 196 L84 196 Z" fill="#EC4899" stroke="#4A3525" stroke-width="1.8"/>
      <path d="M128 172 L152 172 L158 196 L130 196 Z" fill="#EC4899" stroke="#4A3525" stroke-width="1.8"/>

      <!-- Pet Showcase Window with Cute Puppy & Kitty -->
      <rect x="42" y="196" width="108" height="114" rx="14" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="3" style="${upperWindowFilter}"/>
      <!-- Top Toy Shelf -->
      <line x1="46" y1="232" x2="146" y2="232" stroke="#DB2777" stroke-width="3.5"/>
      <circle cx="66" cy="221" r="8" fill="#F472B6" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="86" y="210" width="20" height="20" rx="4" fill="#FDE047" stroke="#4A3525" stroke-width="1.8"/>
      <rect x="114" y="210" width="22" height="20" rx="4" fill="#38BDF8" stroke="#4A3525" stroke-width="1.8"/>
      <!-- Cute Puppy sitting on cushion -->
      <ellipse cx="74" cy="296" rx="22" ry="8" fill="#F9A8D4" stroke="#4A3525" stroke-width="2"/>
      <circle cx="74" cy="276" r="14" fill="#F59E0B" stroke="#4A3525" stroke-width="2.2"/>
      <polygon points="62,268 58,254 70,264" fill="#D97706" stroke="#4A3525" stroke-width="2"/>
      <polygon points="86,268 90,254 78,264" fill="#D97706" stroke="#4A3525" stroke-width="2"/>
      <circle cx="69" cy="274" r="2.2" fill="#3B2313"/>
      <circle cx="79" cy="274" r="2.2" fill="#3B2313"/>
      <circle cx="74" cy="279" r="2.5" fill="#3B2313"/>
      <!-- Cute Cream Kitty -->
      <circle cx="122" cy="280" r="12" fill="#FFFDF7" stroke="#4A3525" stroke-width="2.2"/>
      <polygon points="112,272 110,260 120,268" fill="#F49AC1" stroke="#4A3525" stroke-width="1.8"/>
      <polygon points="132,272 134,260 124,268" fill="#F49AC1" stroke="#4A3525" stroke-width="1.8"/>
      <circle cx="118" cy="279" r="2" fill="#3B2313"/>
      <circle cx="126" cy="279" r="2" fill="#3B2313"/>

      <!-- Mini Wooden Doghouse & Bowl under Window -->
      <path d="M52 338 L94 316 L136 338 L136 374 L52 374 Z" fill="#FBCFE8" stroke="#4A3525" stroke-width="2.6"/>
      <path d="M78 374 L78 348 A16 14 0 0 1 110 348 L110 374 Z" fill="#5C3A21" stroke="#4A3525" stroke-width="2.2"/>
      <ellipse cx="144" cy="366" rx="10" ry="5" fill="#EF4444" stroke="#4A3525" stroke-width="2"/>

      <!-- Door with Paw-Print Glass & Bone Sign -->
      <rect x="166" y="198" width="102" height="176" rx="14" fill="#BE185D" stroke="#4A3525" stroke-width="3"/>
      <rect x="178" y="212" width="78" height="86" rx="10" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="2.4" style="${upperWindowFilter}"/>
      <!-- Paw Print Emblem -->
      <circle cx="217" cy="264" r="12" fill="#F472B6" stroke="#4A3525" stroke-width="2"/>
      <circle cx="204" cy="248" r="5" fill="#F472B6" stroke="#4A3525" stroke-width="1.8"/>
      <circle cx="217" cy="243" r="5" fill="#F472B6" stroke="#4A3525" stroke-width="1.8"/>
      <circle cx="230" cy="248" r="5" fill="#F472B6" stroke="#4A3525" stroke-width="1.8"/>
      <circle cx="246" cy="322" r="5" fill="#FDE047" stroke="#4A3525" stroke-width="1.8"/>
    `;
  }

  // 6. 機器人店 (Robot & 3C Tech Shop — Neon Frame, Cute Robot Display, Sliding Sensor Door)
  if (buildingId === 'robotshop') {
    const neonGlow = isLit && !locked ? 'filter:drop-shadow(0 0 12px #38BDF8);' : '';
    return `
      <!-- Glowing Cyan Tech Display Window -->
      <rect x="42" y="196" width="108" height="118" rx="12" fill="#0F172A" stroke="#4A3525" stroke-width="3"/>
      <rect x="48" y="202" width="96" height="106" rx="8" fill="#1E293B" stroke="#38BDF8" stroke-width="2.2" style="${neonGlow}"/>
      <!-- Cute Display Robot -->
      <line x1="96" y1="212" x2="96" y2="224" stroke="#38BDF8" stroke-width="2.5"/>
      <circle cx="96" cy="210" r="4" fill="#FACC15"/>
      <rect x="74" y="224" width="44" height="34" rx="8" fill="#E0F2FE" stroke="#4A3525" stroke-width="2.2"/>
      <rect x="81" y="232" width="30" height="16" rx="4" fill="#0F172A"/>
      <circle cx="89" cy="240" r="3.6" fill="#38BDF8" style="${neonGlow}"/>
      <circle cx="103" cy="240" r="3.6" fill="#38BDF8" style="${neonGlow}"/>
      <rect x="78" y="262" width="36" height="32" rx="6" fill="#38BDF8" stroke="#4A3525" stroke-width="2.2"/>
      <circle cx="96" cy="278" r="7" fill="#FDE047" stroke="#4A3525" stroke-width="1.8"/>

      <!-- Tech Accessories Counter below Window -->
      <rect x="44" y="324" width="104" height="48" rx="8" fill="#334155" stroke="#4A3525" stroke-width="2.6"/>
      <rect x="54" y="336" width="84" height="24" rx="5" fill="#0EA5E9" opacity="0.9"/>
      <text x="96" y="352" text-anchor="middle" font-size="12" font-weight="900" fill="#FFFDF7" class="font-hanzi">AI · 3C 智慧館</text>

      <!-- Automatic Sliding Glass Door -->
      <rect x="166" y="196" width="104" height="178" rx="10" fill="#1E293B" stroke="#4A3525" stroke-width="3"/>
      <rect x="174" y="206" width="42" height="160" rx="4" fill="#BAE6FD" stroke="#4A3525" stroke-width="2" style="${upperWindowFilter}"/>
      <rect x="220" y="206" width="42" height="160" rx="4" fill="#BAE6FD" stroke="#4A3525" stroke-width="2" style="${upperWindowFilter}"/>
      <rect x="196" y="182" width="44" height="10" rx="4" fill="#38BDF8" stroke="#4A3525" stroke-width="1.8" style="${neonGlow}"/>
    `;
  }

  // 7. 老街大飯店 (Taiwanese Gourmet Restaurant — Red Noren, Bamboo Dim Sum Steamers, Beef Noodle Window)
  return `
    <!-- Open Kitchen Showcase Window with Steaming Xiao Long Bao & Beef Noodle Bowl -->
    <rect x="42" y="198" width="108" height="114" rx="12" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="3" style="${upperWindowFilter}"/>
    <!-- Steaming Bamboo Dim Sum Basket (小籠包蒸籠) -->
    <rect x="54" y="268" width="38" height="16" rx="4" fill="#D99B58" stroke="#4A3525" stroke-width="2"/>
    <rect x="54" y="284" width="38" height="16" rx="4" fill="#C49A6C" stroke="#4A3525" stroke-width="2"/>
    <circle cx="65" cy="264" r="6" fill="#FFFDF7" stroke="#4A3525" stroke-width="1.6"/>
    <circle cx="79" cy="264" r="6" fill="#FFFDF7" stroke="#4A3525" stroke-width="1.6"/>
    <path d="M64 252 Q61 244 66 238 M78 250 Q81 242 76 236" fill="none" stroke="#FFFDF7" stroke-width="2.4" opacity="0.9"/>
    <!-- Beef Noodle Bowl (牛肉麵) -->
    <path d="M100 274 L142 274 Q138 298 121 298 Q104 298 100 274 Z" fill="#C83E37" stroke="#4A3525" stroke-width="2.2"/>
    <ellipse cx="121" cy="274" rx="21" ry="6" fill="#92400E" stroke="#4A3525" stroke-width="1.8"/>
    <circle cx="114" cy="273" r="4" fill="#16A34A"/>
    <circle cx="126" cy="272" r="4.5" fill="#78350F"/>
    <!-- Wooden Menu Counter under Window -->
    <rect x="44" y="322" width="104" height="50" rx="8" fill="#7C2D12" stroke="#4A3525" stroke-width="2.6"/>
    <text x="96" y="344" text-anchor="middle" font-size="12" font-weight="900" fill="#FDE68A" class="font-hanzi">牛肉麵 · 滷肉飯</text>
    <text x="96" y="362" text-anchor="middle" font-size="11" font-weight="900" fill="#FFFDF7" class="font-hanzi">小籠包 · 臭豆腐</text>

    <!-- Restaurant Entrance with Crimson Noren Curtains -->
    <rect x="166" y="198" width="104" height="176" rx="12" fill="#5C3A21" stroke="#4A3525" stroke-width="3"/>
    <rect x="176" y="208" width="84" height="166" rx="8" fill="url(#warmShopGlow-${uid})" stroke="#4A3525" stroke-width="2.2" style="${upperWindowFilter}"/>
    <line x1="162" y1="196" x2="274" y2="196" stroke="#4A3525" stroke-width="3.5"/>
    <rect x="168" y="198" width="32" height="38" rx="3" fill="#B91C1C" stroke="#4A3525" stroke-width="2"/>
    <rect x="202" y="198" width="32" height="38" rx="3" fill="#B91C1C" stroke="#4A3525" stroke-width="2"/>
    <rect x="236" y="198" width="32" height="38" rx="3" fill="#B91C1C" stroke="#4A3525" stroke-width="2"/>
    <text x="184" y="222" text-anchor="middle" font-size="14" font-weight="900" fill="#FDE68A" class="font-hanzi">麵</text>
    <text x="218" y="222" text-anchor="middle" font-size="14" font-weight="900" fill="#FDE68A" class="font-hanzi">飯</text>
    <text x="252" y="222" text-anchor="middle" font-size="14" font-weight="900" fill="#FDE68A" class="font-hanzi">湯</text>
  `;
}

export function renderArchitecturalFacadeSvg(
  buildingId,
  { shopName = '雜貨店', tier = 1, unlockedLuckyCharms = [], locked = false, lockText = '', dayPhase = 'morning' } = {}
) {
  const theme = getActiveTheme();
  const hasCharm = unlockedLuckyCharms.includes(theme.id);
  const charmInfo = SEASONAL_LUCKY_CHARMS[theme.id];
  const isNight = dayPhase === 'night';
  const isSunset = dayPhase === 'sunset';
  const isLit = isNight || isSunset;
  const uid = buildingId;

  const roofColor = 'var(--roof-base)';
  const roofHi = 'var(--roof-highlight)';
  const roofTiles = Array.from({ length: 13 })
    .map((_, i) => `<path d="M${14 + i * 22} 96 Q${25 + i * 22} 112 ${36 + i * 22} 96" fill="${i % 2 === 0 ? roofColor : roofHi}" stroke="#4A3525" stroke-width="2.2"/>`)
    .join('');

  const renderHangingLantern = (cx, delaySec = 0) => {
    const auraR = isNight ? 50 : isSunset ? 34 : 0;
    const auraOp = isNight ? (locked ? 0.35 : 0.92) : isSunset ? (locked ? 0.2 : 0.56) : 0;
    const bodyFill = isLit && !locked ? `url(#lanternLit-${uid})` : '#D93829';
    const filterCss =
      isLit && !locked
        ? `filter:drop-shadow(0 0 ${isNight ? 18 : 10}px rgba(255, 195, 70, ${isNight ? 0.98 : 0.72}));`
        : '';
    return `
      <g class="animate-lantern-sway" style="animation-delay:${delaySec}s;${filterCss}">
        ${
          auraR > 0
            ? `<circle class="animate-lantern-pulse" cx="${cx}" cy="144" r="${auraR}" fill="url(#lanternHalo-${uid})" opacity="${auraOp}" style="animation-delay:${delaySec}s;"/>`
            : ''
        }
        <line x1="${cx}" y1="108" x2="${cx}" y2="126" stroke="#4A3525" stroke-width="2.4"/>
        <rect x="${cx - 7}" y="125" width="14" height="5" rx="2" fill="#F2B749" stroke="#4A3525" stroke-width="2"/>
        <ellipse cx="${cx}" cy="144" rx="14.5" ry="16.5" fill="${bodyFill}" stroke="#4A3525" stroke-width="2.5"/>
        <path d="M${cx - 6} 129 Q${cx - 9} 144 ${cx - 6} 159" fill="none" stroke="rgba(74,53,37,0.35)" stroke-width="1.3"/>
        <path d="M${cx + 6} 129 Q${cx + 9} 144 ${cx + 6} 159" fill="none" stroke="rgba(74,53,37,0.35)" stroke-width="1.3"/>
        ${
          isLit && !locked
            ? `<ellipse cx="${cx}" cy="144" rx="7" ry="9" fill="#FFFBE6" opacity="${isNight ? 0.92 : 0.62}"/>
               <ellipse cx="${cx}" cy="143" rx="3.8" ry="5" fill="#FFFFFF" opacity="${isNight ? 0.95 : 0.65}"/>`
            : `<ellipse cx="${cx - 4}" cy="139" rx="3.2" ry="5.5" fill="#FFFDF7" opacity="0.28"/>`
        }
        <rect x="${cx - 7}" y="158" width="14" height="5" rx="2" fill="#F2B749" stroke="#4A3525" stroke-width="2"/>
        <line x1="${cx}" y1="163" x2="${cx}" y2="174" stroke="#D93829" stroke-width="2.6"/>
        <circle cx="${cx}" cy="175" r="2.2" fill="#F2B749" stroke="#4A3525" stroke-width="1"/>
      </g>
    `;
  };

  const lanternPositions = buildingId === 'shop' ? [46, 86, 234, 274] : [54, 266];
  const lanternPair = lanternPositions.map((cx, idx) => renderHangingLantern(cx, idx * 0.35)).join('');

  const titles = {
    license: '營業執照',
    teahouse: '茶館',
    shop: shopName,
    wholesale: '批發市場',
    petshop: '寵物店',
    robotshop: '機器人店',
    restaurant: '老街大飯店',
  };

  const wallColorById = {
    license: '#F4E7CC',
    teahouse: '#EFE0C9',
    shop: '#FAF0D9',
    wholesale: '#EAF4EC',
    petshop: '#FCE7F3',
    robotshop: '#E0F2FE',
    restaurant: '#FBE5D8',
  };
  const baseWallFill = wallColorById[buildingId] || '#FAF0D9';
  const wallFill = isNight ? `color-mix(in srgb, ${baseWallFill} 76%, #243056)` : baseWallFill;
  const upperWindowFill = isNight && !locked ? '#FFF6B8' : isSunset && !locked ? '#FFE89E' : '#FDE68A';
  const upperWindowFilter =
    isNight && !locked
      ? 'filter:drop-shadow(0 0 14px rgba(255, 224, 115, 0.92));'
      : isSunset && !locked
        ? 'filter:drop-shadow(0 0 7px rgba(255, 200, 100, 0.55));'
        : '';

  const signBg =
    buildingId === 'shop'
      ? '#5C3A21'
      : buildingId === 'wholesale'
        ? '#1B7A56'
        : buildingId === 'license'
          ? '#B45309'
          : buildingId === 'petshop'
            ? '#DB2777'
            : buildingId === 'robotshop'
              ? '#0284C7'
              : buildingId === 'restaurant'
                ? '#991B1B'
                : '#6D452B';

  const interiorSvg = renderBuildingInterior(buildingId, {
    uid,
    tier,
    hasCharm,
    charmInfo,
    upperWindowFilter,
    isNight,
    isLit,
    locked,
  });

  const seasonalDecorSvg = renderSeasonalRoofAndWallDecor(theme.id, isLit, isNight, locked);

  const nightSpillSvg =
    isLit && !locked
      ? `
      <ellipse cx="160" cy="396" rx="146" ry="30" fill="url(#floorSpill-${uid})" opacity="${isNight ? 0.85 : 0.45}"/>
      <polygon points="44,180 276,180 308,396 12,396" fill="url(#floorSpill-${uid})" opacity="${isNight ? 0.24 : 0.11}"/>
    `
      : '';

  const signLightsSvg =
    isLit && !locked
      ? `
      <circle cx="106" cy="118" r="${isNight ? 5 : 3.5}" fill="#FFFDE7" style="filter:drop-shadow(0 0 10px #FFE066);"/>
      <circle cx="214" cy="118" r="${isNight ? 5 : 3.5}" fill="#FFFDE7" style="filter:drop-shadow(0 0 10px #FFE066);"/>
    `
      : '';

  return `
    <svg viewBox="0 0 320 400" preserveAspectRatio="xMidYMax meet" style="width:100%;height:100%;display:block;overflow:visible;">
      <defs>
        <radialGradient id="warmShopGlow-${uid}" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stop-color="${isNight ? '#FFFFFF' : '#FFFBE8'}"/>
          <stop offset="52%" stop-color="${isNight ? '#FFF1A8' : '#FFE49E'}"/>
          <stop offset="100%" stop-color="${isNight ? '#F5B041' : '#E8A960'}"/>
        </radialGradient>
        <radialGradient id="lanternHalo-${uid}" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFFDE7" stop-opacity="0.95"/>
          <stop offset="32%" stop-color="#FFD54F" stop-opacity="0.65"/>
          <stop offset="68%" stop-color="#FF8C24" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="#FF6B00" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="lanternLit-${uid}" cx="50%" cy="48%" r="58%">
          <stop offset="0%" stop-color="#FFFBE0"/>
          <stop offset="38%" stop-color="#FFB74D"/>
          <stop offset="76%" stop-color="#EF4444"/>
          <stop offset="100%" stop-color="#B91C1C"/>
        </radialGradient>
        <radialGradient id="floorSpill-${uid}" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stop-color="#FFE680" stop-opacity="0.72"/>
          <stop offset="60%" stop-color="#FFB347" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="#FF922B" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- Upper second floor facade with wainscot molding -->
      <rect x="26" y="18" width="268" height="86" rx="12" fill="${wallFill}" stroke="#4A3525" stroke-width="3"/>
      <line x1="30" y1="90" x2="290" y2="90" stroke="rgba(74,53,37,0.18)" stroke-width="2"/>
      ${renderUpperFloorWindows(buildingId, upperWindowFill, upperWindowFilter, isLit, locked)}

      <!-- Curved eaves & clay roof tiles -->
      <path d="M6 98 Q160 64 314 98 L302 114 Q160 88 18 114 Z" fill="${roofColor}" stroke="#4A3525" stroke-width="3"/>
      ${roofTiles}

      <!-- Main Ground Floor Wall with subtle wooden wainscoting -->
      <rect x="20" y="110" width="280" height="272" rx="14" fill="${wallFill}" stroke="#4A3525" stroke-width="3"/>
      <rect x="36" y="330" width="248" height="46" fill="rgba(139, 91, 56, 0.14)"/>
      <line x1="36" y1="330" x2="284" y2="330" stroke="rgba(74,53,37,0.22)" stroke-width="2"/>

      <!-- Wooden Side Pillars with Brass Bases -->
      <rect x="20" y="110" width="16" height="272" rx="6" fill="#6D452B" stroke="#4A3525" stroke-width="2.5"/>
      <rect x="284" y="110" width="16" height="272" rx="6" fill="#6D452B" stroke="#4A3525" stroke-width="2.5"/>

      <!-- Ground Porch Deck with Plank Lines -->
      <rect x="12" y="374" width="296" height="24" rx="10" fill="#B8875A" stroke="#4A3525" stroke-width="3"/>
      <line x1="20" y1="386" x2="300" y2="386" stroke="rgba(74,53,37,0.28)" stroke-width="2"/>

      <!-- Bespoke Themed Storefront Interior & Street Props -->
      ${interiorSvg}
      ${nightSpillSvg}

      <!-- Carved Double-Border Signboard with Corner Brass Rivets -->
      <rect x="74" y="120" width="172" height="42" rx="14" fill="${signBg}" stroke="#4A3525" stroke-width="3" style="${isNight && !locked ? 'filter:drop-shadow(0 0 12px rgba(255,214,102,0.55));' : ''}"/>
      <rect x="80" y="125" width="160" height="32" rx="10" fill="none" stroke="rgba(253,230,138,0.55)" stroke-width="1.6"/>
      <circle cx="85" cy="130" r="2" fill="#F2B749"/>
      <circle cx="235" cy="130" r="2" fill="#F2B749"/>
      <circle cx="85" cy="152" r="2" fill="#F2B749"/>
      <circle cx="235" cy="152" r="2" fill="#F2B749"/>
      <text x="160" y="148" text-anchor="middle" font-size="20" font-weight="900" fill="${isNight && !locked ? '#FFF9DB' : '#FFFDF7'}" class="font-signboard">${escapeHtml(titles[buildingId] || shopName)}</text>
      ${signLightsSvg}

      <!-- Seasonal Roof/Wall Decorations & Glowing Hanging Lanterns -->
      ${seasonalDecorSvg}
      ${lanternPair}

      ${
        locked
          ? (() => {
              const parts = String(lockText || '').split(' · ');
              const line1 = parts.length > 1 ? parts[0] : '鎖定';
              const line2 = parts.length > 1 ? parts.slice(1).join(' · ') : String(lockText || '');
              return `<g>
              <rect x="34" y="176" width="252" height="198" rx="14" fill="rgba(71, 85, 105, 0.88)" stroke="#4A3525" stroke-width="3"/>
              <line x1="36" y1="204" x2="284" y2="204" stroke="#334155" stroke-width="3"/>
              <line x1="36" y1="232" x2="284" y2="232" stroke="#334155" stroke-width="3"/>
              <line x1="36" y1="260" x2="284" y2="260" stroke="#334155" stroke-width="3"/>
              <line x1="36" y1="288" x2="284" y2="288" stroke="#334155" stroke-width="3"/>
              <line x1="36" y1="316" x2="284" y2="316" stroke="#334155" stroke-width="3"/>
              <rect x="82" y="226" width="156" height="82" rx="16" fill="#FFFDF7" stroke="#4A3525" stroke-width="3"/>
              <text x="160" y="253" text-anchor="middle" font-size="18">🔒</text>
              <text x="160" y="275" text-anchor="middle" font-size="12.5" font-weight="900" fill="#C83E37">${escapeHtml(line1)}</text>
              <text x="160" y="294" text-anchor="middle" font-size="12" font-weight="900" fill="#4A3525">${escapeHtml(line2)}</text>
            </g>`;
            })()
          : ''
      }
    </svg>
  `;
}
