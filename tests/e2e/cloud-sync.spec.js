import { expect, test } from '@playwright/test';

const SYNC_VIEWPORTS = [
  { name: 'Desktop (1366x768)', width: 1366, height: 768, hasTouch: false, isMobile: false },
  { name: 'Mobile iPhone (390x844)', width: 390, height: 844, hasTouch: true, isMobile: true },
];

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

async function setupMockRoutes(page, sharedCloudKv) {
  let localMemDb = null;
  await page.route('**/api/local-db', async (route) => {
    const method = route.request().method().toUpperCase();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(localMemDb ? { exists: true, database: localMemDb } : { exists: false }),
      });
    } else if (method === 'POST') {
      try {
        localMemDb = JSON.parse(route.request().postData() || 'null');
      } catch {
        localMemDb = null;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, savedAt: new Date().toISOString() }),
      });
    } else if (method === 'DELETE') {
      localMemDb = null;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, deleted: true }),
      });
    } else {
      await route.continue();
    }
  });

  await page.route('**/api/cloud-sync', async (route) => {
    const req = route.request();
    const method = req.method().toUpperCase();
    const code = String(req.headers()['x-sync-code'] || '').trim().toUpperCase();
    if (!/^FT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code)) {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: 'Invalid sync code' }),
      });
      return;
    }

    if (method === 'PUT') {
      const payload = JSON.parse(req.postData() || '{}');
      const updatedAt = new Date().toISOString();
      const summary = {
        day: payload.player?.day ?? 1,
        money: payload.player?.money ?? 0,
        learnedCount: Object.keys(payload.vocabulary_mastery || {}).length,
        storeTier: payload.player?.storeStage ?? 1,
      };
      sharedCloudKv.set(code, { updatedAt, summary, payload });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, updatedAt, summary }),
      });
      return;
    }

    if (method === 'GET') {
      const rec = sharedCloudKv.get(code);
      if (!rec) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, exists: false }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, exists: true, ...rec }),
      });
      return;
    }

    await route.continue();
  });
}

