/**
 * Study Mode Feature Controller (`app/js/features/study/study-controller.js`)
 * Orchestrates Study deck filtering, immediate feedback grading, wrap-around navigation, and AI consultation copy.
 */

import { CLUSTER_FILTER_PREFIX, EXAM_DOMAINS } from '../../config.js';
import {
  createStudyDeck,
  ensureStudyQuestionShuffle,
  answerStudyQuestion as answerStudyDomain,
  toggleEliminateStudyOption as toggleEliminateStudyDomain,
  advanceStudyQuestion,
} from '../../domain/study-session.js';
import { getShuffledQuestionOptions } from '../../domain/shuffle.js';
import { formatQuestionForAI } from '../../domain/ai-prompt.js';
import { copyTextToClipboard } from '../../services/clipboard.js';
import { renderLearningMapView } from './learning-map-view.js';
import { renderStudyQuestionView, syncStudyFilterControls } from './study-view.js';

export function createStudyController({
  document = globalThis.document,
  navigator = globalThis.navigator,
  store,
  storage,
  toast,
  getIsDemoMode = () => false,
  onProgressChanged,
  onStudyViewChanged,
} = {}) {
  function renderLearningMap() {
    const state = store.getState();
    return renderLearningMapView({
      document,
      allQuestions: state.allQuestions,
      savedExams: state.savedExams,
      userStats: state.userStats,
      domains: EXAM_DOMAINS,
      isDemoMode: Boolean(getIsDemoMode()),
    });
  }

  function syncSubViewDOM() {
    const activeView = store.getState().currentStudy?.activeView === 'MAP' ? 'MAP' : 'PRACTICE';
    const btnPractice = document?.getElementById('btnStudySubPractice');
    const btnMap = document?.getElementById('btnStudySubMap');
    const practicePanel = document?.getElementById('studyPracticePanel');
    const mapPanel = document?.getElementById('studyLearningMapPanel');

    if (btnPractice) {
      btnPractice.classList.toggle('active', activeView === 'PRACTICE');
      btnPractice.setAttribute('aria-pressed', activeView === 'PRACTICE' ? 'true' : 'false');
    }
    if (btnMap) {
      btnMap.classList.toggle('active', activeView === 'MAP');
      btnMap.setAttribute('aria-pressed', activeView === 'MAP' ? 'true' : 'false');
    }
    if (practicePanel) {
      practicePanel.style.display = activeView === 'PRACTICE' ? 'block' : 'none';
    }
    if (mapPanel) {
      mapPanel.style.display = activeView === 'MAP' ? 'block' : 'none';
    }
    if (activeView === 'MAP') {
      renderLearningMap();
    }
  }

  function syncStudyDOM() {
    const state = store.getState();
    const cachedStudy = ensureStudyQuestionShuffle(
      state.currentStudy,
      state.currentStudy.currentIndex
    );
    if (cachedStudy !== state.currentStudy) {
      store.setState({ currentStudy: cachedStudy }, 'study/cache-options');
      storage.saveStudySession(cachedStudy);
    }
    const latestState = store.getState();
    syncStudyFilterControls({ document, study: latestState.currentStudy });
    renderStudyQuestionView({
      document,
      study: latestState.currentStudy,
      questionAttempts: latestState.userStats?.questionAttempts,
    });
    syncSubViewDOM();
  }

  function setStudySubView(subView = 'PRACTICE') {
    const nextView = subView === 'MAP' ? 'MAP' : 'PRACTICE';
    const state = store.getState();
    const nextStudy = {
      ...(state.currentStudy || {}),
      activeView: nextView,
    };
    store.setState({ currentStudy: nextStudy }, 'study/switch-subview');
    syncSubViewDOM();
    if (typeof onStudyViewChanged === 'function') {
      onStudyViewChanged();
    }
  }

  function initStudyMode({
    selectedCategory = store.getState().currentStudy?.selectedCategory || 'ALL',
    mistakesOnly = Boolean(store.getState().currentStudy?.mistakesOnly),
    difficultyFilter = store.getState().currentStudy?.difficultyFilter || 'ALL',
    activeView = store.getState().currentStudy?.activeView || 'PRACTICE',
  } = {}) {
    const state = store.getState();
    const nextStudy = {
      activeView,
      ...createStudyDeck({
        allQuestions: state.allQuestions,
        savedExams: state.savedExams,
        mistakes: state.mistakes,
        selectedCategory,
        mistakesOnly,
        difficultyFilter,
        questionAttempts: state.userStats?.questionAttempts,
      }),
    };
    const cachedStudy = ensureStudyQuestionShuffle(nextStudy, 0);
    store.setState({ currentStudy: cachedStudy }, 'study/init');
    storage.saveStudySession(cachedStudy);
    syncStudyFilterControls({ document, study: cachedStudy });
  }

  function practiceCluster(clusterId) {
    if (getIsDemoMode()) {
      toast?.showToast('סינון לפי מקבץ זמין למשתמשים מורשים במאגר המלא בלבד.');
      return false;
    }
    if (!clusterId) return false;
    initStudyMode({
      selectedCategory: `${CLUSTER_FILTER_PREFIX}${clusterId}`,
      mistakesOnly: false,
      difficultyFilter: 'ALL',
      activeView: 'PRACTICE',
    });
    syncStudyDOM();
    if (typeof onStudyViewChanged === 'function') {
      onStudyViewChanged();
    }
    return true;
  }

  function onStudyFilterChange() {
    const catSelect = document?.getElementById('studyCategoryFilter');
    const selectedCategory = catSelect ? catSelect.value : 'ALL';
    initStudyMode({ selectedCategory, mistakesOnly: false });
    syncStudyDOM();
    if (typeof onStudyViewChanged === 'function') {
      onStudyViewChanged();
    }
  }

  function toggleStudyMistakesOnly() {
    const state = store.getState();
    const nextMistakesOnly = !state.currentStudy.mistakesOnly;
    initStudyMode({
      selectedCategory: state.currentStudy.selectedCategory,
      mistakesOnly: nextMistakesOnly,
    });
    syncStudyDOM();
    if (typeof onStudyViewChanged === 'function') {
      onStudyViewChanged();
    }
  }

  function toggleStudyHardOnly() {
    const state = store.getState();
    const nextDifficulty = state.currentStudy?.difficultyFilter === 'HARD' ? 'ALL' : 'HARD';
    initStudyMode({
      selectedCategory: state.currentStudy?.selectedCategory || 'ALL',
      mistakesOnly: Boolean(state.currentStudy?.mistakesOnly),
      difficultyFilter: nextDifficulty,
    });
    syncStudyDOM();
    if (typeof onStudyViewChanged === 'function') {
      onStudyViewChanged();
    }
  }

  function answerStudyQuestion(selectedOptIdx) {
    const state = store.getState();
    const curIdx = state.currentStudy?.currentIndex ?? 0;
    const optNum = Number(selectedOptIdx);
    if (state.currentStudy?.userAnswers?.[curIdx] !== undefined) {
      return false;
    }
    if (state.currentStudy?.eliminated?.[curIdx]?.has(optNum)) {
      toast?.showToast('אפשרות זו פסולה — לחץ על ↩ כדי לבטל פסילה לפני בחירה.');
      return false;
    }
    const result = answerStudyDomain({
      study: state.currentStudy,
      selectedOptionIndex: optNum,
      userStats: state.userStats,
      mistakes: state.mistakes,
      mistakeTimestamps: state.mistakeTimestamps,
    });

    store.setState(
      {
        currentStudy: result.study,
        userStats: result.userStats,
        mistakes: result.mistakes,
        mistakeTimestamps: result.mistakeTimestamps,
      },
      'study/answer'
    );

    storage.saveProgress({
      mistakes: result.mistakes,
      mistakeTimestamps: result.mistakeTimestamps,
      savedExams: state.savedExams,
      releasedSavedExams: state.releasedSavedExams || {},
      lastCompletedExam: state.lastCompletedExam || null,
      userStats: result.userStats,
    });
    storage.saveStudySession(result.study);

    syncStudyDOM();
    if (typeof onProgressChanged === 'function') {
      onProgressChanged();
    }
  }

  function toggleEliminateStudyOption(optionIndex) {
    const state = store.getState();
    const nextStudy = toggleEliminateStudyDomain(state.currentStudy, Number(optionIndex));
    if (nextStudy === state.currentStudy) return;
    store.setState({ currentStudy: nextStudy }, 'study/eliminate-option');
    storage.saveStudySession(nextStudy);
    syncStudyDOM();
  }

  function prevStudyQuestion() {
    const state = store.getState();
    if (state.currentStudy.currentIndex > 0) {
      const nextStudy = {
        ...state.currentStudy,
        currentIndex: state.currentStudy.currentIndex - 1,
      };
      store.setState({ currentStudy: nextStudy }, 'study/prev');
      storage.saveStudySession(nextStudy);
      syncStudyDOM();
    }
  }

  function nextStudyQuestion() {
    const state = store.getState();
    const nextStudy = advanceStudyQuestion(
      state.currentStudy,
      1,
      Math.random,
      state.userStats?.questionAttempts
    );
    store.setState({ currentStudy: nextStudy }, 'study/next');
    storage.saveStudySession(nextStudy);
    syncStudyDOM();
  }

  async function copyCurrentStudyQuestionForAI() {
    const state = store.getState();
    const study = state.currentStudy;
    if (!study || !Array.isArray(study.questions) || study.questions.length === 0) return false;
    const q = study.questions[study.currentIndex];
    if (!q) return false;

    const shuffledData =
      study.shuffledOptionsCache?.[study.currentIndex] || getShuffledQuestionOptions(q);
    const textToCopy = formatQuestionForAI(q, shuffledData.options);

    const copied = await copyTextToClipboard(textToCopy, { navigator, document });

    if (copied) {
      toast.showToast('השאלה והפרומפט ל-AI הועתקו בהצלחה! ניתן להדביק ב-ChatGPT/Claude/Gemini');
      const btn = document?.getElementById('btnCopyStudyAI');
      if (btn) {
        const origHtml = btn.innerHTML;
        btn.innerHTML =
          '<span class="copy-ai-icon">✔</span> <span class="copy-ai-label">הועתק ללוח!</span>';
        btn.classList.add('btn-copied');
        setTimeout(() => {
          btn.innerHTML = origHtml;
          btn.classList.remove('btn-copied');
        }, 2000);
      }
    } else {
      toast.showToast('לא ניתן לגשת ללוח באופן אוטומטי בדפדפן זה');
    }

    return copied;
  }

  function practiceCategory(categoryName) {
    initStudyMode({
      selectedCategory: categoryName,
      mistakesOnly: false,
      difficultyFilter: 'ALL',
      activeView: 'PRACTICE',
    });
    syncStudyDOM();
    if (typeof onStudyViewChanged === 'function') {
      onStudyViewChanged();
    }
  }

  return {
    initStudyMode,
    setStudySubView,
    renderLearningMap,
    onStudyFilterChange,
    toggleStudyMistakesOnly,
    toggleStudyHardOnly,
    answerStudyQuestion,
    toggleEliminateStudyOption,
    prevStudyQuestion,
    nextStudyQuestion,
    copyCurrentStudyQuestionForAI,
    practiceCategory,
    practiceCluster,
    syncStudyDOM,
  };
}
