/**
 * Application Entrypoint (`app/js/main.js`)
 * Wires Store, Storage (`v2` keys), Router, Toast, Dialog, Question Repository,
 * Event Delegation, Invite-Only Access Control, Demo Mode, and Feature Controllers.
 */

import { ACCESS_STATUSES, CATEGORIES, EXAM_DOMAINS, TOTAL_CATALOG_QUESTIONS } from './config.js';
import { createStore, createInitialState } from './core/store.js';
import { createStorageAdapter } from './core/storage.js';
import { createRouter } from './core/router.js';
import { delegate, onAction } from './core/events.js';
import { createToastController } from './ui/toast.js';
import { createDialogController } from './ui/dialog.js';
import {
  clearQuestionsCatalogCache,
  loadEncryptedQuestionsCatalog,
  loadQuestionsCatalog,
} from './services/question-repository.js';
import {
  getActiveQuestionPool,
  extractUniqueSources,
  reconcileUserProgressWithCatalog,
} from './domain/question-pool.js';
import {
  populateExamSetupSelectors,
  renderLastCompletedExamCard,
} from './features/exam/exam-view.js';
import { createExamController } from './features/exam/exam-controller.js';
import { populateStudyCategorySelector } from './features/study/study-view.js';
import { createStudyController } from './features/study/study-controller.js';
import { createSavedExamsController } from './features/saved-exams/saved-exams-controller.js';
import { createStatsController } from './features/stats/stats-controller.js';
import { createAuthController } from './features/auth/auth-controller.js';
import { createDemoBannerView } from './features/auth/demo-banner-view.js';
import { createReportService } from './services/report-service.js';
import { createAccessControlService } from './services/access-control-service.js';
import { normalizeEmail } from './domain/access-control.js';
import { isAdminUser } from './domain/question-report.js';
import { createReportController } from './features/report-issue/report-controller.js';
import { createPwaService } from './services/pwa.js';

