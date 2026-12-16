import { expect, test } from '@playwright/test';

const IPHONE_TOUCH_DEVICES = [
  { name: 'iPhone 14/15 (390x844)', width: 390, height: 844, pickLevel: 'beginner' },
  { name: 'iPhone SE (375x667)', width: 375, height: 667, pickLevel: 'intermediate' },
];

test.describe('iOS / Mobile Touch Onboarding — Proficiency Modal Tap & Reload Persistence', () => {
  test.describe.configure({ mode: 'serial' });

  for (const dev of IPHONE_TOUCH_DEVICES) {
    test(`${dev.name} (hasTouch): tap(${dev.pickLevel}) dismisses Phúc Thỏ proficiency modal, persists on reload & HUD is interactive`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: dev.width, height: dev.height },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();

      const consoleErrors = [];
      const pageErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !msg.text().includes('ERR_NAME_NOT_RESOLVED')) {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => pageErrors.push(String(err)));

      // Isolate /api/local-db cleanly in-memory for fresh Day 1 / NT$0 start + reload persistence check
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

      await page.goto('/');

      // 1. Fresh Day 1 / NT$0 state -> tap Play Now -> tap Creator Done
      await expect(page.locator('#app-hud')).toContainText('NT$0');
      await expect(page.locator('#app-hud')).toContainText('第 1 天');
      await page.locator('[data-modal-action="play-now"]').tap();
      await expect(page.getByText('創建角色')).toBeVisible();
      await page.locator('[data-modal-action="creator-done"]').tap();

      // 2. Verify "Phúc Thỏ Hỏi Thăm Một Chút!" proficiency modal renders with 4 native <button> cards
      const profModal = page.locator('#futu-proficiency-modal');
      await expect(profModal).toBeVisible();
      await expect(profModal).toContainText('Phúc Thỏ Hỏi Thăm Một Chút!');

      const audit = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('#futu-proficiency-modal button[data-proficiency]'));
        const drawerRoot = document.getElementById('futu-drawer-root');
        const drawerStyle = drawerRoot ? getComputedStyle(drawerRoot) : null;
        return {
          buttonCount: btns.length,
          allButtons: btns.every((b) => b.tagName === 'BUTTON' && b.type === 'button'),
          drawerPointerEvents: drawerStyle?.pointerEvents || 'none',
          drawerVisibility: drawerStyle?.visibility || 'hidden',
          drawerInert: Boolean(drawerRoot?.inert),
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
          sh: document.documentElement.scrollHeight,
          ih: window.innerHeight,
        };
      });
      expect(audit.buttonCount).toBe(4);
      expect(audit.allButtons).toBe(true);
      expect(audit.drawerPointerEvents).toBe('none');
      expect(audit.drawerVisibility).toBe('hidden');
      expect(audit.drawerInert).toBe(true);
      expect(audit.sw).toBeLessThanOrEqual(audit.iw);
      expect(audit.sh).toBeLessThanOrEqual(audit.ih);

      // 3. Tap the TOCFL card using real touch emulation (tap)
      await page.locator(`button[data-proficiency="${dev.pickLevel}"]`).tap();

      // Modal MUST dismiss cleanly!
      await expect(profModal).toBeHidden({ timeout: 5000 });

      // Complete Day 0 if beginner, then claim startup grant and stay on street
      if (dev.pickLevel === 'beginner') {
        await expect(page.locator('[data-d0="skip"]')).toBeVisible({ timeout: 5000 });
        await page.locator('[data-d0="skip"]').tap();
      }

      await expect(page.locator('[data-modal-action="grant-stay-street"]')).toBeVisible({ timeout: 5000 });
      await page.locator('[data-modal-action="grant-stay-street"]').tap();

      await expect(page.locator('[data-story-action="finish-cutscene"]')).toBeVisible({ timeout: 5000 });
      await page.locator('[data-story-action="finish-cutscene"]').tap();

      // Allow debounced save to flush (in addition to synchronous localStorage mirror)
      await page.waitForTimeout(650);

      // 4. Reload page -> proficiency modal must STAY closed, street & HUD must be interactive via tap()
      await page.reload();
      await expect(page.locator('.fullscreen-street-stage')).toBeVisible({ timeout: 5000 });
      await expect(page.locator('#futu-proficiency-modal')).toBeHidden();
      await expect(page.locator('#app-hud')).toContainText('NT$1,500');

      // Verify HUD interactivity via touch tap()
      await page.locator('[data-action="open-notebook"]').tap();
      await expect(page.getByText('生詞本')).toBeVisible();
      await page.locator('[data-modal-action="close-modal"]').tap();
      await expect(page.getByText('生詞本')).toBeHidden();

      await page.locator('[data-action="open-futu"]').tap();
      await expect(page.locator('#futu-drawer-panel')).toBeVisible();
      await page.locator('[data-futu-action="close-drawer"]').tap();
      await expect(page.locator('#futu-drawer-panel')).toBeHidden();

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
      await context.close();
    });
  }
});
