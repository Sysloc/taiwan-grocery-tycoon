import { expect, test } from '@playwright/test';

const MOBILE_VIEWPORTS = [
  { name: 'iPhone SE', width: 375, height: 667 },
  { name: 'iPhone 15 Pro', width: 393, height: 852 },
  { name: 'iPhone 15 Pro Landscape', width: 852, height: 393 },
  { name: 'Pixel 7', width: 412, height: 915 },
  { name: 'iPad Mini', width: 768, height: 1024 },
];

async function assertZeroViewportOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    sh: document.documentElement.scrollHeight,
    ih: window.innerHeight,
  }));
  expect(dims.sw, `${label}: horizontal overflow (${dims.sw} > ${dims.iw})`).toBeLessThanOrEqual(dims.iw);
  expect(dims.sh, `${label}: vertical overflow (${dims.sh} > ${dims.ih})`).toBeLessThanOrEqual(dims.ih);
}

test.describe('Mobile Responsive & Touch Flow Audit (5 Devices)', () => {
  test.describe.configure({ mode: 'serial' });

  for (const vp of MOBILE_VIEWPORTS) {
    test(`${vp.name} (${vp.width}x${vp.height}): zero overflow, zero errors & full touch flow`, async ({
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

      // Isolate /api/local-db per device test so lingering writes or open host tabs never leak between viewports
      let memDb = null;
      await page.route('**/api/local-db', async (route) => {
        const method = route.request().method().toUpperCase();
        if (method === 'GET') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(memDb ? { exists: true, database: memDb } : { exists: false }),
          });
        } else if (method === 'POST') {
          try {
            memDb = JSON.parse(route.request().postData() || 'null');
          } catch {
            memDb = null;
          }
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true, savedAt: new Date().toISOString() }),
          });
        } else if (method === 'DELETE') {
          memDb = null;
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true, deleted: true }),
          });
        } else {
          await route.continue();
        }
      });

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');

      // 1. Welcome -> Character Creator (創建角色) -> Proficiency Check -> Day 0 Skip -> Grant -> Cutscene
      await expect(page.locator('[data-modal-action="play-now"]')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Welcome`);
      await page.locator('[data-modal-action="play-now"]').click();

      await expect(page.getByText('創建角色')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Creator`);
      await page.locator('[data-modal-action="creator-done"]').click();

      await expect(page.locator('#futu-proficiency-modal')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Proficiency`);
      await page.locator('[data-proficiency="beginner"]').click();

      await expect(page.locator('[data-d0="skip"]')).toBeVisible();
      await page.locator('[data-d0="skip"]').click();

      await expect(page.locator('[data-modal-action="grant-go-market"]')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Grant`);
      await page.locator('[data-modal-action="grant-go-market"]').click();

      await expect(page.locator('[data-story-action="finish-cutscene"]')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Cutscene`);
      await page.locator('[data-story-action="finish-cutscene"]').click();

      // 2. Day 1 Wholesale Market (pick 4 items -> learn -> quiz -> qty 1 -> checkout into Shop)
      const closeIntro = page.locator('[data-action="close-day1-intro"]');
      if (await closeIntro.isVisible()) await closeIntro.click();
      await expect(page.getByText('批發市場')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Market Step 1`);

      for (const uncheckId of ['banana', 'orange', 'watermelon', 'fresh_milk']) {
        const btn = page.locator(`[data-toggle-new="${uncheckId}"]`);
        if (await btn.isVisible()) await btn.click();
      }
      await page.locator('[data-action="start-market"]').click();

      const targetIds = ['apple', 'mineral_water', 'bubble_tea', 'coffee'];
      for (const id of targetIds) {
        await page.locator('[data-action="to-quiz"]').click();
        await page.locator(`[data-quiz-pick="${id}"]`).click();
        await expect(page.locator('[data-pick-qty="1"]')).toBeVisible({ timeout: 5000 });
        await page.locator('[data-pick-qty="1"]').click();
      }

      await expect(page.locator('[data-action="confirm-purchase"]')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Market Receipt`);
      await page.locator('[data-action="confirm-purchase"]').click();

      // 3. Indoor Shop (serve & verify zero overflow on both Portrait 2x2 and Landscape 1-way flow)
      await expect(page.locator('.shop-four-zone-grid')).toBeVisible();
      const grammarBtn = page.locator('[data-close-grammar]');
      if (await grammarBtn.isVisible()) await grammarBtn.click();
      await assertZeroViewportOverflow(page, `${vp.name} Indoor Shop`);

      // Wait for first shopper to reach ordering state, serve matching item & complete cashier checkout
      const firstOrdering = page.locator('[data-select-cust]').first();
      await expect(firstOrdering).toBeVisible({ timeout: 10000 });
      const grammarBtn2 = page.locator('[data-close-grammar]');
      if (await grammarBtn2.isVisible()) await grammarBtn2.click();

      await firstOrdering.click();
      await expect(page.locator('#shop-cust-popover')).toBeVisible({ timeout: 5000 });
      const matchingShelfId = await page.evaluate(() => {
        const popText = document.querySelector('#shop-cust-popover')?.textContent || '';
        const shelves = Array.from(document.querySelectorAll('[data-shelf]'));
        for (const btn of shelves) {
          const hz = btn.querySelector('.shelf-hanzi-tag')?.textContent?.trim();
          if (hz && popText.includes(hz)) return btn.getAttribute('data-shelf');
        }
        return shelves[0]?.getAttribute('data-shelf') || null;
      });
      await page.locator('[data-action="close-cust-popup"]').click();
      if (matchingShelfId) {
        await page.locator(`[data-shelf="${matchingShelfId}"]`).click();
      }
      // Dismiss any contextual Grammar Tip modal (e.g. 賣完了) that may pop up before opening cashier
      const grammarBtn3 = page.locator('[data-close-grammar]');
      if (await grammarBtn3.isVisible()) await grammarBtn3.click();

      const openCashierBtn = page.locator('[data-open-cashier]').first();
      await expect(openCashierBtn).toBeVisible({ timeout: 6000 });
      if (await grammarBtn3.isVisible()) await grammarBtn3.click();
      await openCashierBtn.click();
      await expect(page.locator('#shop-cashier-modal')).toBeVisible({ timeout: 5000 });
      await assertZeroViewportOverflow(page, `${vp.name} Cashier Modal`);
      const targetAmount = await page.evaluate(() => {
        const txt = document.querySelector('#shop-cashier-modal')?.textContent || '';
        const m = txt.match(/NT\$\s*([\d,]+)/);
        return m ? m[1].replace(/,/g, '') : null;
      });
      if (targetAmount) {
        await page.locator(`[data-cashier-pick="${targetAmount}"]`).click();
      } else {
        await page.locator('[data-cashier-pick]').first().click();
      }
      await page.waitForTimeout(1300);

      // Open & verify 生詞本 / 今日任務 / 設定 / 老街日報 modals
      await page.locator('[data-action="open-notebook"]').click();
      await expect(page.getByText('生詞本')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Notebook Modal`);
      await page.locator('[data-modal-action="close-modal"]').click();

      await page.locator('[data-action="open-quests"]').click();
      await expect(page.getByText('今日任務')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Quests Modal`);
      await page.locator('[data-modal-action="close-modal"]').click();

      await page.locator('[data-action="open-newspaper"]').click();
      await expect(page.locator('#modal-root').getByText('老街日報 · Tin Việt Nam Trực Tiếp')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Newspaper Modal`);
      await page.locator('[data-modal-action="close-modal"]').click();

      await page.locator('[data-action="open-settings"]').click();
      await expect(page.locator('#settings-modal-card')).toBeVisible();
      await expect(page.locator('[data-modal-action="export-save"]')).toBeVisible();
      await expect(page.locator('[data-modal-action="import-save"]')).toBeVisible();
      await assertZeroViewportOverflow(page, `${vp.name} Settings Modal`);
      await page.locator('[data-modal-action="close-modal"]').click();

      expect(consoleErrors, `${vp.name} console errors`).toEqual([]);
      expect(pageErrors, `${vp.name} page errors`).toEqual([]);
    });
  }
});
