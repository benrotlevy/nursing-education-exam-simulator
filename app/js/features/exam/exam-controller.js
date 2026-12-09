/**
 * Exam Feature Controller (`app/js/features/exam/exam-controller.js`)
 * Orchestrates Exam Setup, Active Exam interactions, Grading, and Results Review.
 */

import { CLUSTER_FILTER_PREFIX } from '../../config.js';
import { getActiveQuestionPool, parseTopicFilterValue } from '../../domain/question-pool.js';
import {
  buildCompletedExamSnapshot,
  createExamSession,
  ensureExamQuestionShuffle,
  hydrateCompletedExamSnapshot,
  selectExamAnswer,
  toggleEliminateOption,
  toggleFlagQuestion,
  navigateExamQuestion,
  countUnansweredQuestions,
  gradeExamSession,
  createRetryWrongExamSession,
} from '../../domain/exam-session.js';
import {
  applyExamReviewFilter,
  renderActiveExamQuestion,
  renderExamQuickGrid,
  renderExamResultsView,
  renderExamTimerBadge,
  renderLastCompletedExamCard,
} from './exam-view.js';

export function createExamController({
  document = globalThis.document,
  store,
  storage,
  router,
  toast,
  confirmAction,
  getIsDemoMode = () => false,
  onProgressChanged,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  nowFn = () => Date.now(),
} = {}) {
  let examTimerInterval = null;

  function stopExamTimer() {
    if (examTimerInterval !== null) {
      clearIntervalFn(examTimerInterval);
      examTimerInterval = null;
    }
  }

  function startExamTimer() {
    stopExamTimer();
    const state = store.getState();
    const exam = state.currentExam;
    if (state.activeExamScreen !== 'ACTIVE' || !exam?.timerEnabled || !exam?.timerEndsAt) {
      renderExamTimerBadge({ document, exam: null, now: nowFn() });
      return;
    }

    const tick = () => {
      const curState = store.getState();
      if (curState.activeExamScreen !== 'ACTIVE' || !curState.currentExam?.timerEnabled) {
        stopExamTimer();
        renderExamTimerBadge({ document, exam: null, now: nowFn() });
        return;
      }
      const { remainingSec } = renderExamTimerBadge({
        document,
        exam: curState.currentExam,
        now: nowFn(),
      });
      if (remainingSec <= 0) {
        stopExamTimer();
        toast?.showToast('⏱️ הזמן שהוקצב למבחן הסתיים — המבחן הוגש אוטומטית.');
        submitExam();
      }
    };

    tick();
    if (examTimerInterval === null && store.getState().activeExamScreen === 'ACTIVE') {
      examTimerInterval = setIntervalFn(tick, 1000);
    }
  }

  function syncBlueprintNoticeUI() {
    const state = store.getState();
    const activePool = getActiveQuestionPool(state.allQuestions, state.savedExams);
    const attempts = state.userStats?.questionAttempts || {};
    const unseenCount = activePool.filter((q) => (Number(attempts[q.id]) || 0) === 0).length;

    const unseenCountEl = document?.getElementById('examUnseenCount');
    if (unseenCountEl) {
      unseenCountEl.textContent = String(unseenCount);
    }

    const notice = document?.getElementById('examBlueprintNotice');
    const checkedRadio = document?.querySelector('input[name="examCount"]:checked');
    const val = checkedRadio?.value || '10';
    if (notice) {
      notice.innerHTML = `🎯 <strong>סימולציה נאמנה למפת הבחינה של מנהל הסיעוד:</strong> 40 שאלות בהוראה ושיטות הדרכה, 22 במנהיגות חינוכית, 20 בערכים/אתיקה/חוקים, 9 בניהול ההתנסות הקלינית, ו-9 במשוב והערכה.<br>זמינות כרגע <strong>${unseenCount}</strong> שאלות חדשות שטרם נענו (ללא מבחנים שמורים) — המערכת משבצת אותן ראשונות בכל תחום.`;
      notice.style.display = val === 'BLUEPRINT_100' ? 'block' : 'none';
    }
    const paceLabel = document?.getElementById('examTimerPaceLabel');
    if (paceLabel) {
      const minutesByChoice = {
        10: '15 דק׳',
        25: '38 דק׳',
        50: '75 דק׳',
        100: '150 דק׳',
        BLUEPRINT_100: '150 דק׳',
      };
      const paceText = minutesByChoice[val] || '1.5 דק׳ לשאלה';
      paceLabel.textContent = `⏱️ שעון מבחן ממשלתי (${paceText})`;
    }
  }

  function syncActiveExamDOM() {
    const state = store.getState();
    const cachedExam = ensureExamQuestionShuffle(state.currentExam, state.currentExam.currentIndex);
    if (cachedExam !== state.currentExam) {
      store.setState({ currentExam: cachedExam }, 'exam/cache-options');
      storage.saveExamSession(state.activeExamScreen, cachedExam);
    }
    const latestState = store.getState();
    renderExamQuickGrid({ document, exam: latestState.currentExam });
    renderActiveExamQuestion({ document, exam: latestState.currentExam });
    if (latestState.activeExamScreen === 'ACTIVE' && latestState.currentExam?.timerEnabled) {
      if (examTimerInterval === null) {
        startExamTimer();
      } else {
        renderExamTimerBadge({ document, exam: latestState.currentExam, now: nowFn() });
      }
    } else {
      renderExamTimerBadge({ document, exam: null, now: nowFn() });
    }
    router.updateMobileSectionIndicator('exam');
  }

  function startExam() {
    const state = store.getState();
    const sourceVal = document?.getElementById('examSourceSelect')?.value || 'ALL';
    const rawTopicVal = document?.getElementById('examCategorySelect')?.value || 'ALL';
    const checkedRadio = document?.querySelector('input[name="examCount"]:checked');
    const countVal = checkedRadio ? checkedRadio.value : '10';
    const difficulty =
      document?.querySelector('input[name="examDifficulty"]:checked')?.value === 'HARD'
        ? 'HARD'
        : 'ALL';
    const unseenOnly =
      !getIsDemoMode() &&
      document?.querySelector('input[name="examUnseenMode"]:checked')?.value === 'UNSEEN_ONLY';
    const timerMode =
      document?.querySelector('input[name="examTimerMode"]:checked')?.value || 'NONE';
    const isBlueprint = countVal === 'BLUEPRINT_100';
    const parsedTopic = isBlueprint
      ? { domain: 'ALL', category: 'ALL' }
      : parseTopicFilterValue(rawTopicVal);

    const result = createExamSession({
      allQuestions: state.allQuestions,
      savedExams: state.savedExams,
      mistakes: state.mistakes,
      source: sourceVal,
      category: parsedTopic.category,
      domain: parsedTopic.domain,
      cluster: parsedTopic.cluster,
      countChoice: countVal,
      blueprintMode: isBlueprint,
      difficulty,
      unseenOnly,
      timerMode,
      now: nowFn(),
      questionAttempts: state.userStats?.questionAttempts,
    });

    if (!result.ok) {
      toast.showToast(result.message);
      return false;
    }

    if (isBlueprint && result.exam?.blueprintMeta?.hasShortfall) {
      toast.showToast(
        `סימולציית המבחן הממשלתי נבנתה עם ${result.exam.questions.length} שאלות (${result.unseenSelectedCount} חדשות). שים לב: חלק מהתחומים במאגר הפעיל היו קטנים מהתקן.`
      );
    } else if (
      isBlueprint &&
      !unseenOnly &&
      result.unseenSelectedCount < result.exam.questions.length
    ) {
      toast.showToast(
        `סימולציה מוכנה: ${result.unseenSelectedCount} שאלות חדשות + ${result.exam.questions.length - result.unseenSelectedCount} לחזרה (כל החדשות הזמינות שולבו תחילה).`
      );
    } else if (
      unseenOnly &&
      countVal !== 'MISTAKES_ONLY' &&
      result.exam.questions.length < result.requestedCount
    ) {
      toast.showToast(
        `נמצאו ${result.exam.questions.length} שאלות חדשות שטרם נענו — המבחן הותאם לכמות הזמינה.`
      );
    }

    const cachedExam = ensureExamQuestionShuffle(result.exam, 0);
    store.setState(
      {
        activeExamScreen: 'ACTIVE',
        currentExam: cachedExam,
      },
      'exam/start'
    );
    storage.saveExamSession('ACTIVE', cachedExam);
    router.switchTab('exam');
    syncActiveExamDOM();
    if (cachedExam.timerEnabled) {
      startExamTimer();
    }
    return true;
  }

  function selectExamOption(shuffledOptIdx) {
    const state = store.getState();
    const nextExam = selectExamAnswer(state.currentExam, Number(shuffledOptIdx));
    store.setState({ currentExam: nextExam }, 'exam/select-option');
    storage.saveExamSession(state.activeExamScreen, nextExam);
    syncActiveExamDOM();
  }

  function toggleEliminateExamOption(optIdx) {
    const state = store.getState();
    const nextExam = toggleEliminateOption(state.currentExam, Number(optIdx));
    store.setState({ currentExam: nextExam }, 'exam/toggle-eliminate');
    storage.saveExamSession(state.activeExamScreen, nextExam);
    syncActiveExamDOM();
  }

  function toggleExamFlag() {
    const state = store.getState();
    const nextExam = toggleFlagQuestion(state.currentExam);
    store.setState({ currentExam: nextExam }, 'exam/toggle-flag');
    storage.saveExamSession(state.activeExamScreen, nextExam);
    syncActiveExamDOM();
  }

  function prevExamQuestion() {
    const state = store.getState();
    if (state.currentExam.currentIndex > 0) {
      jumpToExamQuestion(state.currentExam.currentIndex - 1);
    }
  }

  function nextExamQuestion() {
    const state = store.getState();
    if (state.currentExam.currentIndex < state.currentExam.questions.length - 1) {
      jumpToExamQuestion(state.currentExam.currentIndex + 1);
    }
  }

  function jumpToExamQuestion(index) {
    const state = store.getState();
    const nextExam = navigateExamQuestion(state.currentExam, Number(index));
    store.setState({ currentExam: nextExam }, 'exam/navigate');
    storage.saveExamSession(state.activeExamScreen, nextExam);
    syncActiveExamDOM();
  }

  function runWithConfirmation(dialogOptions, onConfirmed) {
    if (typeof confirmAction !== 'function') {
      onConfirmed();
      return true;
    }
    const result = confirmAction(dialogOptions);
    if (result && typeof result.then === 'function') {
      return result.then((confirmed) => {
        if (!confirmed) return false;
        onConfirmed();
        return true;
      });
    }
    if (!result) return false;
    onConfirmed();
    return true;
  }

  function confirmSubmitExam() {
    const state = store.getState();
    const total = state.currentExam.questions.length;
    const unanswered = countUnansweredQuestions(state.currentExam);
    const answered = total - unanswered;
    if (unanswered > 0) {
      return runWithConfirmation(
        {
          title: 'הגשת מבחן עם שאלות פתוחות',
          message: `שים לב: ענית על ${answered} מתוך ${total} שאלות בלבד.\nהאם ברצונך להגיש את המבחן כעת?`,
          confirmText: 'הגש מבחן',
          cancelText: 'המשך במבחן',
          danger: false,
        },
        () => submitExam()
      );
    }
    submitExam();
    return true;
  }

  function submitExam() {
    stopExamTimer();
    renderExamTimerBadge({ document, exam: null, now: nowFn() });
    const state = store.getState();
    const completedAt = nowFn();
    const graded = gradeExamSession({
      exam: state.currentExam,
      userStats: state.userStats,
      mistakes: state.mistakes,
      mistakeTimestamps: state.mistakeTimestamps,
      savedExams: state.savedExams,
      now: completedAt,
    });
    const lastCompletedExam = buildCompletedExamSnapshot(graded.exam, graded, completedAt);

    store.setState(
      {
        activeExamScreen: 'RESULTS',
        currentExam: graded.exam,
        userStats: graded.userStats,
        mistakes: graded.mistakes,
        mistakeTimestamps: graded.mistakeTimestamps,
        savedExams: graded.savedExams,
        lastCompletedExam,
      },
      'exam/submit'
    );

    storage.saveProgress({
      mistakes: graded.mistakes,
      mistakeTimestamps: graded.mistakeTimestamps,
      savedExams: graded.savedExams,
      releasedSavedExams: state.releasedSavedExams || {},
      lastCompletedExam,
      userStats: graded.userStats,
    });
    storage.saveExamSession('RESULTS', graded.exam);
    renderLastCompletedExamCard({ document, lastCompletedExam });

    renderExamResultsView({
      document,
      exam: graded.exam,
      scorePct: graded.scorePct,
      correctCount: graded.correctCount,
      total: graded.totalCount,
      questionAttempts: graded.userStats?.questionAttempts,
      activeSavedExams: graded.savedExams,
    });

    router.switchTab('exam');
    if (typeof onProgressChanged === 'function') {
      onProgressChanged();
    }
  }

  function confirmAbandonExam() {
    return runWithConfirmation(
      {
        title: 'יציאה מהמבחן הפעיל',
        message: 'האם ברצונך לצאת מהמבחן הנוכחי? התשובות של מבחן זה שטרם הוגש יאופסו.',
        confirmText: 'צא מהמבחן',
        cancelText: 'חזור למבחן',
        danger: true,
      },
      () => resetExamToSetup()
    );
  }

  function resetExamToSetup() {
    stopExamTimer();
    renderExamTimerBadge({ document, exam: null, now: nowFn() });
    const emptyExam = {
      isSavedExam: false,
      savedExamId: null,
      savedExamTitle: null,
      isBlueprint: false,
      blueprintMeta: null,
      timerEnabled: false,
      timerDurationSec: 0,
      timerEndsAt: null,
      questions: [],
      currentIndex: 0,
      userAnswers: {},
      flagged: new Set(),
      eliminated: {},
      shuffledOptionsCache: {},
    };
    store.setState(
      {
        activeExamScreen: 'SETUP',
        currentExam: emptyExam,
      },
      'exam/reset-to-setup'
    );
    storage.clearExamSession();
    router.switchTab('exam');
  }

  function retryWrongExamQuestions() {
    const state = store.getState();
    const result = createRetryWrongExamSession(state.currentExam);
    if (!result.ok) {
      toast.showToast(result.message);
      return false;
    }
    const cachedExam = ensureExamQuestionShuffle(result.exam, 0);
    store.setState(
      {
        activeExamScreen: 'ACTIVE',
        currentExam: cachedExam,
      },
      'exam/retry-wrong'
    );
    storage.saveExamSession('ACTIVE', cachedExam);
    router.switchTab('exam');
    syncActiveExamDOM();
    if (cachedExam.timerEnabled) {
      startExamTimer();
    }
    return true;
  }

  function renderRestoredResultsIfAny() {
    const state = store.getState();
    if (state.activeExamScreen === 'ACTIVE' && state.currentExam?.timerEnabled) {
      startExamTimer();
      return;
    }
    if (state.activeExamScreen === 'RESULTS' && state.currentExam?.questions?.length > 0) {
      const total = state.currentExam.questions.length;
      let correctCount = 0;
      state.currentExam.questions.forEach((q, idx) => {
        const userChoice = state.currentExam.userAnswers?.[idx];
        const shuffled = state.currentExam.shuffledOptionsCache?.[idx];
        if (shuffled && userChoice === shuffled.correctIndex) {
          correctCount++;
        }
      });
      const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
      renderExamResultsView({
        document,
        exam: state.currentExam,
        scorePct,
        correctCount,
        total,
        questionAttempts: state.userStats?.questionAttempts,
        activeSavedExams: state.savedExams,
      });
    }
  }

  function rewatchLastCompletedExam() {
    const state = store.getState();
    const hydrated = hydrateCompletedExamSnapshot(state.lastCompletedExam, state.allQuestions);
    if (!hydrated.ok) {
      toast?.showToast(hydrated.message);
      return false;
    }

    stopExamTimer();
    renderExamTimerBadge({ document, exam: null, now: nowFn() });

    store.setState(
      {
        activeExamScreen: 'RESULTS',
        currentExam: hydrated.exam,
      },
      'exam/rewatch-last'
    );
    storage.saveExamSession('RESULTS', hydrated.exam);

    renderExamResultsView({
      document,
      exam: hydrated.exam,
      scorePct: hydrated.scorePct,
      correctCount: hydrated.correctCount,
      total: hydrated.total,
      questionAttempts: state.userStats?.questionAttempts,
      activeSavedExams: state.savedExams,
    });
    router.switchTab('exam');
    document?.defaultView?.scrollTo?.(0, 0);

    if (hydrated.missingCount > 0) {
      toast?.showToast(
        `שימו לב: ${hydrated.missingCount} שאלות ישנות מהמבחן הוסרו מהמאגר ולא הוצגו.`
      );
    }
    return true;
  }

  function setExamReviewFilter(filter = 'ALL') {
    return applyExamReviewFilter({ document, filter });
  }

  function prepareClusterExam(clusterId) {
    resetExamToSetup();
    const catSelect = document?.getElementById('examCategorySelect');
    if (catSelect && clusterId) {
      catSelect.value = `${CLUSTER_FILTER_PREFIX}${clusterId}`;
    }
    const checkedRadio = document?.querySelector('input[name="examCount"]:checked');
    if (checkedRadio?.value === 'BLUEPRINT_100' || checkedRadio?.value === 'MISTAKES_ONLY') {
      const radio10 = document?.querySelector('input[name="examCount"][value="10"]');
      if (radio10) radio10.checked = true;
    }
    syncBlueprintNoticeUI();
    toast?.showToast('הגדרת המבחן סוננה למקבץ הנבחר! לחץ על "התחל מבחן עכשיו" להתחלה.');
    return true;
  }

  return {
    startExam,
    syncBlueprintNoticeUI,
    prepareClusterExam,
    selectExamOption,
    toggleEliminateExamOption,
    toggleExamFlag,
    prevExamQuestion,
    nextExamQuestion,
    jumpToExamQuestion,
    confirmSubmitExam,
    submitExam,
    confirmAbandonExam,
    resetExamToSetup,
    retryWrongExamQuestions,
    rewatchLastCompletedExam,
    setExamReviewFilter,
    syncActiveExamDOM,
    renderRestoredResultsIfAny,
  };
}
