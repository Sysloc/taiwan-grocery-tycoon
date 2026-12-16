import { expect, test } from '@playwright/test';

const SWEEP_VIEWPORTS = [
  { name: 'Desktop 1440x900', width: 1440, height: 900 },
  { name: 'Desktop 1280x720', width: 1280, height: 720 },
  { name: 'Split Pane 862x700', width: 862, height: 700 },
  { name: 'iPad Mini 768x1024', width: 768, height: 1024 },
];

async function assertStrictViewportLock(page, label) {
  const dims = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    sh: document.documentElement.scrollHeight,
    ch: document.documentElement.clientHeight,
  }));
  expect(dims.sw, `${label}: scrollWidth ${dims.sw} > clientWidth ${dims.cw}`).toBeLessThanOrEqual(dims.cw);
  expect(dims.sh, `${label}: scrollHeight ${dims.sh} > clientHeight ${dims.ch}`).toBeLessThanOrEqual(dims.ch);
}

async function assertModalFitsViewport(page, modalSelector, label) {
  const rect = await page.locator(modalSelector).first().boundingBox();
  const vp = page.viewportSize();
  expect(rect, `${label}: modal not rendered`).not.toBeNull();
  expect(rect.x, `${label}: modal clipped left`).toBeGreaterThanOrEqual(-1);
  expect(rect.y, `${label}: modal clipped top`).toBeGreaterThanOrEqual(-1);
  expect(rect.x + rect.width, `${label}: modal clipped right`).toBeLessThanOrEqual(vp.width + 2);
  expect(rect.y + rect.height, `${label}: modal clipped bottom`).toBeLessThanOrEqual(vp.height + 2);
}

