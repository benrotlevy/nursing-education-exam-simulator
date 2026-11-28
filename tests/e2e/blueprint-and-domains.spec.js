import { test, expect } from '@playwright/test';
import { EXAM_DOMAINS, TOTAL_CATALOG_QUESTIONS } from '../../app/js/config.js';
import { loadTestCatalogKey } from '../helpers/load-test-questions.js';

const TEST_CATALOG_KEY = loadTestCatalogKey();

function injectApprovedUserInit(catalogKey) {
  const user = {
    uid: 'e2e-blueprint-user',
    displayName: 'מדריך קליני מוסמך',
    email: 'blueprint@hospital.org.il',
  };
  window.__E2E_FIREBASE_SDK__ = {
    GoogleAuthProvider: class {},
    initializeApp: () => ({}),
    getAuth: () => ({ currentUser: user }),
    getFirestore: () => ({}),
    onAuthStateChanged: (_auth, cb) => {
      cb(user);
      return () => {};
    },
    doc: (_db, col, id) => ({ col, id }),
    getDoc: async (ref) => {
      if (ref?.col === 'allowed_users') {
        return { exists: () => true, data: () => ({ active: true, status: 'APPROVED' }) };
      }
      if (ref?.col === 'app_config' && ref?.id === 'catalog_key' && catalogKey) {
        return { exists: () => true, data: () => ({ keyBase64: catalogKey }) };
      }
      return { exists: () => false, data: () => null };
    },
    setDoc: async () => {},
    onSnapshot: () => () => {},
  };
}

test.describe('PRIORITY-1 E2E: Official 5-Domain Blueprint (40/22/20/9/9) & Weighted Analytics', () => {
  test('runs a 100-question 40/22/20/9/9 Blueprint Simulation -> Results Breakdown -> Weighted Domain Stats with zero mobile overflow', async ({
    page,
  }) => {
    await page.addInitScript(injectApprovedUserInit, TEST_CATALOG_KEY);
    await page.goto('/');
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      `מאגר פעיל: ${TOTAL_CATALOG_QUESTIONS}`
    );

    // 1. Select Blueprint Simulation (100 Q • 40/22/20/9/9) and verify helper notice + zero overflow
    const blueprintLabel = page.locator('label.pill-option-blueprint');
    await blueprintLabel.click();
    await expect(page.locator('#examBlueprintOption')).toBeChecked();
    await expect(page.locator('#examBlueprintNotice')).toBeVisible();

    const setupOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(setupOverflow).toBe(false);

    // 2. Start exam and verify exact 100-question 40/22/20/9/9 domain split in active exam
    await page.locator('#screenExamSetup button[data-action="start-exam"]').click();
    await expect(page.locator('#screenActiveExam')).toBeVisible();
    await expect(page.locator('#examProgressCount')).toContainText('1 מתוך 100');
    await expect(page.locator('#examQDomain')).toBeVisible();

    const domainCounts = await page.evaluate(() => {
      const qs = window.app.store.getState().currentExam.questions;
      const counts = {};
      for (const q of qs) {
        counts[q.domain] = (counts[q.domain] || 0) + 1;
      }
      return counts;
    });
    expect(domainCounts[EXAM_DOMAINS[0].name]).toBe(40);
    expect(domainCounts[EXAM_DOMAINS[1].name]).toBe(22);
    expect(domainCounts[EXAM_DOMAINS[2].name]).toBe(20);
    expect(domainCounts[EXAM_DOMAINS[3].name]).toBe(9);
    expect(domainCounts[EXAM_DOMAINS[4].name]).toBe(9);

    // Answer Q1, jump to Q100 via Quick Grid, and submit
    await page.locator('#examOptionsContainer .option-item').first().click();
    await page.locator('#examQuickGrid .grid-q-btn').nth(99).click();
    await expect(page.locator('#examProgressCount')).toContainText('100 מתוך 100');
    await page.locator('#btnSubmitExam').click();
    await expect(page.locator('#appModalDialog')).toBeVisible();
    await page.locator('#appModalConfirmBtn').click();

    // 3. Exam Results displays per-domain breakdown across all 5 official domains
    await expect(page.locator('#screenExamResults')).toBeVisible();
    const resultsBreakdown = page.locator('#examResultsDomainBreakdown');
    await expect(resultsBreakdown).toBeVisible();
    await expect(resultsBreakdown.locator('.results-domain-row')).toHaveCount(5);

    const resultsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(resultsOverflow).toBe(false);

    // 4. Stats Dashboard shows Weighted Predicted Exam Score + all 5 official domains
    const isMobile = Boolean(page.viewportSize() && page.viewportSize().width <= 640);
    await page.locator(isMobile ? '#bNavStats' : '#tabStats').click();
    await expect(page.locator('#screenStats')).toBeVisible();

    await expect(page.locator('#statPredictedScore')).toContainText('%');
    await expect(page.locator('#statPredictedCoverage')).toContainText('5 מתוך 5 תחומים');
    await expect(page.locator('#domainStatsBars .domain-bar-item')).toHaveCount(5);

    const statsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(statsOverflow).toBe(false);

    // 5. Practice Highest-Impact Weakest Domain routes to Study Mode filtered by official domain
    await page.locator('[data-action="practice-weakest-category"]').click();
    await expect(page.locator('#screenStudyMode')).toBeVisible();
    const filterVal = await page.locator('#studyCategoryFilter').inputValue();
    expect(filterVal.startsWith('domain:D')).toBe(true);
    await expect(page.locator('#studyQDomain')).toBeVisible();
  });
});
