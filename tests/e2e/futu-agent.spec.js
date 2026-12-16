import { expect, test } from '@playwright/test';

async function assertZeroOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    sh: document.documentElement.scrollHeight,
    ih: window.innerHeight,
  }));
  expect(dims.sw, `${label}: horizontal overflow (${dims.sw} > ${dims.iw})`).toBeLessThanOrEqual(dims.iw);
  expect(dims.sh, `${label}: vertical overflow (${dims.sh} > ${dims.ih})`).toBeLessThanOrEqual(dims.ih);
}

async function onboardToMarket(page) {
  await page.locator('[data-modal-action="play-now"]').click();
  await page.locator('[data-modal-action="creator-done"]').click();
  await page.locator('[data-proficiency="beginner"]').click();
  await page.locator('[data-d0="skip"]').click();
  await page.locator('[data-modal-action="grant-go-market"]').click();
  await page.locator('[data-story-action="finish-cutscene"]').click();
  const closeIntro = page.locator('[data-action="close-day1-intro"]');
  if (await closeIntro.isVisible()) await closeIntro.click();
  await expect(page.getByText('批發市場')).toBeVisible();
}

test.describe('福兔 AI Assistant (問福兔) — Desktop & Mobile E2E Verification', () => {
  test.describe.configure({ mode: 'serial' });

  test('Desktop (1366x768): open 🐰 問福兔, run offline-fallback quick prompt, zero overflow, zero errors & Escape close', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('ERR_NAME_NOT_RESOLVED')) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.request.delete('http://localhost:5173/api/local-db');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');

    await onboardToMarket(page);

    // Open 福兔 AI slide-over drawer from Top HUD
    const futuBtn = page.locator('[data-action="open-futu"]');
    await expect(futuBtn).toBeVisible();
    await futuBtn.click();

    const drawer = page.locator('#futu-drawer-panel');
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute('role', 'dialog');
    await assertZeroOverflow(page, 'Desktop 1366x768 福兔 Drawer Open');

    // Trigger Market contextual quick prompt -> offline fallback restock proposal
    await page.locator('[data-futu-chip="propose_restock_cart"]').click();
    await expect(drawer).toContainText('Chế độ Ngoại tuyến');
    await expect(drawer).toContainText('Điền sẵn vào giỏ');
    await assertZeroOverflow(page, 'Desktop 1366x768 福兔 Restock Reply');

    // Apply cart proposal (never auto-spends money!)
    await page.locator('[data-futu-apply-cart]').first().click();
    await expect(drawer).toContainText('Đã điền sẵn vào giỏ');

    // Also test inline 3-question weak-word drill via quick reply
    await page.locator('#futu-chat-input').fill('Đố nhanh 3 từ hay nhầm');
    await page.locator('#futu-chat-form button[type="submit"]').click();
    await expect(drawer).toContainText('Đố nhanh SRS');
    await assertZeroOverflow(page, 'Desktop 1366x768 福兔 Drill Card');

    // Close cleanly via Escape
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    // Verify optional collapsible BYOK setting in 設定
    await page.locator('[data-action="open-settings"]').click();
    await expect(page.locator('#set-byok-details')).toBeVisible();
    await page.locator('#set-byok-details summary').click();
    await expect(page.locator('#set-futu-byok-input')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.request.delete('http://localhost:5173/api/local-db');
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile (393x852 iPhone 15 Pro): open 🐰 問福兔 bottom sheet, run offline prompt, zero overflow, zero errors & Escape close', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('ERR_NAME_NOT_RESOLVED')) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.request.delete('http://localhost:5173/api/local-db');
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/');

    await onboardToMarket(page);

    // Open 福兔 AI bottom sheet from Mobile Top HUD
    const futuBtn = page.locator('[data-action="open-futu"]');
    await expect(futuBtn).toBeVisible();
    await futuBtn.click();

    const drawer = page.locator('#futu-drawer-panel');
    await expect(drawer).toBeVisible();
    await assertZeroOverflow(page, 'Mobile 393x852 福兔 Bottom Sheet Open');

    // Trigger contextual explain_word_taiwan quick prompt
    await page.locator('[data-futu-chip="explain_word_taiwan"]').click();
    await expect(drawer).toContainText('Chế độ Ngoại tuyến');
    await expect(drawer.locator('[data-futu-speak]').first()).toBeVisible();
    await assertZeroOverflow(page, 'Mobile 393x852 福兔 Study Card');

    // Close cleanly via Escape
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();

    await page.request.delete('http://localhost:5173/api/local-db');
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
