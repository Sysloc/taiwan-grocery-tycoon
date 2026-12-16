# Kiến trúc Dự án — 台灣雜貨店大亨 (v3.5 · 9-Stage TOCFL Empire)

## 1. Cấu trúc Thư mục (Tách bạch HTML / CSS / Vanilla ES6+ JS)

```text
c:\Users\mrtra\OneDrive\Desktop\game\
├── index.html                  # Khung HTML5 ngữ nghĩa (mount points + theme CSS link)
├── package.json                # Dependencies: pinyin-pro, idb-keyval; dev: vite, vitest, playwright
├── vite.config.js              # Proxy /api/taiwan-news, Atomic DB /api/local-db, copy themes, Vitest config
├── playwright.config.js        # Cấu hình Playwright E2E (baseURL: http://localhost:5173)
├── local_db/                   # (gitignored) Cơ sở dữ liệu ổ cứng tự động
│   └── jinlu_database.json
├── docs/
│   ├── require.md              # Đặc tả yêu cầu
│   ├── STRUCTURE.md            # Sơ đồ kiến trúc & schema DB
│   ├── PROGRESS.md             # Theo dõi tiến độ triển khai
│   ├── TEST_CASES.md           # Ma trận QA 38 test case (TC-01 – TC-38)
│   └── THEME_GUIDE.md          # Hướng dẫn thêm chủ đề mùa mới
├── tests/
│   ├── unit/
│   │   └── gameLogic.test.js   # Bộ unit test Vitest (15 specs phủ TC-01..TC-38)
│   └── e2e/
│       └── fullGameFlow.spec.js# Bộ E2E Playwright (Zero-scroll, Onboarding, Roadmap, Settings)
├── css/
│   ├── core/
│   │   ├── base.css            # Reset, font chữ, CSS variable tokens (--font-scale/--font-weight), @keyframes
│   │   ├── layout.css          # 100vw×100dvh lock, HUD responsive (900px–1920px), 4-zone shop, modal layout
│   │   └── components.css      # Nút 3D, khung gỗ/giấy da, kệ/tủ lạnh, story cutscene, roadmap & archive cards
│   └── themes/
│       ├── christmas.css       # Mùa Đông (Mặc định): Tuyết rơi, bầu trời đêm đông, thông Noel
│       ├── lunar-new-year.css  # Mùa Xuân / Tết Nguyên Đán: Đỏ hoàng kim, hoa đào, câu đối
│       ├── summer.css          # Mùa Hạ: Đom đóm, bầu trời xanh trong, chuông gió
│       ├── autumn.css          # Mùa Thu: Lá phong rơi, ánh trăng Trung Thu ấm áp
│       └── classic-sunset.css  # Hoàng hôn Phố Cổ: Trời cam vàng, bụi nắng ấm áp
└── js/
    ├── main.js                 # Khởi động app, hydrate DB, scroll/focus guards, render loop & partial sync
    ├── themes/
    │   ├── christmas.theme.js
    │   ├── lunar.theme.js
    │   ├── summer.theme.js
    │   ├── autumn.theme.js
    │   ├── sunset.theme.js
    │   └── themeRegistry.js    # applySeasonalTheme, 7-day 4-season cycle & Day-to-Night phase mapping
    ├── data/
    │   ├── categories.js       # 16 nhóm hàng xuyên suốt GĐ1–GĐ9 & bảng lượng từ
    │   ├── vocabulary.js       # 72 từ vựng cốt lõi Phồn thể + gói Ngày 1 (8 món)
    │   ├── extraVocabulary.js  # Từ vựng mở rộng GĐ3–GĐ9 (tổng 90+ sản phẩm Phồn thể)
    │   ├── radicals.js         # Dữ liệu chiết tự bộ thủ & mẹo ghi nhớ
    │   ├── customers.js        # Danh sách khách mua hàng & câu gọi mẫu
    │   ├── quests.js           # 12 mẫu 今日任務 + sinh 3 nhiệm vụ ngẫu nhiên + 開運擺飾 theo mùa
    │   ├── avatarOptions.js    # Từ vựng tạo hình nhân vật (外貌, 服飾, 配飾)
    │   ├── narrative.js        # 9 Giai đoạn TOCFL (Pre-A1→C2), 9 Chương cốt truyện, 6 NPC, sự kiện, báo offline
    │   └── highTierScenarios.js# 派生詞網 Compound Web (20+ gốc), kịch bản Livestream GĐ7 & hợp đồng B2B GĐ8
    ├── core/
    │   ├── state.js            # Observable store, GĐ1→GĐ9 auto-advance, TOCFL 3-layer calc, Hard Reset save guard
    │   ├── localDb.js          # Hybrid sync: Disk DB (/api/local-db) + IndexedDB (idb-keyval)
    │   ├── soundEngine.js      # Web Audio Lo-Fi Rhodes BGM/SFX master GainNodes + zh-TW Speech Synthesis
    │   ├── typography.js       # Điều khiển --font-scale / --font-weight trực tiếp không giật hình
    │   ├── format.js           # Định dạng NT$, đồng hồ ca làm, câu đặt hàng Phồn thể
    │   ├── numbers.js          # Đọc số tiền Đài Loan dùng 塊 / 萬 & tính chiết khấu Trung Hoa (七折/八五折)
    │   └── liveNews.js         # Fetch /api/taiwan-news + pinyin-pro parser & fallback offline
    └── ui/
        ├── svgArt.js           # SVG Phúc Thỏ (theo mùa/vương miện GĐ9), Avatar, Khách, Quầy chợ sỉ, Bầu trời
        ├── buildingFacades.js  # Mặt tiền kiến trúc 7 công trình phố cổ & bảng khoá tầng
        ├── itemIcons.js        # Thư viện icon SVG gradient cho toàn bộ 90+ món hàng & 16 nhóm
        ├── hudView.js          # Thanh HUD nổi 1 hàng đáp ứng (900px–1920px) + TOCFL & bảng hiệu GĐ1–GĐ9
        ├── streetView.js       # Phố cổ 7 nhà, lớp CTA z-index cao, 5 NPC chống chồng thẻ tên, TeaHouse/PetShop/License
        ├── marketView.js       # Chợ đầu mối (Ngày 1 8 món, Ngày 2+ 5 món, Quiz 4 dạng, đồng bộ SL Bước 3→4)
        ├── shopView.js         # Bán hàng 4 khu zero-scroll, luồng khách L→R, 收銀台, đổi món hết hàng, bắt trộm
        ├── ledgerView.js       # 今日帳本, 3 bậc SRS, Canvas 刮刮樂, sang ngày mới & thu nhập xuất khẩu thụ động
        ├── day0View.js         # Khoá nhập môn Ngày 0 (4 bước: Thanh điệu, Số đếm 塊, 5 Bộ thủ, Bán thử)
        ├── storyCutsceneView.js# Cutscene 9 Chương minh hoạ, Lộ trình 9 Giai Đoạn (九階藍圖) & 老街編年史 Archive
        ├── livestreamView.js   # Phòng Livestream GĐ7 (直播帶貨, thanh 信任度, đọc giá & ứng xử tin đồn)
        ├── b2bContractView.js  # Đàm phán Xuất khẩu B2B GĐ8 (貿易總部, chiết khấu 七折/八五折, đơn vị 萬)
        └── modalsView.js       # Welcome, Tạo nhân vật, Lì xì, Nhiệm vụ, Sổ từ 3 tầng, Báo, Cài đặt (in-place zero-jitter)
```