test.describe('Zero-Login Cloud Save Sync (v1.2.0) — Cross-Device Desktop & Mobile E2E', () => {
  test.describe.configure({ mode: 'serial' });

  for (const vp of SYNC_VIEWPORTS) {
    test(`${vp.name}: generate Sync Code, push save, link on fresh session, pull & restore progress`, async ({
      browser,
    }) => {
      const sharedCloudKv = new Map();

      // ==================== DEVICE 1: Onboard to NT$1,500 -> Generate Sync Code -> Push ====================
      const ctxA = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.hasTouch,
        isMobile: vp.isMobile,
      });
      const pageA = await ctxA.newPage();
      const errorsA = [];
      pageA.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('ERR_NAME_NOT_RESOLVED')) errorsA.push(m.text());
      });
      pageA.on('pageerror', (e) => errorsA.push(String(e)));

      await setupMockRoutes(pageA, sharedCloudKv);
      await pageA.goto('/');

      const tapOrClick = async (locator) => {
        if (vp.hasTouch) await locator.tap();
        else await locator.click();
      };

      await tapOrClick(pageA.locator('[data-modal-action="play-now"]'));
      await tapOrClick(pageA.locator('[data-modal-action="creator-done"]'));
      await tapOrClick(pageA.locator('button[data-proficiency="intermediate"]'));
      await tapOrClick(pageA.locator('[data-modal-action="grant-stay-street"]'));
      await tapOrClick(pageA.locator('[data-story-action="finish-cutscene"]'));
      await expect(pageA.locator('#app-hud')).toContainText('NT$1,500');

      // Open Settings -> expand Cloud Sync -> Generate Code -> Push
      await tapOrClick(pageA.locator('[data-action="open-settings"]'));
      await expect(pageA.locator('#settings-modal-card')).toBeVisible();
      await tapOrClick(pageA.locator('#set-cloud-sync-details summary'));
      await assertZeroOverflow(pageA, `${vp.name} Device A Cloud Sync Open`);

      await tapOrClick(pageA.locator('[data-modal-action="cloud-generate-code"]'));
      const codeEl = pageA.locator('#set-cloud-code-display');
      await expect(codeEl).toBeVisible();
      const syncCode = (await codeEl.textContent()).trim();
      expect(syncCode).toMatch(/^FT-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

      await tapOrClick(pageA.locator('[data-modal-action="cloud-push"]'));
      await expect(pageA.locator('#set-cloud-sync-status')).toContainText('Đã lưu lên mây thành công');
      expect(errorsA).toEqual([]);
      await ctxA.close();

      // ==================== DEVICE 2: Fresh NT$0 session -> Link Code -> Pull & Confirm Restore ====================
      const ctxB = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.hasTouch,
        isMobile: vp.isMobile,
      });
      const pageB = await ctxB.newPage();
      const errorsB = [];
      pageB.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('ERR_NAME_NOT_RESOLVED')) errorsB.push(m.text());
      });
      pageB.on('pageerror', (e) => errorsB.push(String(e)));

      await setupMockRoutes(pageB, sharedCloudKv);
      await pageB.goto('/');

      // Start fresh session on Device 2 (NT$0) -> close creator or open Settings directly after onboarding?
      // Welcome modal is over the HUD, so quickly enter via Play Now -> Creator -> Intermediate -> dismiss grant?
      // Better: open Settings right after quick creator -> intermediate (still NT$0 before claiming grant!)
      await expect(pageB.locator('#app-hud')).toContainText('NT$0');
      await tapOrClick(pageB.locator('[data-modal-action="play-now"]'));
      await tapOrClick(pageB.locator('[data-modal-action="creator-done"]'));
      await tapOrClick(pageB.locator('button[data-proficiency="intermediate"]'));
      // Even simpler: open Settings directly on Street after dismissing grant? No, grant modal blocks HUD until claimed.
      // Instead, test pulling a higher-money/Day 1 NT$1,500 cloud save from a clean fresh session by claiming or clicking open-settings via street:
      // Wait: if we claim grant on Device B it's also NT$1,500 — let's distinguish clearly by modifying the cloud record summary/money to Day 5 / NT$4,200!
      const storedRec = sharedCloudKv.get(syncCode);
      storedRec.payload.player.day = 5;
      storedRec.payload.player.money = 4200;
      storedRec.summary.day = 5;
      storedRec.summary.money = 4200;

      await tapOrClick(pageB.locator('[data-modal-action="grant-stay-street"]'));
      await tapOrClick(pageB.locator('[data-story-action="finish-cutscene"]'));
      await expect(pageB.locator('#app-hud')).toContainText('NT$1,500');
      await expect(pageB.locator('#app-hud')).toContainText('第 1 天');

      await tapOrClick(pageB.locator('[data-action="open-settings"]'));
      await expect(pageB.locator('#settings-modal-card')).toBeVisible();
      await tapOrClick(pageB.locator('#set-cloud-sync-details summary'));

      await pageB.locator('#set-cloud-code-input').fill(syncCode);
      await tapOrClick(pageB.locator('[data-modal-action="cloud-link-code"]'));
      await expect(pageB.locator('#set-cloud-code-display')).toHaveText(syncCode);

      // Click Pull -> verify confirmation comparison box appears BEFORE overwriting
      await tapOrClick(pageB.locator('[data-modal-action="cloud-pull-preview"]'));
      const confirmBox = pageB.locator('#set-cloud-pull-confirm');
      await expect(confirmBox).toBeVisible();
      await expect(confirmBox).toContainText('Ngày 5');
      await expect(confirmBox).toContainText('NT$4,200');
      await assertZeroOverflow(pageB, `${vp.name} Device B Cloud Pull Confirm`);

      // Confirm overwrite -> verify progress restored to Day 5 / NT$4,200
      await tapOrClick(pageB.locator('[data-modal-action="cloud-pull-confirm"]'));
      await expect(pageB.locator('#set-cloud-sync-status')).toContainText('Đã khôi phục từ mây thành công');
      await tapOrClick(pageB.locator('[data-modal-action="close-modal"]'));

      await expect(pageB.locator('#app-hud')).toContainText('第 5 天');
      await expect(pageB.locator('#app-hud')).toContainText('NT$4,200');
      expect(errorsB).toEqual([]);
      await ctxB.close();
    });
  }
});
