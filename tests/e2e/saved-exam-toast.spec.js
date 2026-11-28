import { test, expect } from '@playwright/test';
import { TOTAL_CATALOG_QUESTIONS } from '../../app/js/config.js';
import { loadTestCatalogKey } from '../helpers/load-test-questions.js';

const TEST_CATALOG_KEY = loadTestCatalogKey();

test.describe('SAVED-TOAST: Saved Exam Success Notification Layout & Responsiveness', () => {
  test('renders long success message properly contained, wrapped, and elevated above nav bar across all device viewports', async ({
    page,
  }) => {
    await page.addInitScript((catalogKey) => {
      const user = {
        uid: 'e2e-saved-toast-user',
        displayName: 'סטודנטית מאושרת',
        email: 'approved-toast@hospital.org.il',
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
    const isMobile = Boolean(viewport && viewport.width <= 640);

    // Navigate to Saved Exams tab
    await page.locator(isMobile ? '#bNavSaved' : '#tabSavedExams').click();
    await expect(page.locator('#screenSavedExams')).toBeVisible();

    // Select a long-title active exam: 'מבחן מסכם בהדרכה קלינית 2023 (הדסה/העברית)'
    const select = page.locator('#savedExamSourceSelect');
    await select.selectOption('מבחן מסכם בהדרכה קלינית 2023 (הדסה/העברית)');

    // Click 'שמור ונעל מבחן זה'
    await page.locator('#savedAddSection button.btn-primary').click();

    // Verify toast notification appears
    const toast = page.locator('#appGlobalToast');
    await expect(toast).toBeVisible();
    await expect(toast).toHaveClass(/visible/);

    // Verify full Hebrew text is present without truncation
    await expect(toast).toContainText('מבחן מסכם בהדרכה קלינית 2023 (הדסה/העברית)');
    await expect(toast).toContainText('נשמר בהצלחה!');
    await expect(toast).toContainText('97 שאלות בודדו מחוץ למאגר');

    // Verify bounding box and layout containment within viewport
    const toastBox = await toast.boundingBox();
    expect(toastBox).not.toBeNull();
    if (!toastBox || !viewport) return;

    // 1. Horizontal containment: must not overflow left or right of viewport
    expect(toastBox.x).toBeGreaterThanOrEqual(8);
    expect(toastBox.x + toastBox.width).toBeLessThanOrEqual(viewport.width - 8);

    // 2. Vertical containment: must remain within viewport
    expect(toastBox.y).toBeGreaterThanOrEqual(0);
    expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(viewport.height);

    // 3. On mobile viewports: must be elevated above bottom nav bar (height 64px)
    if (isMobile) {
      const bottomNav = page.locator('.mobile-bottom-nav');
      await expect(bottomNav).toBeVisible();
      const navBox = await bottomNav.boundingBox();
      if (navBox) {
        // The bottom of the toast must be above the top of the mobile bottom nav bar
        expect(toastBox.y + toastBox.height).toBeLessThanOrEqual(navBox.y);
      }
    }

    // 4. Zero document-level horizontal scrollbar created by the toast
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    // 5. Computed styling verifies wrapping and text alignment
    const computedStyles = await toast.evaluate((el) => {
      const s = window.getComputedStyle(el);
      return {
        whiteSpace: s.whiteSpace,
        textAlign: s.textAlign,
      };
    });
    expect(computedStyles.whiteSpace).toBe('normal');
    expect(computedStyles.textAlign).toBe('center');

    // Capture visual snapshot for Pixel 10 Pro XL verification
    if (test.info().project.name === 'pixel-10-pro-xl') {
      await page.screenshot({ path: 'test-results/pixel-10-pro-xl-toast.png', fullPage: false });
    }
  });
});
