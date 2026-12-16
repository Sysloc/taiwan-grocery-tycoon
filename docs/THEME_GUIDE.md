# Hướng dẫn Thêm Chủ đề Mùa Mới (`THEME_GUIDE.md`)

Kiến trúc giao diện mùa của **台灣雜貨店大亨** được thiết kế theo cơ chế **Pluggable CSS + Metadata Descriptor**. Bạn có thể thêm một chủ đề mới (ví dụ: **Tết Trung Thu · `mid-autumn` · 中秋節**) mà **không cần sửa `index.html` hay bất kỳ file nào trong `js/core/`**.

---

## Bước 1: Tạo file biến CSS (`css/themes/mid-autumn.css`)

Tạo file `css/themes/mid-autumn.css` và khai báo đầy đủ các biến màu cốt lõi đang được `css/core/base.css` và `css/core/components.css` sử dụng:

```css
/* css/themes/mid-autumn.css */
:root {
  --sky-top: #1A1F4D;
  --sky-mid: #2C3670;
  --sky-bottom: #534678;
  --panel-bg: #FBF2DC;
  --panel-bg-alt: #F4E7C5;
  --wood-primary: #633F24;
  --wood-dark: #3B2313;
  --wood-light: #8C5B37;
  --ink-outline: #3B2313;
  --accent-main: #D97706;
  --accent-jade: #1B7A56;
  --accent-gold: #FDE68A;
  --glow-color: rgba(253, 224, 71, 0.72);
  --road-top: #9B856E;
  --road-bottom: #6E5B4B;
  --roof-base: #1E3A5F;
  --roof-highlight: #325C8C;
  --page-bg: #FAF0D7;
}
```

> Lưu ý: Khi build production (`npm run build`), `vite.config.js` tự động sao chép toàn bộ `css/themes/*.css` sang `dist/css/themes/`.

---

## Bước 2: Tạo file mô tả JavaScript (`js/themes/midAutumn.theme.js`)

Tạo module cấu hình hiệu ứng hạt rơi, dây đèn trang trí, phụ kiện mặt tiền tiệm và trang phục cho linh vật **Phúc Thỏ (`福兔`)**:

```js
// js/themes/midAutumn.theme.js
export const midAutumnTheme = {
  id: 'mid-autumn',
  cssHref: './css/themes/mid-autumn.css',
  labelHanzi: '中秋節',
  labelVi: 'Tết Trung Thu',
  badgeEmoji: '🥮',
  skyBackdrop: {
    celestial: 'full-moon', // 'crescent-stars' | 'imperial-sun' | 'sunset-sun' | 'full-moon'
  },
  lights: {
    kind: 'lanterns',
    colors: ['#F59E0B', '#D93829', '#FDE68A'],
  },
  particles: {
    kind: 'petals', // 'snow' | 'petals-coins' | 'sunset-dust' | 'petals'
    count: 20,
    colors: ['#FDE68A', '#FDBA74'],
  },
  shopDecor: {
    prop: 'moon-lanterns',
    couplets: false,
    luckyCharmHanzi: '玉兔賞月燈',
    luckyCharmVi: 'Đèn Thỏ Ngọc Trăng Rằm',
  },
  mascot: {
    outfit: 'classic',
    bubbleHanzi: '中秋快樂！',
  },
};
```

---

## Bước 3: Đăng ký vào `js/themes/themeRegistry.js`

Mở `js/themes/themeRegistry.js`, import `midAutumnTheme` và thêm vào danh sách `THEMES`:

```js
import { midAutumnTheme } from './midAutumn.theme.js';

export const THEMES = [
  christmasTheme,
  lunarTheme,
  sunsetTheme,
  midAutumnTheme,
];
```

Ngay lập tức, chủ đề **Tết Trung Thu (`中秋節`)** sẽ tự động xuất hiện trong mục **"Đổi giao diện mùa (季節主題)"** ở hộp thoại Cài đặt (`⚙️`), đổi màu bầu trời, dây đèn, hạt rơi và trang phục Phúc Thỏ trực tiếp không cần tải lại trang!
