/**
 * Statistics & Analytics Controller (`app/js/features/stats/stats-controller.js`)
 * Orchestrates rendering the stats dashboard, practicing the weakest category, and resetting progress.
 */

import { DOMAIN_FILTER_PREFIX, EXAM_DOMAINS } from '../../config.js';
import {
  findPriorityWeakestDomain,
  findWeakestCategory,
  createResetStatsPayload,
} from '../../domain/stats.js';
import { renderStatsView } from './stats-view.js';

export function createStatsController({
  document = globalThis.document,
  store,
  storage,
  router,
  toast,
  confirmAction,
  getIsDemoMode = () => false,
  onPracticeWeakestCategory,
  onStatsReset,
} = {}) {
  function renderStats() {
    const state = store.getState();
    return renderStatsView({
      document,
      userStats: state.userStats,
      mistakes: state.mistakes,
      allQuestions: state.allQuestions,
      savedExams: state.savedExams,
      categories: state.categories,
      domains: EXAM_DOMAINS,
      isDemoMode: Boolean(getIsDemoMode()),
    });
  }

  function practiceDomain(domainId) {
    if (getIsDemoMode()) {
      toast?.showToast('סינון לפי תחום זמין למשתמשים מורשים במאגר המלא בלבד.');
      return false;
    }
    const dom = EXAM_DOMAINS.find((d) => d.id === domainId || d.name === domainId);
    const filterVal = dom ? `${DOMAIN_FILTER_PREFIX}${dom.id}` : `${DOMAIN_FILTER_PREFIX}D1`;
    if (typeof onPracticeWeakestCategory === 'function') {
      onPracticeWeakestCategory(filterVal);
    }
    router.switchTab('study');
    return true;
  }

  function practiceWeakestCategory() {
    if (getIsDemoMode()) {
      router.switchTab('study');
      return;
    }
    const state = store.getState();
    const weakestDomain = findPriorityWeakestDomain(EXAM_DOMAINS, state.userStats);
    const targetFilter = weakestDomain
      ? `${DOMAIN_FILTER_PREFIX}${weakestDomain.id}`
      : findWeakestCategory(state.categories, state.userStats);

    if (typeof onPracticeWeakestCategory === 'function') {
      onPracticeWeakestCategory(targetFilter);
    }
    router.switchTab('study');
  }

  function executeResetStats() {
    const state = store.getState();
    const resetPayload = createResetStatsPayload();

    store.setState(
      {
        mistakes: resetPayload.mistakes,
        mistakeTimestamps: resetPayload.mistakeTimestamps,
        lastCompletedExam: null,
        userStats: resetPayload.userStats,
      },
      'stats/reset'
    );

    storage.saveProgress({
      mistakes: resetPayload.mistakes,
      mistakeTimestamps: resetPayload.mistakeTimestamps,
      savedExams: state.savedExams,
      releasedSavedExams: state.releasedSavedExams || {},
      lastCompletedExam: null,
      userStats: resetPayload.userStats,
    });

    renderStats();
    if (typeof onStatsReset === 'function') {
      onStatsReset();
    }
    toast.showToast('הנתונים אופסו בהצלחה.');
    return true;
  }

  function confirmResetStats() {
    if (typeof confirmAction === 'function') {
      const proceed = confirmAction({
        title: 'איפוס נתוני סטטיסטיקה',
        message:
          'האם אתה בטוח שברצונך לאפס את כל נתוני הסטטיסטיקה ומאגר הטעויות? פעולה זו אינה הפיכה.',
        confirmText: 'אפס נתונים',
        cancelText: 'ביטול',
        danger: true,
      });
      if (proceed && typeof proceed.then === 'function') {
        return proceed.then((confirmed) => {
          if (!confirmed) return false;
          return executeResetStats();
        });
      }
      if (!proceed) return false;
    }

    return executeResetStats();
  }

  return {
    renderStats,
    practiceDomain,
    practiceWeakestCategory,
    confirmResetStats,
  };
}