test.describe('Deep QA Stress & Resilience E2E Audit (v1.0.0 Pre-Release Gate)', () => {
  test.describe.configure({ mode: 'serial' });

  test('Viewport & Modal Zero-Defect Sweep (1440x900, 1280x720, 862x700, 768x1024), Day 0, Shift Speed/Auto-Pause & Ledger', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const asset404s = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('ERR_NAME_NOT_RESOLVED')) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('response', (resp) => {
      if (resp.status() === 404 && resp.url().startsWith('http://localhost:5173/')) {
        asset404s.push(resp.url());
      }
    });

    await page.request.delete('http://localhost:5173/api/local-db');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Onboard through Day 0 modal (verify Day 0 zero overflow at 1440x900 & 862x700)
    await page.locator('[data-modal-action="play-now"]').click();
    await page.locator('[data-modal-action="creator-done"]').click();
    await page.locator('[data-proficiency="beginner"]').click();
    await expect(page.locator('[data-d0="skip"]')).toBeVisible();
    for (const vp of SWEEP_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertStrictViewportLock(page, `Day0 @ ${vp.name}`);
      await assertModalFitsViewport(page, '.modal-card', `Day0 modal @ ${vp.name}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-d0="skip"]').click();
    await page.locator('[data-modal-action="grant-go-market"]').click();
    await page.locator('[data-story-action="finish-cutscene"]').click();
    const closeIntro = page.locator('[data-action="close-day1-intro"]');
    if (await closeIntro.isVisible()) await closeIntro.click();

    // 2. Sweep all primary modals across all 4 desktop/split/tablet viewports
    const modalSweep = [
      { open: '[data-action="open-notebook"]', card: '.modal-card', close: '[data-modal-action="close-modal"]', name: '生詞本' },
      { open: '[data-action="open-roadmap"]', card: '.roadmap-modal-shell', close: '[data-roadmap-action="close"]', name: '九階商業帝國藍圖' },
      { open: '[data-action="open-newspaper"]', card: '#newspaper-modal-card', close: '[data-modal-action="close-modal"]', name: '老街日報' },
      { open: '[data-action="open-settings"]', card: '#settings-modal-card', close: '[data-modal-action="close-modal"]', name: '設定' },
    ];
    for (const m of modalSweep) {
      await page.locator(m.open).first().click();
      await expect(page.locator(m.card)).toBeVisible();
      await expect(page.locator(m.card)).toHaveAttribute('role', 'dialog');
      await expect(page.locator(m.card)).toHaveAttribute('aria-modal', 'true');
      for (const vp of SWEEP_VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await assertStrictViewportLock(page, `${m.name} @ ${vp.name}`);
        await assertModalFitsViewport(page, m.card, `${m.name} @ ${vp.name}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      if (m.name === '生詞本') {
        await page.locator('[data-nb-cat="weak"]').click();
        await expect(page.locator('#modal-root')).toContainText('Ôn từ hay nhầm');
      }
      // Verify P2.2 Escape key closes dismissible modals cleanly
      await page.keyboard.press('Escape');
      await expect(page.locator(m.card)).toBeHidden();
    }

    // 2b. Verify Street Dialogue overlay z-index strictly above building CTA strip & strictly below Top HUD
    await page.locator('[data-action="back-street"]').click();
    await expect(page.locator('.fullscreen-street-stage')).toBeVisible();
    const zLayers = await page.evaluate(() => {
      const ctaZ = Number(getComputedStyle(document.querySelector('.street-cta-overlay-strip')).zIndex);
      const dlgZ = Number(getComputedStyle(document.querySelector('#street-dialogue-overlay')).zIndex);
      const hudZ = Number(getComputedStyle(document.querySelector('#app-hud')).zIndex);
      const visibleBubbles = document.querySelectorAll('#active-street-speech-bubble:not(.hidden)').length;
      return { ctaZ, dlgZ, hudZ, visibleBubbles };
    });
    expect(zLayers.dlgZ).toBeGreaterThan(zLayers.ctaZ);
    expect(zLayers.dlgZ).toBeLessThan(zLayers.hudZ);
    expect(zLayers.visibleBubbles).toBeLessThanOrEqual(1);
    await page.locator('[data-enter="wholesale"]').click();
    await expect(page.getByText('步驟一：購物單')).toBeVisible({ timeout: 10000 });

    // 3. Complete Day 1 Market -> Enter Shop -> Verify Speed Pill (⏸ | 1× | 1.5×) & Modal Auto-Pause
    for (const uncheckId of ['banana', 'orange', 'watermelon', 'fresh_milk']) {
      const btn = page.locator(`[data-toggle-new="${uncheckId}"]`);
      if (await btn.isVisible()) await btn.click();
    }
    await page.locator('[data-action="start-market"]').click();
    for (const id of ['apple', 'mineral_water', 'bubble_tea', 'coffee']) {
      await page.locator('[data-action="to-quiz"]').click();
      await page.locator(`[data-quiz-pick="${id}"]`).click();
      await expect(page.locator('[data-pick-qty="1"]')).toBeVisible({ timeout: 5000 });
      await page.locator('[data-pick-qty="1"]').click();
    }
    await page.locator('[data-action="confirm-purchase"]').click();
    await expect(page.locator('.shop-four-zone-grid')).toBeVisible();
    const grammarBtn = page.locator('[data-close-grammar]');
    if (await grammarBtn.isVisible()) await grammarBtn.click();

    // Mark grid DOM node to verify speed pill toggles in-place with ZERO full shop teardown
    await page.evaluate(() => {
      document.querySelector('.shop-four-zone-grid').__keepNode = true;
    });
    await page.locator('[data-shop-speed="0"]').click();
    await expect(page.locator('#shop-pause-indicator')).toContainText('⏸');
    const clockPausedStart = await page.locator('#shop-clock-label').textContent();
    await page.waitForTimeout(550);
    const clockPausedEnd = await page.locator('#shop-clock-label').textContent();
    expect(clockPausedEnd).toBe(clockPausedStart);

    await page.locator('[data-shop-speed="1.5"]').click();
    await page.locator('[data-shop-speed="1"]').click();
    const gridSurvived = await page.evaluate(() => Boolean(document.querySelector('.shop-four-zone-grid')?.__keepNode));
    expect(gridSurvived).toBe(true);

    // Open 生詞本 modal -> verify shift clock auto-pauses while modal is open
    await page.locator('[data-action="open-notebook"]').click();
    const clockModalStart = await page.locator('#shop-clock-label').textContent();
    await page.waitForTimeout(550);
    const clockModalEnd = await page.locator('#shop-clock-label').textContent();
    expect(clockModalEnd).toBe(clockModalStart);
    await page.locator('[data-modal-action="close-modal"]').click();

    // 4. Close shop early -> Verify two-column 今日帳本 across viewports
    const closeShopBtn = page.locator('[data-action="close-shop"]');
    await closeShopBtn.click();
    if (await closeShopBtn.isVisible()) {
      await closeShopBtn.click(); // confirm early close if unpaid shopper already entered
    }
    await expect(page.getByText('今日帳本')).toBeVisible({ timeout: 5000 });
    for (const vp of SWEEP_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await assertStrictViewportLock(page, `今日帳本 @ ${vp.name}`);
    }

    await page.request.delete('http://localhost:5173/api/local-db');
    expect(asset404s).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Cloud Static Mode Fallback (offline /api/* -> IndexedDB + fallback_news + local clock) & UI Hard Reset Reload Persistence', async ({
    page,
  }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // Simulate static cloud deployment (Vercel/Cloudflare/Netlify) where /api/* returns 404
    await page.route('**/api/**', async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'text/plain',
        body: 'Not Found (Static Host Simulation)',
      });
    });

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');

    // 1. Onboard & claim NT$1,500 Startup Grant in Cloud Static Mode
    await expect(page.locator('[data-modal-action="play-now"]')).toBeVisible();
    await page.locator('[data-modal-action="play-now"]').click();
    await page.locator('[data-modal-action="creator-done"]').click();
    await page.locator('[data-proficiency="beginner"]').click();
    await page.locator('[data-d0="skip"]').click();
    await page.locator('[data-modal-action="grant-go-market"]').click();
    await page.locator('[data-story-action="finish-cutscene"]').click();
    const closeIntro = page.locator('[data-action="close-day1-intro"]');
    if (await closeIntro.isVisible()) await closeIntro.click();

    // Wait for debounced IndexedDB + localStorage persistence
    await page.waitForTimeout(750);

    // Verify Settings shows Cloud Static Mode & 老街日報 renders fallback_news.js articles cleanly
    await page.locator('[data-action="open-settings"]').click();
    await expect(page.locator('#set-save-status-text')).toContainText('Cloud Static');
    await page.locator('[data-modal-action="close-modal"]').click();

    await page.locator('[data-action="open-newspaper"]').click();
    await expect(page.locator('#newspaper-modal-card')).toContainText('VnExpress Việt Nam');
    await expect(page.locator('#newspaper-modal-card')).toContainText('越南咖啡出口創新高');
    await page.locator('[data-modal-action="close-modal"]').click();

    // 2. Reload page in Cloud Static Mode -> progress (NT$1,500) must survive via IndexedDB/localStorage!
    await page.reload();
    if (await closeIntro.isVisible()) await closeIntro.click();
    await expect(page.locator('#app-hud')).toContainText('NT$1,500');
    await expect(page.locator('#app-hud')).toContainText('Pre-A1');
    await expect(page.locator('#app-hud')).toContainText('0字');

    // 3. Trigger UI Hard Reset in 設定 -> reload page -> confirm fresh Welcome & clean Day 1 state!
    await page.locator('[data-action="open-settings"]').click();
    await page.locator('[data-modal-action="ask-reset"]').click();
    await page.locator('[data-modal-action="confirm-reset"]').click();
    await expect(page.locator('[data-modal-action="play-now"]')).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-modal-action="play-now"]')).toBeVisible();

    // Re-onboard through Grant & verify exact clean Day 1 KPIs
    await page.locator('[data-modal-action="play-now"]').click();
    await page.locator('[data-modal-action="creator-done"]').click();
    await page.locator('[data-proficiency="beginner"]').click();
    await page.locator('[data-d0="skip"]').click();
    await page.locator('[data-modal-action="grant-go-market"]').click();
    await page.locator('[data-story-action="finish-cutscene"]').click();
    if (await closeIntro.isVisible()) await closeIntro.click();

    await expect(page.locator('#app-hud')).toContainText('Pre-A1');
    await expect(page.locator('#app-hud')).toContainText('0字');
    await expect(page.locator('#app-hud')).toContainText('GĐ1');

    await page.locator('[data-action="open-roadmap"]').first().click();
    await expect(page.locator('.roadmap-modal-shell')).toContainText(
      'Chỉ tiêu hoàn thành GĐ1 (Đạt 100% để mở GĐ2 · 便利商店):'
    );
    await expect(page.locator('.roadmap-modal-shell')).toContainText('Uy tín: 0 / 700');
    await expect(page.locator('.roadmap-modal-shell')).toContainText('Vốn: NT$1,500 / NT$2,000');
    await expect(page.locator('.roadmap-modal-shell')).toContainText('Từ vựng TOCFL 3 tầng: 0 / 150 từ');

    expect(pageErrors).toEqual([]);
  });
});
