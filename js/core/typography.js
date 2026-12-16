// Live global Typography controller (Font Size Scale + Font Weight)

const FONT_WEIGHT_LABELS = {
  500: '500 · Mảnh nhẹ',
  600: '600 · Vừa',
  700: '700 · Đậm vừa',
  800: '800 · Đậm rõ',
  900: '900 · Siêu đậm',
};

export function getFontWeightLabel(weight = 800) {
  const rounded = Math.max(500, Math.min(900, Math.round(Number(weight) / 100) * 100));
  return FONT_WEIGHT_LABELS[rounded] || `${rounded}`;
}

let activeFontScale = 1.0;
let activeFontWeight = 800;
let observerAttached = false;
let observerRaf = 0;

function scaleContainerFonts(box, scale) {
  if (!box) return;
  const nodes = box.querySelectorAll('[style*="font-size"], [data-orig-fs]');
  for (const el of nodes) {
    if (el instanceof SVGElement) continue;
    let orig = Number(el.dataset.origFs);
    if (!orig) {
      const match = String(el.style.fontSize || '').match(/^([\d.]+)px$/);
      if (!match) continue;
      orig = Number(match[1]);
      if (!Number.isFinite(orig) || orig <= 0) continue;
      el.dataset.origFs = String(orig);
    }
    const nextPx = scale === 1 ? orig : Math.round(orig * scale * 10) / 10;
    const nextStr = `${nextPx}px`;
    if (el.style.fontSize !== nextStr) {
      el.style.fontSize = nextStr;
    }
  }
}

export function initTypographyObserver() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined' || observerAttached) {
    return;
  }
  observerAttached = true;
  const targets = [
    document.getElementById('app-hud'),
    document.getElementById('street-viewport'),
    document.getElementById('modal-root'),
    document.getElementById('futu-drawer-root'),
  ].filter(Boolean);

  const observer = new MutationObserver(() => {
    if (activeFontScale === 1) return;
    if (observerRaf) return;
    observerRaf = window.requestAnimationFrame(() => {
      observerRaf = 0;
      for (const box of targets) scaleContainerFonts(box, activeFontScale);
    });
  });

  for (const box of targets) {
    observer.observe(box, { childList: true, subtree: true });
  }
}

export function applyTypographyPreview(fontScale = 1.0, fontWeight = 800, previewEl = null) {
  if (typeof document === 'undefined') return;
  const scale = Math.max(0.85, Math.min(1.5, Number(fontScale) || 1.0));
  const weight = Math.max(500, Math.min(900, Math.round((Number(fontWeight) || 800) / 100) * 100));
  activeFontScale = scale;
  activeFontWeight = weight;
  const stroke = weight >= 900 ? '0.45px' : weight >= 800 ? '0.2px' : '0px';

  const root = document.documentElement;
  root.style.setProperty('--user-font-scale', String(scale));
  root.style.setProperty('--font-scale', String(scale));
  root.style.setProperty('--user-font-weight', String(weight));
  root.style.setProperty('--font-weight', String(weight));
  root.style.setProperty('--user-hanzi-stroke', stroke);

  if (previewEl) {
    scaleContainerFonts(previewEl, scale);
  }
}

export function applyTypographyToDom(fontScale = 1.0, fontWeight = 800) {
  if (typeof document === 'undefined') return;
  const scale = Math.max(0.85, Math.min(1.5, Number(fontScale) || 1.0));
  const weight = Math.max(500, Math.min(900, Math.round((Number(fontWeight) || 800) / 100) * 100));
  activeFontScale = scale;
  activeFontWeight = weight;
  const stroke = weight >= 900 ? '0.45px' : weight >= 800 ? '0.2px' : '0px';

  const root = document.documentElement;
  root.style.setProperty('--user-font-scale', String(scale));
  root.style.setProperty('--font-scale', String(scale));
  root.style.setProperty('--user-font-weight', String(weight));
  root.style.setProperty('--font-weight', String(weight));
  root.style.setProperty('--user-hanzi-stroke', stroke);

  // Scale all inline px font-sizes cleanly across HUD, main viewport, and modals
  const containers = [
    document.getElementById('app-hud'),
    document.getElementById('street-viewport'),
    document.getElementById('modal-root'),
    document.getElementById('futu-drawer-root'),
  ].filter(Boolean);

  for (const box of containers) {
    scaleContainerFonts(box, scale);
  }
}
