import { expect, test } from '@playwright/test';

const MOBILE_UX_DEVICES = [
  { name: 'iPhone 14/15 (390x844)', width: 390, height: 844 },
  { name: 'iPhone SE (375x667)', width: 375, height: 667 },
  { name: 'iPhone 15 Pro Max (430x932)', width: 430, height: 932 },
];

test.describe('HOTFIX v1.2.1 — Mobile UX: Market Scroll, Top Bar, Storyline, Roadmap & Marquee Ticker', () => {
  test.describe.configure({ mode: 'serial' });

  for (const dev of MOBILE_UX_DEVICES) {
    test(`${dev.name} (hasTouch): Market vertical scroll, single-row Back header, Storyline reader, 9-stage vertical Roadmap & auto-marquee ticker`, async ({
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

      // Isolate /api/local-db cleanly in-memory per viewport test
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

      // Onboard quickly via touch tap into Wholesale Market
      await page.locator('[data-modal-action="play-now"]').tap();
      await page.locator('[data-modal-action="creator-done"]').tap();
      await page.locator('button[data-proficiency="intermediate"]').tap();
      await page.locator('[data-modal-action="grant-go-market"]').tap();
      await page.locator('[data-story-action="finish-cutscene"]').tap();

      const closeIntro = page.locator('[data-action="close-day1-intro"]');
      if (await closeIntro.isVisible()) await closeIntro.tap();

      // ==================== 1. Wholesale Market Mobile Vertical Scroll & Single-Row Top Bar ====================
      await expect(page.locator('.market-top-header')).toBeVisible();
      const marketAudit = await page.evaluate(() => {
        const header = document.querySelector('.market-top-header');
        const title = document.querySelector('.market-header-title');
        const backBtn = document.querySelector('.market-top-header [data-action="back-street"]');
        const scrollEl = document.querySelector('[data-market-scroll="true"]');
        if (!header || !title || !backBtn || !scrollEl) return null;

        const hRect = header.getBoundingClientRect();
        const tRect = title.getBoundingClientRect();
        const bRect = backBtn.getBoundingClientRect();
        const sRect = scrollEl.getBoundingClientRect();
        const beforeTop = scrollEl.scrollTop;
        scrollEl.scrollTop = 180;
        const afterTop = scrollEl.scrollTop;
        const computed = getComputedStyle(scrollEl);

        return {
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
          ih: window.innerHeight,
          headerHeight: hRect.height,
          backTop: bRect.top,
          backBottom: bRect.bottom,
          backRight: bRect.right,
          titleCenterY: tRect.top + tRect.height / 2,
          backCenterY: bRect.top + bRect.height / 2,
          scrollHeight: scrollEl.scrollHeight,
          clientHeight: scrollEl.clientHeight,
          scrollAreaRatio: sRect.height / window.innerHeight,
          beforeTop,
          afterTop,
          overflowY: computed.overflowY,
          touchAction: computed.touchAction,
        };
      });

      expect(marketAudit).not.toBeNull();
      expect(marketAudit.sw).toBeLessThanOrEqual(marketAudit.iw);
      // Back button stays inside top area on the same row as header title (not pushed down or clipped right)
      expect(marketAudit.backTop).toBeGreaterThanOrEqual(0);
      expect(marketAudit.backTop).toBeLessThan(120);
      expect(marketAudit.backRight).toBeLessThanOrEqual(marketAudit.iw + 1);
      expect(Math.abs(marketAudit.backCenterY - marketAudit.titleCenterY)).toBeLessThan(18);
      // Scrollable area takes >= 65% of viewport height and actually scrolls vertically
      expect(marketAudit.scrollAreaRatio).toBeGreaterThanOrEqual(0.65);
      expect(marketAudit.scrollHeight).toBeGreaterThan(marketAudit.clientHeight);
      expect(marketAudit.afterTop).toBeGreaterThan(marketAudit.beforeTop);
      expect(marketAudit.overflowY).toBe('auto');

      // Tap Back button to return to Street View
      await page.locator('.market-top-header [data-action="back-street"]').tap();
      await expect(page.locator('.fullscreen-street-stage')).toBeVisible();

      // ==================== 2. Day Notification Bar Overflow Auto-Marquee Ticker ====================
      await page.waitForTimeout(200);
      const tickerAudit = await page.evaluate(() => {
        const pillBtn = document.getElementById('street-context-ticker-btn');
        const track = document.getElementById('street-ticker-track');
        if (!pillBtn || !track) return null;
        const rect = pillBtn.getBoundingClientRect();
        const trackStyle = getComputedStyle(track);
        return {
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
          pillRight: rect.right,
          pillLeft: rect.left,
          isOverflowing: pillBtn.classList.contains('is-overflowing'),
          animationName: trackStyle.animationName,
        };
      });

      expect(tickerAudit).not.toBeNull();
      expect(tickerAudit.sw).toBeLessThanOrEqual(tickerAudit.iw);
      expect(tickerAudit.pillLeft).toBeGreaterThanOrEqual(0);
      expect(tickerAudit.pillRight).toBeLessThanOrEqual(tickerAudit.iw + 1);
      expect(tickerAudit.isOverflowing).toBe(true);
      expect(tickerAudit.animationName).toContain('streetTickerMarquee');

      // Tap ticker to expand full-text popover and verify clean display
      await page.locator('#street-context-ticker-btn').tap();
      await expect(page.locator('#street-context-popover')).toBeVisible();
      await page.locator('#street-context-popover').tap();
      await expect(page.locator('#street-context-popover')).toBeHidden();

      // ==================== 3. Settings Mobile Audio Controls & Storyline (Cốt truyện) ====================
      await page.locator('[data-action="open-settings"]').tap();
      await expect(page.locator('#settings-modal-card')).toBeVisible();
      await expect(page.locator('#settings-modal-card')).toContainText('Silent Switch');

      // Toggle BGM & TTS cleanly on mobile
      const bgmToggle = page.locator('[data-modal-action="toggle-bgm-quick"]');
      await expect(bgmToggle).toContainText('Bật');
      await bgmToggle.tap();
      await expect(bgmToggle).toContainText('Tắt');
      await bgmToggle.tap();
      await expect(bgmToggle).toContainText('Bật');

      // Open Storyline (老街編年史) from Settings
      await page.locator('[data-modal-action="open-archive"]').tap();
      await expect(page.locator('.archive-modal-shell')).toBeVisible();

      const archiveAudit = await page.evaluate(() => {
        const scroller = document.querySelector('[data-archive-scroll="true"]');
        const ch1Btn = document.querySelector('button[data-archive-read="1"]');
        if (!scroller || !ch1Btn) return null;
        const beforeTop = scroller.scrollTop;
        scroller.scrollTop = 200;
        const afterTop = scroller.scrollTop;
        scroller.scrollTop = 0;
        const btnRect = ch1Btn.getBoundingClientRect();
        return {
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
          beforeTop,
          afterTop,
          ch1Tag: ch1Btn.tagName,
          ch1Type: ch1Btn.getAttribute('type'),
          ch1Height: btnRect.height,
        };
      });

      expect(archiveAudit).not.toBeNull();
      expect(archiveAudit.sw).toBeLessThanOrEqual(archiveAudit.iw);
      expect(archiveAudit.scrollHeight).toBeGreaterThan(archiveAudit.clientHeight);
      expect(archiveAudit.afterTop).toBeGreaterThan(archiveAudit.beforeTop);
      expect(archiveAudit.ch1Tag).toBe('BUTTON');
      expect(archiveAudit.ch1Type).toBe('button');
      expect(archiveAudit.ch1Height).toBeGreaterThanOrEqual(48);

      // Tap Chapter 1 -> opens full readable scrollable Story Reader
      await page.locator('button[data-archive-read="1"]').tap();
      await expect(page.locator('.story-cutscene-shell')).toBeVisible();
      await expect(page.locator('.story-zh-text')).toBeVisible();
      await expect(page.locator('.story-vi-text')).toBeVisible();
      await expect(page.locator('[data-story-action="back-to-archive"]')).toBeVisible();

      const readerScroll = await page.evaluate(() => {
        const scroller = document.querySelector('[data-story-reader-scroll="true"]');
        if (!scroller) return null;
        const beforeTop = scroller.scrollTop;
        scroller.scrollTop = 160;
        const afterTop = scroller.scrollTop;
        return {
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
          beforeTop,
          afterTop,
        };
      });
      expect(readerScroll).not.toBeNull();
      expect(readerScroll.sw).toBeLessThanOrEqual(readerScroll.iw);
      expect(readerScroll.afterTop).toBeGreaterThan(readerScroll.beforeTop);

      // Tap Back-to-list button -> returns to Storyline Archive
      await page.locator('[data-story-action="back-to-archive"]').tap();
      await expect(page.locator('.archive-modal-shell')).toBeVisible();

      // ==================== 4. Roadmap (Lộ trình) 9-Stage Mobile Vertical Grid ====================
      await page.locator('[data-archive-action="open-roadmap"]').tap();
      await expect(page.locator('.roadmap-modal-shell')).toBeVisible();

      const roadmapAudit = await page.evaluate(() => {
        const scroller = document.querySelector('[data-roadmap-scroll="true"]');
        const nodes = Array.from(document.querySelectorAll('.roadmap-timeline-grid [data-roadmap-stage]'));
        if (!scroller || nodes.length === 0) return null;
        const rects = nodes.map((el) => {
          const r = el.getBoundingClientRect();
          return { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) };
        });
        const uniqueRows = new Set(rects.map((r) => Math.round(r.top / 20)));
        const maxRight = Math.max(...rects.map((r) => r.right));
        const minWidth = Math.min(...rects.map((r) => r.width));
        const beforeTop = scroller.scrollTop;
        scroller.scrollTop = 260;
        const afterTop = scroller.scrollTop;
        return {
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
          nodeCount: nodes.length,
          rowCount: uniqueRows.size,
          maxRight,
          minWidth,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
          beforeTop,
          afterTop,
        };
      });

      expect(roadmapAudit).not.toBeNull();
      expect(roadmapAudit.sw).toBeLessThanOrEqual(roadmapAudit.iw);
      expect(roadmapAudit.nodeCount).toBe(9);
      // All 9 stages stack across 5 vertical rows (2-column grid), never squeezed onto 1 horizontal row
      expect(roadmapAudit.rowCount).toBeGreaterThanOrEqual(4);
      expect(roadmapAudit.maxRight).toBeLessThanOrEqual(roadmapAudit.iw + 1);
      expect(roadmapAudit.minWidth).toBeGreaterThanOrEqual(130);
      expect(roadmapAudit.scrollHeight).toBeGreaterThan(roadmapAudit.clientHeight);
      expect(roadmapAudit.afterTop).toBeGreaterThan(roadmapAudit.beforeTop);

      await page.locator('[data-roadmap-action="close"]').tap();
      await expect(page.locator('.roadmap-modal-shell')).toBeHidden();

      // ==================== 5. 福兔 AI Drawer Study Card Header Alignment ====================
      await page.route('**/api/futu-agent', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            mode: 'gemini',
            data: {
              mood: 'happy',
              reply_vi: 'Đây là từ vựng bánh mì dứa Đài Loan nhé!',
              study_cards: [
                {
                  zh: '菠蘿麵包',
                  pinyin: 'bōluó miànbāo',
                  zhuyin: 'ㄅㄛ ㄌㄨㄛˊ ㄇㄧㄢˋ ㄅㄠ',
                  meaning_vi: 'Bánh mì dứa (Bánh mì bơ giòn Đài Loan)',
                  radicals: [],
                  taiwan_note: 'Món bánh cực phổ biến ở tiệm bánh Đài Loan.',
                },
              ],
              tool_proposal: null,
              quick_replies: [],
            },
          }),
        });
      });

      await page.locator('[data-action="open-futu"]').tap();
      await expect(page.locator('#futu-drawer-panel')).toBeVisible();
      await page.locator('#futu-chat-input').fill('菠蘿麵包 nghĩa là gì?');
      await page.locator('.futu-send-btn').tap();
      await expect(page.locator('.futu-study-card')).toBeVisible();

      const studyHeaderAudit = await page.evaluate(() => {
        const hdr = document.querySelector('.futu-study-card-header');
        const hz = document.querySelector('.futu-study-card .futu-card-hanzi');
        const spk = document.querySelector('.futu-study-card .futu-speak-btn');
        if (!hdr || !hz || !spk) return null;
        const hStyle = getComputedStyle(hdr);
        const hzR = hz.getBoundingClientRect();
        const spkR = spk.getBoundingClientRect();
        return {
          flexWrap: hStyle.flexWrap,
          spkFlexShrink: getComputedStyle(spk).flexShrink,
          sameTopBand: Math.abs(spkR.top - hzR.top) < 16,
          spkToRightOfHanzi: spkR.left >= hzR.left,
        };
      });
      expect(studyHeaderAudit).not.toBeNull();
      expect(studyHeaderAudit.flexWrap).toBe('nowrap');
      expect(studyHeaderAudit.spkFlexShrink).toBe('0');
      expect(studyHeaderAudit.sameTopBand).toBe(true);
      expect(studyHeaderAudit.spkToRightOfHanzi).toBe(true);

      await page.locator('[data-futu-action="close-drawer"]').tap();

      expect(consoleErrors, `${dev.name} console errors`).toEqual([]);
      expect(pageErrors, `${dev.name} page errors`).toEqual([]);
      await context.close();
    });
  }
});
