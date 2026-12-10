import { test, expect } from '@playwright/test';
import { TOTAL_CATALOG_QUESTIONS } from '../../app/js/config.js';
import { loadTestCatalogKey } from '../helpers/load-test-questions.js';

const TEST_CATALOG_KEY = loadTestCatalogKey();

test.describe('Characterization E2E Suite (Laptop, Tablet, Pixel 10 Pro XL, Galaxy S25)', () => {
  test('renders appropriate responsive navigation and zero horizontal overflow across all 4 screens [NAV-01..03, A11Y-01]', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      String(TOTAL_CATALOG_QUESTIONS)
    );
    const viewport = page.viewportSize();
    const isSmartphone = viewport && viewport.width <= 640;

    if (isSmartphone) {
      await expect(page.locator('#mobileBottomNav')).toBeVisible();
      await expect(page.locator('#mobileSectionIndicator')).toBeVisible();
      await expect(page.locator('.nav-tabs')).toBeHidden();
    } else {
      await expect(page.locator('.nav-tabs')).toBeVisible();
      await expect(page.locator('#mobileBottomNav')).toBeHidden();
    }

    const tabs = [
      { tab: 'exam', desktopBtn: '#tabExam', mobileBtn: '#bNavExam', screen: '#screenExamSetup' },
      {
        tab: 'study',
        desktopBtn: '#tabStudy',
        mobileBtn: '#bNavStudy',
        screen: '#screenStudyMode',
      },
      {
        tab: 'saved-exams',
        desktopBtn: '#tabSavedExams',
        mobileBtn: '#bNavSaved',
        screen: '#screenSavedExams',
      },
      { tab: 'stats', desktopBtn: '#tabStats', mobileBtn: '#bNavStats', screen: '#screenStats' },
    ];

    for (const item of tabs) {
      const trigger = isSmartphone ? item.mobileBtn : item.desktopBtn;
      await page.locator(trigger).click();
      await expect(page.locator(item.screen)).toBeVisible();

      // Verify zero horizontal overflow on this screen at this device size
      const hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth;
      });
      expect(hasOverflow).toBe(false);
    }
  });

  test('completes Exam Mode flow: start 10-question exam, select, eliminate, flag, and submit [EXAM-01..09]', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      String(TOTAL_CATALOG_QUESTIONS)
    );

    // Enable optional government exam pace countdown timer before starting
    await page.locator('#examTimerPaceLabel').click();
    await expect(page.locator('#examTimerPaceOption')).toBeChecked();

    // Start 10-question exam
    await page.locator('#screenExamSetup button.btn-primary').click();
    await expect(page.locator('#screenActiveExam')).toBeVisible();
    await expect(page.locator('#examProgressCount')).toContainText('1 מתוך 10');
    await expect(page.locator('#examQSource')).toBeHidden();
    await expect(page.locator('#examTimerBadge')).toBeVisible();
    await expect(page.locator('#examTimerValue')).toHaveText(/^(15:00|14:5\d)$/);

    // Select first option
    const firstOption = page.locator('#examOptionsContainer .option-item').first();
    await firstOption.click();
    await expect(firstOption).toHaveClass(/selected/);

    // Eliminate first option -> should unselect and mark eliminated
    await firstOption.locator('.btn-eliminate-option').click();
    await expect(firstOption).toHaveClass(/eliminated/);
    await expect(firstOption).not.toHaveClass(/selected/);

    // Flag question
    await page.locator('#examFlagBtn').click();
    await expect(page.locator('#examFlagBtn')).toHaveClass(/flagged/);

    // Jump to question 10 via Quick Grid
    await page.locator('#examQuickGrid .grid-q-btn').nth(9).click();
    await expect(page.locator('#examProgressCount')).toContainText('10 מתוך 10');

    // Accept unanswered confirmation modal (<dialog>) and submit
    await page.locator('#btnSubmitExam').click();
    await expect(page.locator('#appModalDialog')).toBeVisible();
    await page.locator('#appModalConfirmBtn').click();

    await expect(page.locator('#screenExamResults')).toBeVisible();
    await expect(page.locator('#examTimerBadge')).toBeHidden();
    await expect(page.locator('#resTotalCount')).toHaveText('10');
    await expect(page.locator('#examReviewList .expl-rationale-block').first()).toBeAttached();
    await expect(page.locator('#examReviewList .review-item.was-flagged')).toHaveCount(1);
    await expect(page.locator('#examReviewList .badge-flagged')).toHaveCount(1);

    // Filter results to flagged questions only, then restore all
    await page.locator('#btnReviewFilterFlagged').click();
    await expect(page.locator('#examReviewList .review-item:visible')).toHaveCount(1);
    await page.locator('#btnReviewFilterAll').click();
    await expect(page.locator('#examReviewList .review-item:visible')).toHaveCount(10);

    // Return to Exam Setup -> lastCompletedExam summary card persists across reload & rewatches cleanly
    await page.locator('button[data-action="reset-exam-to-setup"]').click();
    await expect(page.locator('#screenExamSetup')).toBeVisible();
    await expect(page.locator('#lastExamSummaryCard')).toBeVisible();
    await expect(page.locator('#lastExamFlaggedBadge')).toContainText('1');

    await page.reload();
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      String(TOTAL_CATALOG_QUESTIONS)
    );
    await expect(page.locator('#lastExamSummaryCard')).toBeVisible();
    await expect(page.locator('#lastExamFlaggedBadge')).toContainText('1');

    await page.locator('#btnRewatchLastExam').click();
    await expect(page.locator('#screenExamResults')).toBeVisible();
    await expect(page.locator('#examReviewList .review-item')).toHaveCount(10);
    await expect(page.locator('#examReviewList .badge-flagged')).toHaveCount(1);
    const resultsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(resultsOverflow).toBe(false);
  });

  test('completes Study Mode flow and copies AI prompt without modal alerts [STUDY-01..05]', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/');
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      String(TOTAL_CATALOG_QUESTIONS)
    );

    const viewport = page.viewportSize();
    const isSmartphone = viewport && viewport.width <= 640;
    await page.locator(isSmartphone ? '#bNavStudy' : '#tabStudy').click();
    await expect(page.locator('#screenStudyMode')).toBeVisible();

    let alertFired = false;
    page.on('dialog', (dialog) => {
      alertFired = true;
      dialog.dismiss();
    });

    // Eliminate and restore first option before answering in Study Mode
    const firstStudyOption = page.locator('#studyOptionsContainer .option-item').first();
    await firstStudyOption.locator('.btn-eliminate-option').click();
    await expect(firstStudyOption).toHaveClass(/eliminated/);
    await expect(firstStudyOption.locator('.btn-eliminate-option')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.locator('#studyExplanationBox')).toBeHidden();

    // Clicking the eliminated option text or rail border must NOT accidentally answer or reveal
    await expect(firstStudyOption.locator('.option-select-area')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    await firstStudyOption.locator('.option-select-area').click({ force: true });
    await expect(page.locator('#studyExplanationBox')).toBeHidden();
    await expect(page.locator('#appGlobalToast')).toContainText('אפשרות זו פסולה');

    await firstStudyOption.locator('.btn-eliminate-option').click();
    await expect(firstStudyOption).not.toHaveClass(/eliminated/);

    // Click first study option select area
    await firstStudyOption.locator('.option-select-area').click();
    await expect(page.locator('#studyExplanationBox')).toBeVisible();
    await expect(page.locator('#studyOptionsContainer .btn-eliminate-option')).toHaveCount(0);

    await expect(page.locator('#btnStudyHardOnly')).toBeDisabled();

    // Click Copy for AI button
    await page.locator('#btnCopyStudyAI').click();
    expect(alertFired).toBe(false);
    await expect(page.locator('#appGlobalToast')).toContainText('הועתקו בהצלחה');
  });

  test('reserves and releases a Saved Exam and updates active question pool counter [SAVED-01..05]', async ({
    page,
  }) => {
    await page.addInitScript((catalogKey) => {
      const user = {
        uid: 'e2e-saved-user',
        displayName: 'סטודנט מאושר',
        email: 'approved@hospital.org.il',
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
    }, TEST_CATALOG_KEY);

    await page.goto('/');
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      `מאגר פעיל: ${TOTAL_CATALOG_QUESTIONS}`
    );

    const viewport = page.viewportSize();
    const isSmartphone = viewport && viewport.width <= 640;
    await page.locator(isSmartphone ? '#bNavSaved' : '#tabSavedExams').click();
    await expect(page.locator('#screenSavedExams')).toBeVisible();

    await page.locator('#savedAddSection button.btn-primary').click();
    await expect(page.locator('#savedSlotsCount')).toHaveText('1 / 3');
    await expect(page.locator('#totalQuestionsHeader')).not.toContainText(
      `מאגר פעיל: ${TOTAL_CATALOG_QUESTIONS}`
    );

    // Release saved exam via accessible <dialog> confirmation
    await page.locator('#savedExamsList .saved-slot-card button.btn-outline').click();
    await expect(page.locator('#appModalDialog')).toBeVisible();
    await page.locator('#appModalConfirmBtn').click();
    await expect(page.locator('#savedSlotsCount')).toHaveText('0 / 3');
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      String(TOTAL_CATALOG_QUESTIONS)
    );
  });

  test('verifies CSP meta tag, RTL/ARIA landmarks, Practice Weakest Category, and Stats Reset across viewports [STATS-03, STATS-04, A11Y-01]', async ({
    page,
  }) => {
    await page.addInitScript((catalogKey) => {
      const user = {
        uid: 'e2e-stats-user',
        displayName: 'סטודנט מאושר',
        email: 'approved-stats@hospital.org.il',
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
    }, TEST_CATALOG_KEY);

    await page.goto('/');
    await expect(page.locator('#totalQuestionsHeader')).toContainText(
      `מאגר פעיל: ${TOTAL_CATALOG_QUESTIONS}`
    );

    // 1. Verify RTL document attributes and landmarks [A11Y-01]
    await expect(page.locator('html')).toHaveAttribute('lang', 'he');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();

    // 2. Verify Content-Security-Policy meta tag forbids unsafe-inline scripts
    const cspContent = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(cspContent).toBeTruthy();
    const scriptSrcDirective =
      cspContent
        ?.split(';')
        .map((d) => d.trim())
        .find((d) => d.startsWith('script-src')) || '';
    expect(scriptSrcDirective).toContain("'self'");
    expect(scriptSrcDirective).not.toContain("'unsafe-inline'");

    // 3. Verify Exam-Hard Study filter (60 items + badge), answer a question, then test Practice Weakest Category [STATS-03]
    const viewport = page.viewportSize();
    const isSmartphone = viewport && viewport.width <= 640;
    await page.locator(isSmartphone ? '#bNavStudy' : '#tabStudy').click();
    const studyHardBtn = page.locator('#btnStudyHardOnly');
    await expect(studyHardBtn).toBeEnabled();
    await expect(page.locator('#studyHardCount')).toHaveText('60');
    await studyHardBtn.click();
    await expect(studyHardBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#studyTotalCount')).toHaveText('60');
    await expect(page.locator('#studyQDifficulty')).toBeVisible();
    await studyHardBtn.click();
    await expect(studyHardBtn).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#studyOptionsContainer .option-item').first().click();

    await page.locator(isSmartphone ? '#bNavStats' : '#tabStats').click();
    await expect(page.locator('#screenStats')).toBeVisible();
    await expect(page.locator('#statTotalAnswered')).toHaveText('1');

    await page.locator('[data-action="practice-weakest-category"]').click();
    await expect(page.locator('#screenStudyMode')).toBeVisible();
    await expect(page.locator('#studyCategoryFilter')).not.toHaveValue('ALL');

    // 4. Navigate back to Stats and reset statistics via accessible <dialog> [STATS-04]
    await page.locator(isSmartphone ? '#bNavStats' : '#tabStats').click();
    await page.locator('[data-action="confirm-reset-stats"]').click();
    await expect(page.locator('#appModalDialog')).toBeVisible();
    await page.locator('#appModalConfirmBtn').click();
    await expect(page.locator('#statTotalAnswered')).toHaveText('0');
  });
});
