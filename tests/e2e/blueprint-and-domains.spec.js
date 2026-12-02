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

    // 2. Start exam and verify exact 100-question 40/22/20/9/9 domain split in active exam (attempts hidden!)
    await page.locator('#screenExamSetup button[data-action="start-exam"]').click();
    await expect(page.locator('#screenActiveExam')).toBeVisible();
    await expect(page.locator('#examProgressCount')).toContainText('1 מתוך 100');
    await expect(page.locator('#examQDomain')).toBeVisible();
    await expect(page.locator('#screenActiveExam .badge-attempts')).toHaveCount(0);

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

    // Answer Q1, jump to Q100 via Quick Grid (leave Q100 unanswered), and submit
    await page.locator('#examOptionsContainer .option-item').first().click();
    await page.locator('#examQuickGrid .grid-q-btn').nth(99).click();
    await expect(page.locator('#examProgressCount')).toContainText('100 מתוך 100');
    await page.locator('#btnSubmitExam').click();
    await expect(page.locator('#appModalDialog')).toBeVisible();
    await page.locator('#appModalConfirmBtn').click();

    // 3. Exam Results displays per-domain breakdown + practice count badges (Q1=1, Q100=0)
    await expect(page.locator('#screenExamResults')).toBeVisible();
    const resultsBreakdown = page.locator('#examResultsDomainBreakdown');
    await expect(resultsBreakdown).toBeVisible();
    await expect(resultsBreakdown.locator('.results-domain-row')).toHaveCount(5);
    await expect(
      page.locator('#examReviewList .review-item').nth(0).locator('.badge-attempts')
    ).toContainText('תורגלה פעם 1');
    await expect(
      page.locator('#examReviewList .review-item').nth(99).locator('.badge-attempts')
    ).toContainText('טרם תורגלה');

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

  test('navigates Guided Learning Map (5 domains, 19 clusters), expands 5Q guide, practices cluster with syllabus reading refs, and locks cluster buttons in Demo Mode', async ({
    page,
  }) => {
    // 1. Guest Demo Mode locks .lmap-cluster-btn buttons with disabled visual state
    await page.goto('/');
    await expect(page.locator('#totalQuestionsHeader')).toContainText('מצב הדגמה');
    const isMobile = Boolean(page.viewportSize() && page.viewportSize().width <= 640);
    await page.locator(isMobile ? '#bNavStudy' : '#tabStudy').click();
    await page.locator('#btnStudySubMap').click();
    await expect(page.locator('#studyLearningMapPanel')).toBeVisible();
    await expect(page.locator('.lmap-domain-card')).toHaveCount(5);
    await expect(page.locator('.lmap-cluster-card')).toHaveCount(19);

    const firstClusterPracticeBtn = page
      .locator('.lmap-cluster-card[data-cluster-id="D1_C1"] [data-action="practice-cluster"]')
      .first();
    await expect(firstClusterPracticeBtn).toBeDisabled();
    await expect(firstClusterPracticeBtn).toHaveCSS('pointer-events', 'none');

    // 2. Approved user unlocks full catalog -> uses Guided Learning Map end-to-end
    await page.addInitScript(injectApprovedUserInit, TEST_CATALOG_KEY);
    await page.reload();
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      `מאגר פעיל: ${TOTAL_CATALOG_QUESTIONS}`
    );

    await page.locator(isMobile ? '#bNavStudy' : '#tabStudy').click();
    await page.locator('#btnStudySubMap').click();
    await expect(page.locator('#studyLearningMapPanel')).toBeVisible();

    const mapOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mapOverflow).toBe(false);

    // Open 5-Question Concept Card inside D1_C1 and verify unique coverage text
    const d1c1Card = page.locator('.lmap-cluster-card[data-cluster-id="D1_C1"]');
    await expect(d1c1Card.locator('.lmap-cluster-meta')).toContainText('כוסו');
    await d1c1Card.locator('.lmap-concept-summary').click();
    await expect(d1c1Card.locator('.lmap-fiveq-grid')).toBeVisible();

    // Practice cluster D1_C1 directly -> filters Study Mode to cluster:D1_C1, shows 0-attempt badge & unseen pill
    await d1c1Card.locator('[data-action="practice-cluster"]').click();
    await expect(page.locator('#studyPracticePanel')).toBeVisible();
    await expect(page.locator('#studyCategoryFilter')).toHaveValue('cluster:D1_C1');
    await expect(page.locator('#studyQAttempts')).toContainText('טרם תורגלה');
    const unseenBefore = await page.locator('#studyUnseenBadge').textContent();
    expect(unseenBefore).toContain('חדשות');

    // Answer question -> live attempts badge updates to "תורגלה פעם 1" and unseen count decreases by 1
    await page.locator('#studyOptionsContainer .option-item').first().click();
    await expect(page.locator('#studyQAttempts')).toContainText('תורגלה פעם 1');
    const unseenAfter = await page.locator('#studyUnseenBadge').textContent();
    expect(unseenAfter).not.toBe(unseenBefore);

    await expect(page.locator('#studyExplanationBox')).toBeVisible();
    await page.locator('#studyExplanationBox .expl-accordion-summary').click();
    await expect(page.locator('#studyExplanationBox .expl-reading-ref')).toBeVisible();

    const studyOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(studyOverflow).toBe(false);
  });
});