## 2. Sơ đồ Phụ thuộc Module

```mermaid
flowchart TD
  HTML["index.html"] --> MAIN["js/main.js"]
  HTML --> CORE_CSS["css/core/*.css"]
  HTML --> THEME_CSS["css/themes/*.css"]
  MAIN --> STATE["js/core/state.js"]
  MAIN --> REG["js/themes/themeRegistry.js"]
  MAIN --> NEWS["js/core/liveNews.js"]
  MAIN --> TYPO["js/core/typography.js"]
  MAIN --> VIEWS["js/ui/*View.js"]
  STATE --> DB["js/core/localDb.js"]
  STATE --> QUESTS["js/data/quests.js"]
  STATE --> DATA["js/data/*.js"]
  VIEWS --> SVG["js/ui/svgArt.js & buildingFacades.js & itemIcons.js"]
  VIEWS --> SOUND["js/core/soundEngine.js"]
  VIEWS --> NUM["js/core/numbers.js"]
  VIEWS --> REG
```

## 3. Schema Cơ sở dữ liệu Ổ cứng (`local_db/jinlu_database.json`)

```json
{
  "meta": { "version": 2, "lastSavedAt": "ISO8601", "storeName": "台灣雜貨店大亨" },
  "player": {
    "money": 1500,
    "day": 1,
    "timeMinutes": 540,
    "reputation": 0,
    "rating": 3.0,
    "storeStage": 1,
    "avatar": {},
    "hiredSecurity": false,
    "hasCreatedCharacter": true,
    "hasReceivedStartupGrant": true
  },
  "vocabulary_mastery": {
    "bubble_tea": {
      "encounterCount": 2,
      "correctCount": 2,
      "masteryLevel": "familiar",
      "lastReviewedDay": 1
    }
  },
  "inventory": { "bubble_tea": 5 },
  "narrative": {
    "currentChapter": 1,
    "seenChapters": [1],
    "npcAffinities": {},
    "completedQuests": [],
    "readNewsIds": [],
    "unlockedLore": [],
    "activeDailyEventId": "heatwave_drinks",
    "seenGrammarTips": []
  },
  "quests": {
    "dailyQuests": [],
    "chestClaimedToday": false,
    "dailyStreak": 0,
    "unlockedLuckyCharms": []
  },
  "theme": { "activeThemeId": "christmas" },
  "tocfl": {
    "newsReadCount": 0,
    "greetingsCount": 0,
    "livestreamsCompleted": 0,
    "b2bContractsSigned": 0,
    "passiveExportIncomeDaily": 0,
    "signedContractIds": [],
    "completedLivestreamIds": []
  },
  "snapshot": {
    "showZhuyin": true,
    "phoneticMode": "both",
    "hasCompletedDay0": true,
    "hasApprenticeBadge": false,
    "soundEnabled": true,
    "bgmVolume": 0.6,
    "sfxVolume": 0.8,
    "voiceVolume": 1.0,
    "vibrationEnabled": true,
    "gameSpeed": 1,
    "fontScale": 1.0,
    "fontWeight": 800,
    "customShopName": "",
    "currentScreen": "street",
    "morningBriefingSeenToday": false,
    "unlockedCategories": ["fruits", "drinks"],
    "examTakenToday": false,
    "hasRestockedToday": false,
    "shopOpenCompletedToday": false,
    "yesterdaySales": {},
    "todayNewItems": [],
    "todayReport": null,
    "liveNews": null,
    "pendingChapterCutscene": null
  }
}
```