export function mountApplication({
  window = globalThis.window,
  document = globalThis.document,
  localStorage = globalThis.localStorage,
  sessionStorage = globalThis.sessionStorage,
  navigator = globalThis.navigator,
  fetchFn = (...args) => globalThis.fetch(...args),
  preloadedQuestions = null,
  firebaseSdk = null,
  autoInitCloudSync = false,
  confirmAction: customConfirmAction = null,
} = {}) {
  const store = createStore(createInitialState());
  const storage = createStorageAdapter({ localStorage, sessionStorage });
  const toast = createToastController({ document });
  const dialog = createDialogController({ document });
  const demoBannerView = createDemoBannerView({ document });

  const confirmAction =
    customConfirmAction ||
    ((optionsOrMsg) => {
      const opts =
        typeof optionsOrMsg === 'string' ? { message: optionsOrMsg } : optionsOrMsg || {};
      return dialog.confirmDialog(opts);
    });

  const controllers = {};
  let hasFullCatalog = false;
  let isUnlockingCatalog = false;
  let catalogUnlockFailed = false;
  let inFlightUnlockPromise = null;
  let inFlightUnlockEpoch = -1;
  let catalogEpoch = 0;
  let hadAuthenticatedUser = false;
  let latestAccessDecision = {
    status: ACCESS_STATUSES.GUEST,
    approved: false,
    isAdmin: false,
    keyBase64: '',
    telegramUrl: '',
    note: '',
    requestCooldownUntil: 0,
  };

  const router = createRouter({
    document,
    sessionStorage,
    getState: () => store.getState(),
    onTabActivated: (tabId) => {
      store.setState({ activeTab: tabId }, 'router/switch-tab');
      if (tabId === 'exam' && controllers.exam) {
        const state = store.getState();
        if (state.activeExamScreen === 'ACTIVE' && state.currentExam?.questions?.length > 0) {
          controllers.exam.syncActiveExamDOM();
        }
      } else if (tabId === 'study' && controllers.study) {
        controllers.study.syncStudyDOM();
      } else if (tabId === 'saved-exams' && controllers.savedExams) {
        controllers.savedExams.renderSavedExamsUI();
      } else if (tabId === 'stats' && controllers.stats) {
        controllers.stats.renderStats();
      }
    },
  });

  function updateHeaderCounter() {
    const state = store.getState();
    const totalCount = state.allQuestions ? state.allQuestions.length : 0;
    const activePool = getActiveQuestionPool(state.allQuestions, state.savedExams);
    const activeCount = activePool.length;
    const hardCount = activePool.filter((q) => q.difficulty === 'hard').length;
    const quarantinedCount = Math.max(0, totalCount - activeCount);
    const savedCount = state.savedExams ? state.savedExams.length : 0;

    const examHardCountEl = document?.getElementById('examHardCount');
    if (examHardCountEl) {
      examHardCountEl.textContent = String(hardCount);
    }
    const studyHardCountEl = document?.getElementById('studyHardCount');
    if (studyHardCountEl) {
      studyHardCountEl.textContent = String(hardCount);
    }

    const headerEl = document?.getElementById('totalQuestionsHeader');
    if (headerEl) {
      if (totalCount === 0) {
        headerEl.textContent = '⚠️ שגיאה בטעינת מאגר השאלות — בדוק חיבור לאינטרנט';
      } else if (
        !hasFullCatalog &&
        !preloadedQuestions &&
        totalCount > 0 &&
        totalCount < TOTAL_CATALOG_QUESTIONS
      ) {
        headerEl.textContent = `מצב הדגמה: ${totalCount} שאלות פתוחות מתוך ${TOTAL_CATALOG_QUESTIONS} שאלות במאגר`;
      } else if (quarantinedCount === 0) {
        headerEl.textContent = `מאגר פעיל: ${totalCount} שאלות מאומתות`;
      } else {
        headerEl.textContent = `מאגר פעיל: ${activeCount} שאלות (${quarantinedCount} שמורות ב-${savedCount} מבחנים) • ${totalCount} סה"כ`;
      }
    }

    const navSavedBadge = document?.getElementById('navSavedBadge');
    if (navSavedBadge) {
      navSavedBadge.textContent = `${savedCount}/3`;
    }

    const bNavSavedBadge = document?.getElementById('bNavSavedBadge');
    if (bNavSavedBadge) {
      bNavSavedBadge.textContent = `${savedCount}/3`;
      bNavSavedBadge.style.display = savedCount > 0 ? 'inline-block' : 'none';
    }

    renderLastCompletedExamCard({ document, lastCompletedExam: state.lastCompletedExam });
    controllers.exam?.syncBlueprintNoticeUI();

    router.updateMobileSectionIndicator();
  }

  function renderDemoBanner() {
    if (preloadedQuestions) return;
    const state = store.getState();
    const loadedCount = Array.isArray(state.allQuestions) ? state.allQuestions.length : 0;
    const currentUser = state.auth?.user || null;

    demoBannerView.render({
      status: latestAccessDecision.status,
      approved: latestAccessDecision.approved,
      isAdmin: latestAccessDecision.isAdmin,
      hasFullCatalog,
      isUnlockingCatalog,
      catalogUnlockFailed,
      user: currentUser,
      note: latestAccessDecision.note || '',
      telegramUrl: latestAccessDecision.telegramUrl || '',
      loadedCount: loadedCount || 10,
      requestCooldownUntil: latestAccessDecision.requestCooldownUntil || 0,
    });
  }

  function updateMistakesUI() {
    const state = store.getState();
    const count = state.mistakes ? state.mistakes.size : 0;
    const navBadge = document?.getElementById('navMistakesBadge');
    const bNavMistakesBadge = document?.getElementById('bNavMistakesBadge');
    const pillCount = document?.getElementById('examMistakesPill');
    const studyCount = document?.getElementById('studyMistakesCount');

    if (navBadge) {
      navBadge.textContent = `${count} טעויות לחיזוק`;
      navBadge.style.display = count > 0 ? 'inline-block' : 'none';
    }
    if (bNavMistakesBadge) {
      bNavMistakesBadge.textContent = String(count);
      bNavMistakesBadge.style.display = count > 0 ? 'inline-block' : 'none';
    }
    if (pillCount) {
      pillCount.textContent = `מאגר טעויות בלבד (${count})`;
    }
    if (studyCount) {
      studyCount.textContent = String(count);
    }

    router.updateMobileSectionIndicator();
  }

  function refreshStudyCategorySelector() {
    const state = store.getState();
    const activeQuestions = getActiveQuestionPool(state.allQuestions, state.savedExams);
    populateStudyCategorySelector({
      document,
      categories: CATEGORIES,
      domains: EXAM_DOMAINS,
      activeQuestions,
    });
  }

  function notifyCloudSyncPush() {
    if (controllers.auth) {
      controllers.auth.schedulePush();
    } else if (window?.cloudSync && typeof window.cloudSync.schedulePush === 'function') {
      window.cloudSync.schedulePush();
    }
  }

  const examController = createExamController({
    document,
    store,
    storage,
    router,
    toast,
    confirmAction,
    getIsDemoMode: () => !hasFullCatalog && !preloadedQuestions,
    onProgressChanged: () => {
      updateMistakesUI();
      updateHeaderCounter();
      refreshStudyCategorySelector();
      statsController.renderStats();
      savedExamsController.renderSavedExamsUI();
      notifyCloudSyncPush();
    },
  });

  const studyController = createStudyController({
    document,
    navigator,
    store,
    storage,
    toast,
    getIsDemoMode: () => !hasFullCatalog && !preloadedQuestions,
    onProgressChanged: () => {
      updateMistakesUI();
      statsController.renderStats();
      studyController.renderLearningMap();
      notifyCloudSyncPush();
    },
    onStudyViewChanged: () => {
      router.updateMobileSectionIndicator();
    },
  });

  const savedExamsController = createSavedExamsController({
    document,
    store,
    storage,
    router,
    toast,
    confirmAction,
    getIsDemoMode: () => !hasFullCatalog && !preloadedQuestions,
    onPoolChanged: () => {
      updateHeaderCounter();
      refreshStudyCategorySelector();
      studyController.initStudyMode();
      studyController.renderLearningMap();
      statsController.renderStats();
      notifyCloudSyncPush();
    },
    onExamStarted: () => {
      examController.syncActiveExamDOM();
    },
  });

  const statsController = createStatsController({
    document,
    store,
    storage,
    router,
    toast,
    confirmAction,
    getIsDemoMode: () => !hasFullCatalog && !preloadedQuestions,
    onPracticeWeakestCategory: (categoryName) => {
      studyController.practiceCategory(categoryName);
    },
    onStatsReset: () => {
      updateMistakesUI();
      studyController.initStudyMode();
      if (store.getState().activeTab === 'study') {
        studyController.syncStudyDOM();
      } else {
        studyController.renderLearningMap();
      }
      if (controllers.auth) {
        controllers.auth.resetCloudData();
      } else if (window?.cloudSync && typeof window.cloudSync.resetCloudData === 'function') {
        window.cloudSync.resetCloudData();
      }
    },
  });

  let accessControlService = null;

  async function bootstrapDemoFallbackIfEmpty() {
    if ((store.getState().allQuestions?.length || 0) > 0) {
      renderDemoBanner();
      return true;
    }
    try {
      const demoQuestions = await loadQuestionsCatalog('./data/questions-demo.json', fetchFn);
      if (window) window.EXAM_QUESTIONS = demoQuestions;
      bootstrapWithQuestions(demoQuestions, { preserveActiveTab: true });
      renderDemoBanner();
      return true;
    } catch (demoErr) {
      console.error('Failed to load demo catalog:', demoErr);
      bootstrapWithQuestions([], { preserveActiveTab: true });
      renderDemoBanner();
      toast?.showToast('שגיאה בטעינת מאגר השאלות. בדוק את החיבור לאינטרנט ורענן את הדף.');
      return false;
    }
  }

  async function unlockFullCatalogWithKey(
    keyBase64,
    expectedEpoch = catalogEpoch,
    { maxAttempts = 2 } = {}
  ) {
    if (hasFullCatalog || preloadedQuestions) {
      catalogUnlockFailed = false;
      return true;
    }
    if (!keyBase64) {
      return false;
    }
    if (inFlightUnlockPromise && inFlightUnlockEpoch === expectedEpoch) {
      return inFlightUnlockPromise;
    }

    const cryptoImpl = window?.crypto || globalThis.crypto;
    isUnlockingCatalog = true;
    catalogUnlockFailed = false;
    inFlightUnlockEpoch = expectedEpoch;

    const runPromise = (async () => {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const fullQuestions = await loadEncryptedQuestionsCatalog({
            keyBase64,
            url: './data/questions.enc.json',
            fetchImpl: fetchFn,
            cryptoImpl,
          });
          if (expectedEpoch !== catalogEpoch || !latestAccessDecision.approved) {
            return false;
          }
          hasFullCatalog = true;
          catalogUnlockFailed = false;
          if (window) window.EXAM_QUESTIONS = fullQuestions;
          bootstrapWithQuestions(fullQuestions, { preserveActiveTab: true });
          renderDemoBanner();
          return true;
        } catch (err) {
          if (expectedEpoch !== catalogEpoch || !latestAccessDecision.approved) {
            return false;
          }
          if (attempt < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 250));
          } else {
            catalogUnlockFailed = true;
            throw err;
          }
        }
      }
      return false;
    })().finally(() => {
      if (inFlightUnlockEpoch === expectedEpoch) {
        inFlightUnlockPromise = null;
        isUnlockingCatalog = false;
      }
    });

    inFlightUnlockPromise = runPromise;
    return runPromise;
  }

  async function revertToDemoCatalogIfNeeded() {
    if (preloadedQuestions) {
      return;
    }
    const currentLen = store.getState().allQuestions?.length || 0;
    if (!hasFullCatalog && currentLen > 0) {
      return;
    }
    hasFullCatalog = false;
    if (window) window.EXAM_QUESTIONS = null;
    clearQuestionsCatalogCache();
    store.setState(
      {
        activeExamScreen: 'SETUP',
        currentExam: null,
        currentStudy: null,
      },
      'app/revert-demo'
    );
    try {
      const demoQuestions = await loadQuestionsCatalog('./data/questions-demo.json', fetchFn);
      if (window) window.EXAM_QUESTIONS = demoQuestions;
      bootstrapWithQuestions(demoQuestions, { preserveActiveTab: true });
    } catch (err) {
      console.warn('Could not reload demo catalog on sign-out:', err);
      toast?.showToast('שגיאה בטעינת שאלות ההדגמה. בדוק את החיבור לאינטרנט.');
    }
  }

  const authController = createAuthController({
    document,
    store,
    storage,
    toast,
    notifyError: (message) => dialog.alertDialog({ title: 'שגיאת התחברות לענן', message }),
    firebaseSdk,
    resolveCloudAuthorization: async (user) => {
      hadAuthenticatedUser = true;
      const userIsAdmin = isAdminUser(user);
      const cachedApproval = accessControlService?.loadCachedApproval?.();
      const cachedMatchesUser = Boolean(
        cachedApproval?.approved === true &&
        cachedApproval?.keyBase64 &&
        normalizeEmail(cachedApproval.email) === normalizeEmail(user?.email)
      );
      const preserveApprovedWhileChecking = Boolean(
        userIsAdmin || hasFullCatalog || cachedMatchesUser
      );
      latestAccessDecision = {
        status: ACCESS_STATUSES.CHECKING,
        approved: preserveApprovedWhileChecking,
        isAdmin: userIsAdmin,
        keyBase64: cachedMatchesUser
          ? cachedApproval.keyBase64
          : latestAccessDecision.keyBase64 || '',
        telegramUrl: latestAccessDecision.telegramUrl || '',
        note: '',
        requestCooldownUntil: 0,
      };
      renderDemoBanner();

      if (!accessControlService) {
        return { allowed: true };
      }
      const decision = await accessControlService.checkUserAccess(user);
      const authNow = authController.getAuthUser();
      if (authNow && authNow.uid !== user.uid) {
        return { allowed: false, status: ACCESS_STATUSES.GUEST };
      }
      if (!decision.approved) {
        catalogEpoch += 1;
      }
      latestAccessDecision = { ...decision };

      if (decision.approved) {
        if (!hasFullCatalog && !preloadedQuestions) {
          if (decision.keyBase64) {
            try {
              const unlocked = await unlockFullCatalogWithKey(decision.keyBase64, catalogEpoch);
              if (!unlocked && !hasFullCatalog) {
                catalogUnlockFailed = true;
                await bootstrapDemoFallbackIfEmpty();
              }
            } catch (decryptErr) {
              catalogUnlockFailed = true;
              console.warn('Failed to decrypt full catalog:', decryptErr);
              await bootstrapDemoFallbackIfEmpty();
              toast?.showToast(
                'שגיאה בטעינת או פענוח המאגר המלא. בדוק את החיבור לאינטרנט ונסה שוב.'
              );
            }
          } else if (!decision.isAdmin) {
            catalogUnlockFailed = true;
            await bootstrapDemoFallbackIfEmpty();
          }
        }
      } else {
        catalogUnlockFailed = false;
        const navRef = window?.navigator ?? navigator;
        const isOfflineNow = Boolean(navRef && navRef.onLine === false);
        if (decision.lookupFailed && !isOfflineNow) {
          toast?.showToast('לא ניתן היה לאמת הרשאות מול הענן. בדוק את החיבור לאינטרנט.');
        }
        await revertToDemoCatalogIfNeeded();
      }

      if (!decision.isAdmin) {
        accessControlService.subscribeUserAccess(
          user,
          () => {
            const currentUser = authController.getAuthUser();
            if (!currentUser || currentUser.uid !== user.uid) return;
            const prevApproved = Boolean(latestAccessDecision.approved);
            authController.refreshAuthorization().then((ok) => {
              if (!prevApproved && ok) {
                toast?.showToast(
                  hasFullCatalog
                    ? `אושרת! המאגר המלא (${TOTAL_CATALOG_QUESTIONS} שאלות) נפתח בהצלחה 🎉`
                    : 'חשבונך אושר על ידי מנהל המערכת! 🎉'
                );
              } else if (prevApproved && !ok) {
                toast?.showToast('הגישה לחשבונך הושהתה על ידי מנהל המערכת.');
              }
            });
          },
          { status: decision.status, approved: decision.approved }
        );
      } else {
        accessControlService.unsubscribeUserAccess();
      }

      renderDemoBanner();
      return {
        allowed: Boolean(decision.approved),
        status: decision.status,
      };
    },
    onRemoteMerged: () => {
      if (hasFullCatalog) {
        const cur = store.getState();
        const reconciled = reconcileUserProgressWithCatalog({
          allQuestions: cur.allQuestions,
          mistakes: cur.mistakes,
          mistakeTimestamps: cur.mistakeTimestamps,
          savedExams: cur.savedExams,
        });
        if (reconciled.changed) {
          store.setState(
            {
              mistakes: reconciled.mistakes,
              mistakeTimestamps: reconciled.mistakeTimestamps,
              savedExams: reconciled.savedExams,
            },
            'app/reconcile-catalog-after-sync'
          );
          storage.saveProgress({
            mistakes: reconciled.mistakes,
            mistakeTimestamps: reconciled.mistakeTimestamps,
            savedExams: reconciled.savedExams,
            releasedSavedExams: cur.releasedSavedExams || {},
            lastCompletedExam: cur.lastCompletedExam || null,
            userStats: cur.userStats,
          });
        }
      }
      updateMistakesUI();
      updateHeaderCounter();
      refreshStudyCategorySelector();
      statsController.renderStats();
      savedExamsController.renderSavedExamsUI();
      const curStudy = store.getState().currentStudy;
      if (!curStudy || Object.keys(curStudy.userAnswers || {}).length === 0) {
        studyController.initStudyMode();
      }
      if (store.getState().activeTab === 'study') {
        studyController.syncStudyDOM();
      } else {
        studyController.renderLearningMap();
      }
      if (
        latestAccessDecision.approved &&
        !hasFullCatalog &&
        !isUnlockingCatalog &&
        !preloadedQuestions
      ) {
        if (latestAccessDecision.keyBase64) {
          unlockFullCatalogWithKey(latestAccessDecision.keyBase64, catalogEpoch).catch(() =>
            renderDemoBanner()
          );
        } else {
          authController.refreshAuthorization();
        }
      }
    },
    onAuthChanged: (user) => {
      if (user) {
        hadAuthenticatedUser = true;
      } else {
        const wasSignedIn = hadAuthenticatedUser;
        hadAuthenticatedUser = false;
        catalogEpoch += 1;
        catalogUnlockFailed = false;
        isUnlockingCatalog = false;
        inFlightUnlockPromise = null;
        accessControlService?.unsubscribeUserAccess?.();
        accessControlService?.clearCachedApproval?.();
        latestAccessDecision = {
          status: ACCESS_STATUSES.GUEST,
          approved: false,
          isAdmin: false,
          keyBase64: '',
          telegramUrl: latestAccessDecision.telegramUrl || '',
          note: '',
          requestCooldownUntil: 0,
        };
        if (wasSignedIn) {
          storage.clearAllLocalData();
          const fresh = createInitialState();
          store.setState(
            {
              mistakes: fresh.mistakes,
              mistakeTimestamps: fresh.mistakeTimestamps,
              savedExams: fresh.savedExams,
              releasedSavedExams: fresh.releasedSavedExams,
              lastCompletedExam: fresh.lastCompletedExam,
              userStats: fresh.userStats,
              activeExamScreen: fresh.activeExamScreen,
              currentExam: fresh.currentExam,
              currentStudy: fresh.currentStudy,
            },
            'auth/signout-clear-local'
          );
          studyController.initStudyMode({
            selectedCategory: 'ALL',
            mistakesOnly: false,
            difficultyFilter: 'ALL',
          });
          if (store.getState().activeTab === 'study') {
            studyController.syncStudyDOM();
          }
          updateMistakesUI();
          updateHeaderCounter();
          statsController.renderStats();
          savedExamsController.renderSavedExamsUI();
          if (store.getState().activeTab === 'exam') {
            router.switchTab('exam');
          }
          storage.clearAllLocalData();
        }
        revertToDemoCatalogIfNeeded().then(() => {
          if (wasSignedIn) {
            storage.clearAllLocalData();
          }
          renderDemoBanner();
        });
      }
      reportController.onAuthChanged(user);
    },
  });

  accessControlService = createAccessControlService({
    cloudSync: authController.cloudSync,
    localStorage,
    fetchFn,
    navigator: window?.navigator ?? navigator,
  });

  const reportService = createReportService({
    cloudSync: authController.cloudSync,
    fetchFn,
    navigator: window?.navigator ?? navigator,
  });

  const pwaService = createPwaService({
    window,
    document,
    navigator,
    storage: localStorage,
    toast,
  });

  const reportController = createReportController({
    document,
    navigator: window?.navigator,
    store,
    cloudSync: authController.cloudSync,
    reportService,
    accessControlService,
    toast,
    dialog,
    authController,
    onCatalogKeyUpdated: async (keyBase64) => {
      if (keyBase64 && !hasFullCatalog && !preloadedQuestions) {
        return unlockFullCatalogWithKey(keyBase64);
      }
      return true;
    },
    onContactConfigUpdated: (telegramUrl) => {
      latestAccessDecision = { ...latestAccessDecision, telegramUrl };
      renderDemoBanner();
    },
  });

  demoBannerView.setHandlers({
    onSubmitRequest: async ({ note }) => {
      demoBannerView.setSubmitting(true);
      const res = await accessControlService.submitAccessRequest({ note });
      demoBannerView.setSubmitting(false);

      if (res.alreadyApproved) {
        toast?.showToast(res.message);
        await authController.refreshAuthorization();
        return;
      }

      if (res.ok) {
        latestAccessDecision = {
          ...latestAccessDecision,
          note,
          requestCooldownUntil:
            res.requestCooldownUntil || latestAccessDecision.requestCooldownUntil || 0,
        };
      } else if (res.cooldown && res.requestCooldownUntil) {
        latestAccessDecision = {
          ...latestAccessDecision,
          requestCooldownUntil: res.requestCooldownUntil,
        };
      }
      renderDemoBanner();
      toast?.showToast(res.message || 'שליחת הבקשה הושלמה.');
    },
    onRecheckAccess: async () => {
      demoBannerView.setChecking(true);
      try {
        const ok = await authController.refreshAuthorization();
        if (ok && hasFullCatalog) {
          toast?.showToast(`אושרת! המאגר המלא (${TOTAL_CATALOG_QUESTIONS} שאלות) נפתח בהצלחה 🎉`);
        } else if (ok) {
          toast?.showToast('חשבונך מאושר! (ממתין להגדרת מפתח המאגר בענן)');
        } else {
          toast?.showToast('הגישה עדיין ממתינה לאישור מנהל המערכת.');
        }
      } finally {
        demoBannerView.setChecking(false);
      }
    },
    onOpenAdminSetup: () => {
      reportController.openAdminDashboard({ initialTab: 'users' });
    },
    onRetryCatalogUnlock: async () => {
      demoBannerView.setChecking(true);
      try {
        const ok = await authController.refreshAuthorization();
        if (ok && hasFullCatalog) {
          toast?.showToast(`המאגר המלא (${TOTAL_CATALOG_QUESTIONS} שאלות) נטען בהצלחה 🎉`);
        } else {
          toast?.showToast('טעינת המאגר המלא עדיין נכשלה. בדוק את החיבור לאינטרנט ונסה שוב.');
        }
      } finally {
        demoBannerView.setChecking(false);
        renderDemoBanner();
      }
    },
  });

  controllers.exam = examController;
  controllers.study = studyController;
  controllers.savedExams = savedExamsController;
  controllers.stats = statsController;
  controllers.auth = authController;

  function syncDemoModeLocks(isDemoMode) {
    if (!document) return;
    const selectorLockTitle = 'סינון לפי מקור ונושא זמין למשתמשים מורשים במאגר המלא בלבד';
    const countLockTitle = 'כמות שאלות מעל 10 זמינה למשתמשים מורשים במאגר המלא בלבד';

    for (const selectId of ['examSourceSelect', 'examCategorySelect', 'studyCategoryFilter']) {
      const sel = document.getElementById(selectId);
      if (!sel) continue;
      if (isDemoMode) {
        sel.value = 'ALL';
        sel.disabled = true;
        sel.title = selectorLockTitle;
      } else {
        sel.disabled = false;
        sel.title = '';
      }
    }

    const radios = document.querySelectorAll?.('input[name="examCount"]') || [];
    let radio10 = null;
    let hasEnabledChecked = false;
    radios.forEach((radio) => {
      if (radio.value === '10') radio10 = radio;
      const numericVal = Number(radio.value);
      const isOverTen =
        (Number.isFinite(numericVal) && numericVal > 10) || radio.value === 'BLUEPRINT_100';
      const label = radio.closest?.('.pill-option');
      if (isOverTen) {
        radio.disabled = isDemoMode;
        if (isDemoMode) {
          radio.checked = false;
        }
        if (label) {
          label.classList.toggle('is-demo-locked', isDemoMode);
          label.title = isDemoMode ? countLockTitle : '';
        }
      } else if (radio.checked && !radio.disabled) {
        hasEnabledChecked = true;
      }
    });

    if (isDemoMode && !hasEnabledChecked && radio10) {
      radio10.checked = true;
    }

    examController.syncBlueprintNoticeUI();

    const hardLockTitle = 'סינון שאלות אתגר זמין למשתמשים מורשים במאגר המלא בלבד';
    const hardRadio = document.getElementById('examDifficultyHardOption');
    if (hardRadio) {
      hardRadio.disabled = isDemoMode;
      const hardLabel = hardRadio.closest?.('.pill-option');
      if (hardLabel) {
        hardLabel.classList.toggle('is-demo-locked', isDemoMode);
        hardLabel.title = isDemoMode ? hardLockTitle : '';
      }
      if (isDemoMode) {
        hardRadio.checked = false;
        const allDiffRadio = document.querySelector?.('input[name="examDifficulty"][value="ALL"]');
        if (allDiffRadio) allDiffRadio.checked = true;
      }
    }

    const studyHardBtn = document.getElementById('btnStudyHardOnly');
    if (studyHardBtn) {
      studyHardBtn.disabled = isDemoMode;
      studyHardBtn.title = isDemoMode ? hardLockTitle : '';
    }

    const unseenLockTitle = 'מצב שאלות חדשות בלבד זמין למשתמשים מורשים במאגר המלא בלבד';
    const unseenOnlyRadio = document.getElementById('examUnseenOnlyOption');
    if (unseenOnlyRadio) {
      unseenOnlyRadio.disabled = isDemoMode;
      const unseenLabel = unseenOnlyRadio.closest?.('.pill-option');
      if (unseenLabel) {
        unseenLabel.classList.toggle('is-demo-locked', isDemoMode);
        unseenLabel.title = isDemoMode ? unseenLockTitle : '';
      }
      if (isDemoMode) {
        unseenOnlyRadio.checked = false;
        const preferRadio = document.querySelector?.(
          'input[name="examUnseenMode"][value="PREFER_UNSEEN"]'
        );
        if (preferRadio) preferRadio.checked = true;
      }
    }

    document.querySelectorAll?.('#domainStatsBars .btn-practice-domain')?.forEach((btn) => {
      btn.disabled = isDemoMode;
      btn.title = isDemoMode ? selectorLockTitle : '';
    });

    document.querySelectorAll?.('.lmap-cluster-btn')?.forEach((btn) => {
      btn.disabled = isDemoMode;
      btn.title = isDemoMode ? selectorLockTitle : '';
    });

    const savedSelect = document.getElementById('savedExamSourceSelect');
    const savedAddBtn = document.querySelector?.(
      '#savedAddSection button[data-action="add-saved-exam"]'
    );
    const savedLockMsg = 'שמירת מבחנים מלאים זמינה למשתמשים מורשים במאגר המלא בלבד';
    if (isDemoMode) {
      if (savedSelect) {
        savedSelect.disabled = true;
        savedSelect.title = savedLockMsg;
      }
      if (savedAddBtn) {
        savedAddBtn.disabled = true;
        savedAddBtn.title = savedLockMsg;
      }
    }
  }

  function bootstrapWithQuestions(rawQuestions = [], { preserveActiveTab = false } = {}) {
    const questions = Array.isArray(rawQuestions)
      ? rawQuestions
      : Array.isArray(rawQuestions?.questions)
        ? rawQuestions.questions
        : [];
    const progress = storage.loadProgress();
    const sources = extractUniqueSources(questions);
    const isDemoMode = !hasFullCatalog && !preloadedQuestions;

    let initialMistakes = progress.mistakes;
    let initialTimestamps = progress.mistakeTimestamps;
    let initialSavedExams = progress.savedExams;
    if (hasFullCatalog && questions.length > 0) {
      const reconciled = reconcileUserProgressWithCatalog({
        allQuestions: questions,
        mistakes: progress.mistakes,
        mistakeTimestamps: progress.mistakeTimestamps,
        savedExams: progress.savedExams,
      });
      if (reconciled.changed) {
        initialMistakes = reconciled.mistakes;
        initialTimestamps = reconciled.mistakeTimestamps;
        initialSavedExams = reconciled.savedExams;
        storage.saveProgress({
          mistakes: initialMistakes,
          mistakeTimestamps: initialTimestamps,
          savedExams: initialSavedExams,
          releasedSavedExams: progress.releasedSavedExams || {},
          lastCompletedExam: progress.lastCompletedExam || null,
          userStats: progress.userStats,
        });
      }
    }

    store.setState(
      {
        allQuestions: questions,
        sources,
        categories: [...CATEGORIES],
        mistakes: initialMistakes,
        mistakeTimestamps: initialTimestamps,
        savedExams: initialSavedExams,
        releasedSavedExams: progress.releasedSavedExams || {},
        lastCompletedExam: progress.lastCompletedExam || null,
        userStats: progress.userStats,
      },
      'app/bootstrap-progress'
    );

    populateExamSetupSelectors({
      document,
      sources,
      categories: CATEGORIES,
      domains: EXAM_DOMAINS,
    });
    refreshStudyCategorySelector();

    updateMistakesUI();
    updateHeaderCounter();

    const restoredStudy = storage.loadStudySession(questions);
    if (
      restoredStudy &&
      (!isDemoMode ||
        (restoredStudy.selectedCategory === 'ALL' && restoredStudy.difficultyFilter !== 'HARD'))
    ) {
      store.setState({ currentStudy: restoredStudy }, 'app/restore-study');
    } else {
      studyController.initStudyMode();
    }

    syncDemoModeLocks(isDemoMode);

    const restoredExam = storage.loadExamSession(questions);
    if (restoredExam) {
      store.setState(
        {
          activeExamScreen: restoredExam.activeExamScreen,
          currentExam: restoredExam.currentExam,
        },
        'app/restore-exam'
      );
      examController.renderRestoredResultsIfAny();
    }

    statsController.renderStats();
    savedExamsController.renderSavedExamsUI();

    if (preserveActiveTab) {
      const currentTab = store.getState().activeTab || 'exam';
      router.switchTab(currentTab);
    } else {
      const initialTab = storage.loadActiveTab('exam');
      router.switchTab(initialTab);
    }
  }

  async function handleUserSignOut() {
    const activeUser = authController.getAuthUser();
    if (!activeUser) {
      return false;
    }

    if (authController.cloudSync.isCloudSyncAuthorized() && authController.hasPendingPush()) {
      await authController.cloudSync.pushNow();
    }

    const state = store.getState();
    const syncStatus = state.auth?.syncStatus || 'idle';
    const authorized = authController.cloudSync.isCloudSyncAuthorized();
    const hasPendingPush = Boolean(authController.hasPendingPush());
    const hasStoredProgress =
      (state.userStats?.totalAnswered || 0) > 0 ||
      (state.userStats?.examsCompleted || 0) > 0 ||
      (state.mistakes?.size || 0) > 0 ||
      (state.savedExams?.length || 0) > 0;
    const hasUnfinishedExam =
      state.activeExamScreen === 'ACTIVE' && (state.currentExam?.questions?.length || 0) > 0;

    const isCloudSynced = authorized && syncStatus === 'synced' && !hasPendingPush;
    const hasUnsyncedData = (hasStoredProgress && !isCloudSynced) || hasUnfinishedExam;

    if (hasUnsyncedData) {
      const confirmed = await confirmAction({
        title: 'התנתקות ומחיקת נתונים מקומיים',
        message:
          hasUnfinishedExam && isCloudSynced
            ? 'קיים מבחן פעיל שטרם הוגש. ההתנתקות תמחק את כל הנתונים המקומיים מהמכשיר. להמשיך?'
            : 'שים לב: קיימים נתונים מקומיים שטרם סונכרנו לענן (סטטיסטיקות, טעויות או מבחנים שמורים).\nבעת ההתנתקות כל הנתונים המקומיים יימחקו מהמכשיר. להמשיך?',
        confirmText: 'התנתק ומחק נתונים מקומיים',
        cancelText: 'בטל',
        danger: true,
      });
      if (!confirmed) {
        return false;
      }
    }

    return authController.signOut();
  }

  // Declarative event delegation (`data-action`)
  onAction(document, {
    'switch-tab': (_event, el) => {
      const tab = el.getAttribute('data-tab');
      if (tab) router.switchTab(tab);
    },
    'start-exam': () => examController.startExam(),
    'select-exam-option': (event, el) => {
      if (event.target?.closest?.('[data-action="toggle-eliminate-option"]')) return;
      examController.selectExamOption(Number(el.getAttribute('data-index')));
    },
    'toggle-eliminate-option': (event, el) => {
      event.stopPropagation();
      examController.toggleEliminateExamOption(Number(el.getAttribute('data-index')));
    },
    'toggle-exam-flag': () => examController.toggleExamFlag(),
    'prev-exam-question': () => examController.prevExamQuestion(),
    'next-exam-question': () => examController.nextExamQuestion(),
    'jump-exam-question': (_event, el) => {
      examController.jumpToExamQuestion(Number(el.getAttribute('data-index')));
    },
    'confirm-submit-exam': () => examController.confirmSubmitExam(),
    'confirm-abandon-exam': () => examController.confirmAbandonExam(),
    'reset-exam-to-setup': () => examController.resetExamToSetup(),
    'retry-wrong-questions': () => examController.retryWrongExamQuestions(),
    'rewatch-last-exam': () => examController.rewatchLastCompletedExam(),
    'filter-exam-review': (_event, el) => {
      examController.setExamReviewFilter(el.getAttribute('data-filter') || 'ALL');
    },
    'release-saved-from-results': () => savedExamsController.releaseSavedExamFromResults(),
    'add-saved-exam': () => savedExamsController.addSelectedExamToSavedZone(),
    'start-saved-exam': (_event, el) => {
      savedExamsController.startSavedExam(el.getAttribute('data-id'));
    },
    'release-saved-exam': (_event, el) => {
      savedExamsController.releaseSavedExam(el.getAttribute('data-id'));
    },
    'toggle-study-mistakes': () => studyController.toggleStudyMistakesOnly(),
    'toggle-study-hard': () => studyController.toggleStudyHardOnly(),
    'switch-study-subview': (_event, el) => {
      studyController.setStudySubView(el.getAttribute('data-subview'));
    },
    'practice-cluster': (_event, el) => {
      studyController.practiceCluster(el.getAttribute('data-cluster-id'));
    },
    'exam-cluster': (_event, el) => {
      examController.prepareClusterExam(el.getAttribute('data-cluster-id'));
    },
    'open-learning-map': () => {
      studyController.setStudySubView('MAP');
      router.switchTab('study');
    },
    'answer-study-option': (event, el) => {
      if (event.target?.closest?.('[data-action="toggle-eliminate-study-option"]')) return;
      studyController.answerStudyQuestion(Number(el.getAttribute('data-index')));
    },
    'toggle-eliminate-study-option': (event, el) => {
      event.stopPropagation();
      studyController.toggleEliminateStudyOption(Number(el.getAttribute('data-index')));
    },
    'prev-study-question': () => studyController.prevStudyQuestion(),
    'next-study-question': () => studyController.nextStudyQuestion(),
    'copy-study-ai': () => studyController.copyCurrentStudyQuestionForAI(),
    'confirm-reset-stats': () => statsController.confirmResetStats(),
    'practice-domain': (_event, el) => {
      statsController.practiceDomain(el.getAttribute('data-domain-id'));
    },
    'practice-weakest-category': () => statsController.practiceWeakestCategory(),
    'google-sign-in': () => {
      authController.signIn();
    },
    'google-sign-out': () => {
      handleUserSignOut();
    },
    'open-report-dialog': (_event, actionEl) => {
      reportController.openReportDialog({
        source: actionEl?.dataset?.reportSource || 'study',
        questionId: actionEl?.dataset?.questionId || '',
      });
    },
    'open-admin-reports': () => {
      reportController.openAdminDashboard();
    },
    'open-admin-users': () => {
      reportController.openAdminDashboard({ initialTab: 'users' });
    },
    'install-pwa': () => {
      pwaService.promptInstall();
    },
    'dismiss-install-pwa': () => {
      pwaService.dismissInstall();
    },
  });

  delegate(document, 'change', '[data-change-action="study-category-filter"]', () => {
    studyController.onStudyFilterChange();
  });

  delegate(document, 'change', 'input[name="examCount"]', () => {
    examController.syncBlueprintNoticeUI();
  });

  // Expose programmatic API on window for tests and Cloud Sync integration
  if (window) {
    window.cloudSync = authController.cloudSync;
    window.triggerGoogleSignIn = () => authController.signIn();
    window.triggerGoogleSignOut = () => handleUserSignOut();

    window.app = {
      store,
      storage,
      router,
      toast,
      dialog,
      examController,
      studyController,
      savedExamsController,
      statsController,
      authController,
      accessControlService,
      demoBannerView,
      reportService,
      reportController,
      pwaService,
      cloudSync: authController.cloudSync,
      updateHeaderCounter,
      updateMistakesUI,
    };

    window.showToast = (msg) => toast.showToast(msg);
    window.switchTab = (tabId) => router.switchTab(tabId);
    window.startExam = () => examController.startExam();
    window.selectExamOption = (idx) => examController.selectExamOption(idx);
    window.toggleEliminateExamOption = (idx) => examController.toggleEliminateExamOption(idx);
    window.toggleExamFlag = () => examController.toggleExamFlag();
    window.prevExamQuestion = () => examController.prevExamQuestion();
    window.nextExamQuestion = () => examController.nextExamQuestion();
    window.jumpToExamQuestion = (idx) => examController.jumpToExamQuestion(idx);
    window.confirmSubmitExam = () => examController.confirmSubmitExam();
    window.submitExam = () => examController.submitExam();
    window.confirmAbandonExam = () => examController.confirmAbandonExam();
    window.resetExamToSetup = () => examController.resetExamToSetup();
    window.retryWrongExamQuestions = () => examController.retryWrongExamQuestions();
    window.rewatchLastCompletedExam = () => examController.rewatchLastCompletedExam();
    window.setExamReviewFilter = (filter) => examController.setExamReviewFilter(filter);
    window.addSelectedExamToSavedZone = () => savedExamsController.addSelectedExamToSavedZone();
    window.releaseSavedExam = (id) => savedExamsController.releaseSavedExam(id);
    window.startSavedExam = (id) => savedExamsController.startSavedExam(id);
    window.releaseSavedExamFromResults = () => savedExamsController.releaseSavedExamFromResults();
    window.onStudyFilterChange = () => studyController.onStudyFilterChange();
    window.toggleStudyMistakesOnly = () => studyController.toggleStudyMistakesOnly();
    window.answerStudyQuestion = (idx) => studyController.answerStudyQuestion(idx);
    window.toggleEliminateStudyOption = (idx) => studyController.toggleEliminateStudyOption(idx);
    window.prevStudyQuestion = () => studyController.prevStudyQuestion();
    window.nextStudyQuestion = () => studyController.nextStudyQuestion();
    window.copyCurrentStudyQuestionForAI = () => studyController.copyCurrentStudyQuestionForAI();
    window.practiceWeakestCategory = () => statsController.practiceWeakestCategory();
    window.confirmResetStats = () => statsController.confirmResetStats();
    window.updateHeaderCounter = updateHeaderCounter;
    window.updateMistakesUI = updateMistakesUI;
    window.renderSavedExamsUI = () => savedExamsController.renderSavedExamsUI();
    window.renderStats = () => statsController.renderStats();
  }

  const resolvedPreloaded =
    preloadedQuestions ||
    (Array.isArray(window?.EXAM_QUESTIONS) && window.EXAM_QUESTIONS.length > 0
      ? window.EXAM_QUESTIONS
      : null);

  if (resolvedPreloaded) {
    hasFullCatalog = resolvedPreloaded.length >= TOTAL_CATALOG_QUESTIONS;
    bootstrapWithQuestions(resolvedPreloaded);
  } else {
    // Try optimistic offline unlock if user has cached approval + key on this device;
    // otherwise boot immediately with the 10-question Demo Catalog.
    const cachedApproval = accessControlService.loadCachedApproval();
    if (cachedApproval?.approved === true && cachedApproval?.keyBase64) {
      latestAccessDecision = {
        status: ACCESS_STATUSES.APPROVED,
        approved: true,
        isAdmin: false,
        keyBase64: cachedApproval.keyBase64,
        telegramUrl: cachedApproval.telegramUrl || '',
        note: '',
      };
      unlockFullCatalogWithKey(cachedApproval.keyBase64)
        .then((unlocked) => {
          if (!unlocked && !hasFullCatalog) {
            return bootstrapDemoFallbackIfEmpty();
          }
          return undefined;
        })
        .catch(() => {
          if (latestAccessDecision.approved) {
            catalogUnlockFailed = true;
          }
          return bootstrapDemoFallbackIfEmpty();
        });
    } else {
      loadQuestionsCatalog('./data/questions-demo.json', fetchFn)
        .then((questions) => {
          if (window) window.EXAM_QUESTIONS = questions;
          bootstrapWithQuestions(questions);
          renderDemoBanner();
        })
        .catch((err) => {
          console.error('Failed to load ./data/questions-demo.json:', err);
          bootstrapWithQuestions([]);
          toast?.showToast('שגיאה בטעינת מאגר השאלות. בדוק את החיבור לאינטרנט ורענן את הדף.');
        });
    }
  }

  if (typeof window?.addEventListener === 'function') {
    window.addEventListener('online', () => {
      if (
        latestAccessDecision.approved &&
        !hasFullCatalog &&
        !isUnlockingCatalog &&
        !preloadedQuestions
      ) {
        if (latestAccessDecision.keyBase64) {
          unlockFullCatalogWithKey(latestAccessDecision.keyBase64, catalogEpoch).catch(() =>
            renderDemoBanner()
          );
        } else {
          authController.refreshAuthorization();
        }
      }
    });
  }

  if (autoInitCloudSync || firebaseSdk) {
    authController.init();
  }
  if (autoInitCloudSync) {
    pwaService.init();
  }

  return window?.app;
}

// Auto-mount in browser context
if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  !window.__DISABLE_AUTO_MOUNT__
) {
  const firebaseSdk = window.__E2E_FIREBASE_SDK__ || null;
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () =>
      mountApplication({ autoInitCloudSync: true, firebaseSdk })
    );
  } else {
    mountApplication({ autoInitCloudSync: true, firebaseSdk });
  }
}
