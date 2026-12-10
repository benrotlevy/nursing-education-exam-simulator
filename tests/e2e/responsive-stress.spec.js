import { test, expect } from '@playwright/test';
import { TOTAL_CATALOG_QUESTIONS } from '../../app/js/config.js';

const VIEWPORTS = [
  { name: 'iPhone SE (320x568 Portrait)', width: 320, height: 568 },
  { name: 'Landscape Rotation (568x320)', width: 568, height: 320 },
];

test.describe('UX-01: Ultra-Narrow Viewport (320px) & Viewport Rotation Stress', () => {
  for (const vp of VIEWPORTS) {
    test.describe(`${vp.name}`, () => {
      test('maintains zero horizontal scrolling across all screens [UX-01]', async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/');
        await expect(page.locator('#totalQuestionsHeader')).toContainText(
          String(TOTAL_CATALOG_QUESTIONS)
        );

        const screens = [
          { tabBtn: '#bNavExam', desktopBtn: '#tabExam', screenId: '#screenExamSetup' },
          { tabBtn: '#bNavStudy', desktopBtn: '#tabStudy', screenId: '#screenStudyMode' },
          { tabBtn: '#bNavSaved', desktopBtn: '#tabSavedExams', screenId: '#screenSavedExams' },
          { tabBtn: '#bNavStats', desktopBtn: '#tabStats', screenId: '#screenStats' },
        ];

        for (const s of screens) {
          const mobileNav = page.locator(s.tabBtn);
          if (await mobileNav.isVisible()) {
            await mobileNav.click();
          } else {
            await page.locator(s.desktopBtn).click();
          }
          await expect(page.locator(s.screenId)).toBeVisible();

          const hasOverflow = await page.evaluate(() => {
            return document.documentElement.scrollWidth > window.innerWidth;
          });
          expect(
            hasOverflow,
            `Screen ${s.screenId} has horizontal scroll overflow at ${vp.width}x${vp.height}`
          ).toBe(false);
        }

        // Test Active Exam screen
        const mobileExamBtn = page.locator('#bNavExam');
        if (await mobileExamBtn.isVisible()) {
          await mobileExamBtn.click();
        } else {
          await page.locator('#tabExam').click();
        }
        await page.locator('#screenExamSetup button.btn-primary').click();
        await expect(page.locator('#screenActiveExam')).toBeVisible();

        const examOverflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > window.innerWidth;
        });
        expect(
          examOverflow,
          `Active exam screen has horizontal scroll overflow at ${vp.width}x${vp.height}`
        ).toBe(false);

        // Jump to question 10 via Quick Grid and test Exam Results screen
        await page.locator('#examQuickGrid .grid-q-btn').nth(9).click();
        await expect(page.locator('#examProgressCount')).toContainText('10 מתוך 10');

        await page.locator('#btnSubmitExam').click();
        await expect(page.locator('#appModalDialog')).toBeVisible();
        await page.locator('#appModalConfirmBtn').click();
        await expect(page.locator('#screenExamResults')).toBeVisible();

        const resultsOverflow = await page.evaluate(() => {
          return document.documentElement.scrollWidth > window.innerWidth;
        });
        expect(
          resultsOverflow,
          `Exam results screen has horizontal scroll overflow at ${vp.width}x${vp.height}`
        ).toBe(false);
      });

      test('verifies touch targets meet minimum 44px hit area [UX-01]', async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/');
        await expect(page.locator('#totalQuestionsHeader')).toContainText(
          String(TOTAL_CATALOG_QUESTIONS)
        );

        // Start 10-question exam to inspect exam buttons and distractor eliminate buttons
        await page.locator('#screenExamSetup button.btn-primary').click();
        await expect(page.locator('#screenActiveExam')).toBeVisible();

        // 1. Verify Exam Mode distractor elimination button hit areas (>= 44x44px)
        const examEliminateButtons = page.locator('#examOptionsContainer .btn-eliminate-option');
        const examCount = await examEliminateButtons.count();
        expect(examCount).toBeGreaterThan(0);

        for (let i = 0; i < examCount; i++) {
          const btn = examEliminateButtons.nth(i);
          const box = await btn.boundingBox();
          expect(box, `Exam eliminate button ${i} bounding box must exist`).toBeTruthy();
          expect(
            box.width,
            `Exam eliminate button ${i} width (${box.width}px) must be >= 44px at ${vp.width}x${vp.height}`
          ).toBeGreaterThanOrEqual(44);
          expect(
            box.height,
            `Exam eliminate button ${i} height (${box.height}px) must be >= 44px at ${vp.width}x${vp.height}`
          ).toBeGreaterThanOrEqual(44);
        }

        // Abandon active exam cleanly before switching to Study Mode
        await page.locator('#btnAbandonExam').click();
        await page.locator('#appModalConfirmBtn').click();

        // 2. Verify Study Mode distractor elimination button hit areas (>= 44x44px) and zero overlap
        await page.locator('#bNavStudy').click();
        await expect(page.locator('#screenStudyMode')).toBeVisible();
        const studyOptionItems = page.locator('#studyOptionsContainer .option-item');
        const studyCount = await studyOptionItems.count();
        expect(studyCount).toBeGreaterThan(0);

        for (let i = 0; i < studyCount; i++) {
          const item = studyOptionItems.nth(i);
          const itemBox = await item.boundingBox();
          const selectArea = item.locator('.option-select-area');
          const elimBtn = item.locator('.btn-eliminate-option');
          const elimBox = await elimBtn.boundingBox();
          const selectBox = await selectArea.boundingBox();
          expect(itemBox).toBeTruthy();
          expect(elimBox, `Study eliminate button ${i} bounding box must exist`).toBeTruthy();
          expect(selectBox).toBeTruthy();
          expect(elimBox.width).toBeGreaterThanOrEqual(44);
          expect(elimBox.height).toBeGreaterThanOrEqual(44);
          expect(elimBox.height).toBeGreaterThanOrEqual(itemBox.height - 6);

          const overlapsX =
            selectBox.x < elimBox.x + elimBox.width && selectBox.x + selectBox.width > elimBox.x;
          const overlapsY =
            selectBox.y < elimBox.y + elimBox.height && selectBox.y + selectBox.height > elimBox.y;
          expect(overlapsX && overlapsY).toBe(false);
        }
      });

      test('verifies zero overlap between option text and eliminate buttons [UX-01]', async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/');
        await expect(page.locator('#totalQuestionsHeader')).toContainText(
          String(TOTAL_CATALOG_QUESTIONS)
        );

        await page.locator('#screenExamSetup button.btn-primary').click();
        await expect(page.locator('#screenActiveExam')).toBeVisible();

        const optionItems = page.locator('#examOptionsContainer .option-item');
        const count = await optionItems.count();
        expect(count).toBeGreaterThan(0);

        for (let i = 0; i < count; i++) {
          const item = optionItems.nth(i);
          const content = item.locator('.option-content');
          const elimBtn = item.locator('.btn-eliminate-option');

          const contentBox = await content.boundingBox();
          const elimBox = await elimBtn.boundingBox();

          expect(contentBox).toBeTruthy();
          expect(elimBox).toBeTruthy();

          // Check for geometric bounding box overlap
          const overlapsX =
            contentBox.x < elimBox.x + elimBox.width && contentBox.x + contentBox.width > elimBox.x;
          const overlapsY =
            contentBox.y < elimBox.y + elimBox.height &&
            contentBox.y + contentBox.height > elimBox.y;

          const isOverlapping = overlapsX && overlapsY;
          expect(
            isOverlapping,
            `Option content and eliminate button must not overlap in option ${i} at ${vp.width}x${vp.height}`
          ).toBe(false);
        }
      });
    });
  }
});
