import { expect, test } from '@playwright/test';

test.describe('台灣雜貨店大亨 — Zero-Scroll & Core Day 1 E2E Flow', () => {
  test('TC-04..TC-10 & TC-22..TC-25: onboarding, zero-scroll interiors, market, quests & newspaper', async ({
    page,
  }) => {
    // Clear local DB before test so we start cleanly at Day 1 Welcome
    await page.request.delete('http://localhost:5173/api/local-db');

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');

    // 1. Welcome screen visible & zero page scrollbars
    await expect(page.getByText('Mở tiệm tạp hoá ở phố Đài')).toBeVisible();
    const scrollStreet = await page.evaluate(() => ({
      sh: document.documentElement.scrollHeight,
      ih: window.innerHeight,
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    expect(scrollStreet.sh).toBeLessThanOrEqual(scrollStreet.ih);
    expect(scrollStreet.sw).toBeLessThanOrEqual(scrollStreet.iw);

    // 2. Play Now -> Character Creator -> Phúc Thỏ Level Check -> Skip Day 0 -> Claim NT$1,500 & Go to Market
    await page.locator('[data-modal-action="play-now"]').click();
    await expect(page.getByText('創建角色')).toBeVisible();
    await page.locator('[data-modal-action="creator-done"]').click();

    // Day 1 Phúc Thỏ Proficiency Check modal appears -> pick Beginner
    await expect(page.locator('#futu-proficiency-modal')).toBeVisible();
    await page.locator('[data-proficiency="beginner"]').click();

    // Day 0 Bootcamp appears for brand-new player -> skip into Day 1 Startup Grant
    await expect(page.locator('[data-d0="skip"]')).toBeVisible();
    await page.locator('[data-d0="skip"]').click();

    await expect(page.getByText('+NT$1,500')).toBeVisible();
    await page.locator('[data-modal-action="grant-go-market"]').click();

    // 2b. Chapter 1 Illustrated Story Cutscene appears automatically with zero scroll
    await expect(page.locator('.story-cutscene-shell')).toBeVisible();
    const scrollCutscene = await page.evaluate(() => ({
      sh: document.documentElement.scrollHeight,
      ih: window.innerHeight,
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
    }));
    expect(scrollCutscene.sh).toBeLessThanOrEqual(scrollCutscene.ih);
    expect(scrollCutscene.sw).toBeLessThanOrEqual(scrollCutscene.iw);
    await page.locator('[data-story-action="finish-cutscene"]').click();

    // 3. Inside Wholesale Market (批發市場) — zero window scroll
    const closeIntro = page.locator('[data-action="close-day1-intro"]');
    if (await closeIntro.isVisible()) {
      await closeIntro.click();
    }
    await expect(page.getByText('批發市場')).toBeVisible();
    const scrollMarket = await page.evaluate(() => ({
      sh: document.documentElement.scrollHeight,
      ih: window.innerHeight,
    }));
    expect(scrollMarket.sh).toBeLessThanOrEqual(scrollMarket.ih);

    // 4. Open 9-Stage Roadmap & verify GĐ1 completion targets (never 0/0) + 9-Chapter Chronicle Archive — zero scroll at 1280x720, 1366x768, 1920x1080
    await expect(page.locator('#app-hud')).toContainText('Pre-A1');
    await expect(page.locator('#app-hud')).toContainText('0字');

    await page.locator('[data-action="open-notebook"]').click();
    await expect(page.locator('#modal-root')).toContainText('Tầng 1: +0');
    await expect(page.locator('#modal-root')).toContainText('Tầng 2: +0');
    await expect(page.locator('#modal-root')).toContainText('Tầng 3: +0');
    await page.locator('[data-modal-action="close-modal"]').click();

    await page.locator('[data-action="open-roadmap"]').first().click();
    await expect(page.locator('.roadmap-modal-shell')).toBeVisible();
    await expect(page.locator('.roadmap-modal-shell')).toContainText(
      'Chỉ tiêu hoàn thành GĐ1 (Đạt 100% để mở GĐ2 · 便利商店):'
    );
    await expect(page.locator('.roadmap-modal-shell')).toContainText('Uy tín: 0 / 700');
    await expect(page.locator('.roadmap-modal-shell')).toContainText('Vốn: NT$1,500 / NT$2,000');
    await expect(page.locator('.roadmap-modal-shell')).toContainText('Từ vựng TOCFL 3 tầng: 0 / 150 từ');
    await page.locator('[data-roadmap-stage="2"]').click();
    await expect(page.locator('.roadmap-modal-shell')).toContainText('Mở khoá sau khi hoàn thành GĐ1');
    await page.locator('[data-roadmap-stage="1"]').click();
    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      const dims = await page.evaluate(() => ({
        sh: document.documentElement.scrollHeight,
        ih: window.innerHeight,
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
      }));
      expect(dims.sh).toBeLessThanOrEqual(dims.ih);
      expect(dims.sw).toBeLessThanOrEqual(dims.iw);
    }
    await page.locator('[data-roadmap-action="open-archive"]').click();
    await expect(page.locator('.archive-modal-shell')).toBeVisible();
    await page.locator('[data-archive-action="close"]').click();

    // 5. Open Daily Quests & Live Taiwan News modals from Top HUD
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.locator('[data-action="open-quests"]').click();
    await expect(page.getByText('今日任務')).toBeVisible();
    await page.locator('[data-modal-action="close-modal"]').click();

    await page.locator('[data-action="open-newspaper"]').click();
    await expect(page.locator('#modal-root').getByText('老街日報 · Tin Việt Nam Trực Tiếp')).toBeVisible();
    await page.locator('[data-modal-action="close-modal"]').click();

    // 6. Switch season & day-night sky via Settings modal
    await page.locator('[data-action="open-settings"]').click();
    await page.locator('[data-set-theme="autumn"]').click();
    await page.locator('[data-set-day-phase="night"]').click();
    const themeState = await page.evaluate(() => ({
      dayPhase: document.documentElement.dataset.dayPhase,
      themeHref: document.getElementById('seasonal-theme-css')?.getAttribute('href') || '',
    }));
    expect(themeState.dayPhase).toBe('night');
    expect(themeState.themeHref).toContain('autumn.css');
    await page.locator('[data-modal-action="close-modal"]').click();

    // Reset local DB so the player gets a fresh Welcome screen on first visit
    await page.request.delete('http://localhost:5173/api/local-db');
  });

  test('QA Audit Regressions: zero-jitter sliders, HUD 900px, Street CTA occlusion, Market qty sync, Shop 1280x720 & Hard Reset save suppression', async ({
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

    // 1. Onboard with bamboo_hat selected to verify clean avatar rendering + Phúc Thỏ Level Check
    await page.locator('[data-modal-action="play-now"]').click();
    await page.locator('[data-creator-tab="accessories"]').click();
    await page.locator('[data-creator-pick="acc:bamboo_hat"]').click();
    await page.locator('[data-modal-action="creator-done"]').click();
    await expect(page.locator('#futu-proficiency-modal')).toBeVisible();
    await page.locator('[data-proficiency="beginner"]').click();
    await page.locator('[data-d0="skip"]').click();
    await page.locator('[data-modal-action="grant-go-market"]').click();
    await page.locator('[data-story-action="finish-cutscene"]').click();
    const closeIntro = page.locator('[data-action="close-day1-intro"]');
    if (await closeIntro.isVisible()) await closeIntro.click();

    // 2. Settings modal: continuous drag on all 5 sliders + button toggles must NEVER remount DOM or reset scrollTop
    await page.locator('[data-action="open-settings"]').click();
    await expect(page.locator('#settings-modal-card')).toBeVisible();

    await page.evaluate(() => {
      const card = document.getElementById('settings-modal-card');
      const body = card.querySelector('.modal-body-scroll');
      card.__auditNodeMarker = 'KEEP_ALIVE';
      body.scrollTop = 180;
    });

    const sliderTests = [
      { id: 'set-font-scale', vals: ['95', '110', '120', '100'], valId: 'set-font-scale-val', expectText: '100%' },
      { id: 'set-font-weight', vals: ['600', '700', '900', '800'], valId: 'set-font-weight-val', expectText: '800' },
      { id: 'set-bgm', vals: ['20', '45', '80', '60'], valId: 'set-bgm-val', expectText: '60%' },
      { id: 'set-sfx', vals: ['10', '50', '90', '80'], valId: 'set-sfx-val', expectText: '80%' },
      { id: 'set-voice', vals: ['30', '70', '100'], valId: 'set-voice-val', expectText: '100%' },
    ];

    for (const st of sliderTests) {
      for (const v of st.vals) {
        await page.evaluate(
          ({ id, val }) => {
            const el = document.getElementById(id);
            el.value = val;
            el.dispatchEvent(new Event('input', { bubbles: true }));
          },
          { id: st.id, val: v }
        );
      }
      await page.evaluate((id) => {
        const el = document.getElementById(id);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, st.id);
      await expect(page.locator(`#${st.valId}`)).toContainText(st.expectText);
    }

    // Wait past 500ms auto-save debounce & click season/phase/toggles inside open modal
    await page.waitForTimeout(700);
    await page.locator('[data-set-theme="summer"]').click();
    await page.locator('[data-set-day-phase="sunset"]').click();
    await page.locator('[data-modal-action="toggle-zhuyin"]').click();
    await page.locator('[data-modal-action="toggle-translation"]').click();
    await page.locator('[data-set-theme="christmas"]').click();
    await page.locator('[data-set-day-phase="morning"]').click();
    await page.locator('[data-modal-action="toggle-zhuyin"]').click();
    await page.locator('[data-modal-action="toggle-translation"]').click();

    const modalStability = await page.evaluate(() => {
      const card = document.getElementById('settings-modal-card');
      const body = card?.querySelector('.modal-body-scroll');
      return {
        sameNode: card?.__auditNodeMarker === 'KEEP_ALIVE',
        scrollTop: body?.scrollTop ?? 0,
        scrollbarGutter: body ? getComputedStyle(body).scrollbarGutter : '',
        winScrollY: window.scrollY,
      };
    });
    expect(modalStability.sameNode).toBe(true);
    expect(modalStability.scrollTop).toBeGreaterThan(100);
    expect(modalStability.winScrollY).toBe(0);

    await page.locator('[data-modal-action="close-modal"]').click();

    // 3. Return to Street View: check 1366x768 subpixel width, 900x720 single-row HUD, and unobstructed CTA click at 1280x720
    await page.locator('[data-action="back-street"]').click();
    await expect(page.locator('.fullscreen-street-stage')).toBeVisible();

    const vp1366 = await page.evaluate(() => ({
      rectW: document.documentElement.getBoundingClientRect().width,
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth,
      sh: document.documentElement.scrollHeight,
      ih: window.innerHeight,
    }));
    expect(vp1366.rectW).toBeLessThanOrEqual(1366);
    expect(vp1366.sw).toBeLessThanOrEqual(vp1366.iw);
    expect(vp1366.sh).toBeLessThanOrEqual(vp1366.ih);

    await page.setViewportSize({ width: 900, height: 720 });
    const hud900 = await page.evaluate(() => {
      const dayPaper = document.querySelector('.scroll-paper')?.getBoundingClientRect();
      const plaque = document.querySelector('.wood-plaque')?.getBoundingClientRect();
      return {
        dayH: dayPaper?.height ?? 999,
        plaqueH: plaque?.height ?? 999,
      };
    });
    expect(hud900.dayH).toBeLessThanOrEqual(36);
    expect(hud900.plaqueH).toBeLessThanOrEqual(40);

    await page.setViewportSize({ width: 1280, height: 720 });
    const npcPointerEvents = await page.evaluate(() => ({
      npc0: getComputedStyle(document.getElementById('neighbor-actor-0')).pointerEvents,
      rabbit: getComputedStyle(document.getElementById('rabbit-actor')).pointerEvents,
    }));
    expect(npcPointerEvents.npc0).toBe('none');
    expect(npcPointerEvents.rabbit).toBe('none');

    // Click Wholesale Market CTA directly without NPC occlusion
    await page.locator('[data-enter="wholesale"]').click();
    await expect(page.getByText('步驟一：購物單')).toBeVisible({ timeout: 10000 });

    // 4. Wholesale Market Step 3 -> Step 4 Quantity Sync (pick 1 unit each for 4 items including 礦泉水 & 珍珠奶茶)
    for (const uncheckId of ['banana', 'orange', 'watermelon', 'fresh_milk']) {
      const btn = page.locator(`[data-toggle-new="${uncheckId}"]`);
      if (await btn.isVisible()) await btn.click();
    }
    await page.locator('[data-action="start-market"]').click();

    const targetIds = ['apple', 'mineral_water', 'bubble_tea', 'coffee'];
    for (let i = 0; i < targetIds.length; i++) {
      await page.locator('[data-action="to-quiz"]').click();
      // Click the correct choice (wait for stock_math step)
      const correctId = targetIds[i];
      await page.locator(`[data-quiz-pick="${correctId}"]`).click();
      await expect(page.locator('[data-pick-qty="1"]')).toBeVisible({ timeout: 5000 });
      await page.locator('[data-pick-qty="1"]').click();
    }

    // Verify Receipt shows exact × 1 for each chosen item (never overwritten to × 5)
    await expect(page.getByText('批發進貨單')).toBeVisible();
    await expect(page.getByText('蘋果 × 1')).toBeVisible();
    await expect(page.getByText('礦泉水 × 1')).toBeVisible();
    await expect(page.getByText('珍珠奶茶 × 1')).toBeVisible();
    await expect(page.getByText('咖啡 × 1')).toBeVisible();

    // 5. Enter Indoor Shop View & verify Cashier panel + Fridge labels at 1280x720 and 1366x768
    await page.locator('[data-action="confirm-purchase"]').click();
    await expect(page.locator('.shop-four-zone-grid')).toBeVisible();

    // Dismiss initial grammar tip if visible
    const grammarBtn = page.locator('[data-close-grammar]');
    if (await grammarBtn.isVisible()) await grammarBtn.click();

    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
    ]) {
      await page.setViewportSize(vp);
      const shopLayout = await page.evaluate(() => {
        const zone4 = document.querySelector('.shop-zone-col');
        const zone4Rect = zone4.getBoundingClientRect();
        const headerRect = zone4.querySelector('.modal-header').getBoundingClientRect();
        const newsBtnRect = zone4.querySelector('[data-action="open-news"]').getBoundingClientRect();
        const regBox = Array.from(zone4.querySelectorAll('.retro-card-sm')).find((el) =>
          el.textContent.includes('CASH REGISTER')
        );
        const regRect = regBox.getBoundingClientRect();
        const promptWrap = zone4.children[1].children[1];
        const fridgeTags = Array.from(document.querySelectorAll('.fridge-cabinet-frame .shelf-hanzi-tag')).map(
          (el) => ({
            text: el.textContent.trim(),
            truncated: el.scrollWidth > el.clientWidth + 1,
          })
        );
        return {
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
          sh: document.documentElement.scrollHeight,
          ih: window.innerHeight,
          headerH: headerRect.height,
          newsBtnH: newsBtnRect.height,
          regClipsRight: regRect.right > zone4Rect.right + 1,
          promptHasScrollbar: promptWrap.scrollHeight > promptWrap.clientHeight + 1,
          fridgeTags,
        };
      });
      expect(shopLayout.sw).toBeLessThanOrEqual(shopLayout.iw);
      expect(shopLayout.sh).toBeLessThanOrEqual(shopLayout.ih);
      expect(shopLayout.headerH).toBeLessThanOrEqual(46);
      expect(shopLayout.newsBtnH).toBeLessThanOrEqual(36);
      expect(shopLayout.regClipsRight).toBe(false);
      expect(shopLayout.promptHasScrollbar).toBe(false);
      for (const tag of shopLayout.fridgeTags) {
        expect(tag.truncated, `Fridge tag "${tag.text}" truncated at ${vp.width}x${vp.height}`).toBe(false);
      }
    }

    // 6. TC-03 Hard Reset must NOT immediately recreate local_db/jinlu_database.json
    await page.locator('[data-action="open-settings"]').click();
    await page.locator('[data-modal-action="ask-reset"]').click();
    await page.locator('[data-modal-action="confirm-reset"]').click();
    await expect(page.getByText('Mở tiệm tạp hoá ở phố Đài')).toBeVisible();
    await page.waitForTimeout(900);
    const dbAfterReset = await (await page.request.get('http://localhost:5173/api/local-db')).json();
    expect(dbAfterReset.exists).toBe(false);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
