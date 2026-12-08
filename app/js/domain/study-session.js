/**
 * Study Mode Domain (`app/js/domain/study-session.js`)
 * Pure deck filtering, immediate answer feedback, stats/mistakes updates,
 * and wrap-around deck reshuffling (STUDY-01..STUDY-03).
 */

import {
  getShuffledQuestionOptions,
  incrementQuestionAttempt,
  normalizeQuestionAttempts,
  orderQuestionsByAttempts,
} from './shuffle.js';
import { filterQuestionsPool, getClusterMeta, parseTopicFilterValue } from './question-pool.js';
import { recordMistakeAddition, recordMistakeRemoval } from './sync-merge.js';

/**
 * Builds a smartly ordered study deck (unanswered first, shuffled within each attempt tier)
 * filtered by domain, cluster, legacy category, or `mistakesOnly` (STUDY-01).
 */
export function createStudyDeck({
  allQuestions = [],
  savedExams = [],
  mistakes = new Set(),
  selectedCategory = 'ALL',
  selectedDomain = 'ALL',
  selectedCluster = 'ALL',
  mistakesOnly = false,
  difficultyFilter = 'ALL',
  questionAttempts = {},
  rng = Math.random,
} = {}) {
  const normalizedDifficulty = difficultyFilter === 'HARD' ? 'HARD' : 'ALL';
  const parsed = parseTopicFilterValue(selectedCategory);
  const explicitClusterMeta =
    selectedCluster && selectedCluster !== 'ALL' ? getClusterMeta(selectedCluster) : null;
  const effectiveDomain =
    selectedDomain && selectedDomain !== 'ALL'
      ? selectedDomain
      : explicitClusterMeta
        ? explicitClusterMeta.domainName
        : parsed.domain;
  const effectiveCluster = explicitClusterMeta
    ? explicitClusterMeta.name
    : selectedCluster && selectedCluster !== 'ALL'
      ? selectedCluster
      : parsed.cluster;
  const effectiveCategory =
    (selectedDomain && selectedDomain !== 'ALL') || (selectedCluster && selectedCluster !== 'ALL')
      ? 'ALL'
      : parsed.category;

  const pool = filterQuestionsPool({
    allQuestions,
    savedExams,
    domain: mistakesOnly ? 'ALL' : effectiveDomain,
    cluster: mistakesOnly ? 'ALL' : effectiveCluster,
    category: mistakesOnly ? 'ALL' : effectiveCategory,
    mistakesOnly: Boolean(mistakesOnly),
    mistakes,
    difficulty: normalizedDifficulty,
  });

  return {
    questions: orderQuestionsByAttempts(pool, questionAttempts, rng),
    currentIndex: 0,
    mistakesOnly: Boolean(mistakesOnly),
    difficultyFilter: normalizedDifficulty,
    selectedCategory: selectedCategory || 'ALL',
    shuffledOptionsCache: {},
    eliminated: {},
    userAnswers: {},
  };
}

/**
 * Toggles personal distractor elimination (strike-through) on an unanswered Study question option.
 */
export function toggleEliminateStudyOption(
  study,
  optionIndex,
  questionIndex = study?.currentIndex
) {
  if (!study || !Array.isArray(study.questions) || !study.questions[questionIndex]) {
    return study;
  }
  if (study.userAnswers?.[questionIndex] !== undefined) {
    return study;
  }

  const prevSet = study.eliminated?.[questionIndex];
  const nextSet = new Set(prevSet instanceof Set ? prevSet : []);

  if (nextSet.has(optionIndex)) {
    nextSet.delete(optionIndex);
  } else {
    nextSet.add(optionIndex);
  }

  return {
    ...study,
    eliminated: {
      ...(study.eliminated || {}),
      [questionIndex]: nextSet,
    },
  };
}

/**
 * Ensures the study question at `questionIndex` has cached shuffled options.
 */
export function ensureStudyQuestionShuffle(
  study,
  questionIndex = study.currentIndex,
  rng = Math.random
) {
  const q = study?.questions?.[questionIndex];
  if (!q) return study;
  if (study.shuffledOptionsCache && study.shuffledOptionsCache[questionIndex]) {
    return study;
  }
  return {
    ...study,
    shuffledOptionsCache: {
      ...(study.shuffledOptionsCache || {}),
      [questionIndex]: getShuffledQuestionOptions(q, rng),
    },
  };
}

/**
 * Records an immediate study-mode answer, updating `userStats` and `mistakes` (STUDY-02).
 */
export function answerStudyQuestion({
  study,
  userStats,
  mistakes = new Set(),
  mistakeTimestamps = {},
  selectedOptionIndex,
  now = Date.now(),
  rng = Math.random,
}) {
  const hydratedStudy = ensureStudyQuestionShuffle(study, study.currentIndex, rng);
  const idx = hydratedStudy.currentIndex;
  const q = hydratedStudy.questions[idx];
  if (!q) {
    return { study: hydratedStudy, userStats, mistakes, mistakeTimestamps, isCorrect: false };
  }

  const shuffledData = hydratedStudy.shuffledOptionsCache[idx];
  const isCorrect = selectedOptionIndex === shuffledData.correctIndex;

  const nextCategoryStats = {};
  for (const [cat, stats] of Object.entries(userStats?.categoryStats || {})) {
    nextCategoryStats[cat] = { ...stats };
  }

  const nextDomainStats = {};
  for (const [dom, stats] of Object.entries(userStats?.domainStats || {})) {
    nextDomainStats[dom] = { ...stats };
  }

  const nextClusterStats = {};
  for (const [clId, stats] of Object.entries(userStats?.clusterStats || {})) {
    nextClusterStats[clId] = { ...stats };
  }

  const cat = q.category || 'כללי';
  if (!nextCategoryStats[cat]) {
    nextCategoryStats[cat] = { correct: 0, total: 0 };
  }
  nextCategoryStats[cat].total++;

  if (q.domain) {
    if (!nextDomainStats[q.domain]) {
      nextDomainStats[q.domain] = { correct: 0, total: 0 };
    }
    nextDomainStats[q.domain].total++;
    if (isCorrect) {
      nextDomainStats[q.domain].correct++;
    }
  }

  const clusterMeta = getClusterMeta(q.domain, q.cluster);
  if (clusterMeta) {
    if (!nextClusterStats[clusterMeta.id]) {
      nextClusterStats[clusterMeta.id] = { correct: 0, total: 0 };
    }
    nextClusterStats[clusterMeta.id].total++;
    if (isCorrect) {
      nextClusterStats[clusterMeta.id].correct++;
    }
  }

  const nextQuestionAttempts = incrementQuestionAttempt(userStats?.questionAttempts, q.id);

  const totalAnswered = (Number(userStats?.totalAnswered) || 0) + 1;
  let totalCorrect = Number(userStats?.totalCorrect) || 0;
  let nextMistakes = new Set(mistakes);
  let nextMistakeTimestamps = { ...mistakeTimestamps };

  if (isCorrect) {
    totalCorrect++;
    nextCategoryStats[cat].correct++;
    if (nextMistakes.has(q.id)) {
      const res = recordMistakeRemoval(nextMistakes, nextMistakeTimestamps, q.id, now);
      nextMistakes = res.mistakes;
      nextMistakeTimestamps = res.mistakeTimestamps;
    }
  } else {
    const res = recordMistakeAddition(nextMistakes, nextMistakeTimestamps, q.id, now);
    nextMistakes = res.mistakes;
    nextMistakeTimestamps = res.mistakeTimestamps;
  }

  let nextEliminated = hydratedStudy.eliminated || {};
  const prevEliminatedForQ = nextEliminated[idx];
  if (prevEliminatedForQ instanceof Set && prevEliminatedForQ.has(selectedOptionIndex)) {
    const updatedSet = new Set(prevEliminatedForQ);
    updatedSet.delete(selectedOptionIndex);
    nextEliminated = {
      ...nextEliminated,
      [idx]: updatedSet,
    };
  }

  return {
    isCorrect,
    study: {
      ...hydratedStudy,
      eliminated: nextEliminated,
      userAnswers: {
        ...(hydratedStudy.userAnswers || {}),
        [idx]: selectedOptionIndex,
      },
    },
    mistakes: nextMistakes,
    mistakeTimestamps: nextMistakeTimestamps,
    userStats: {
      totalAnswered,
      totalCorrect,
      examsCompleted: Number(userStats?.examsCompleted) || 0,
      lastResetAt: Number(userStats?.lastResetAt) || 0,
      categoryStats: nextCategoryStats,
      domainStats: nextDomainStats,
      clusterStats: nextClusterStats,
      questionAttempts: nextQuestionAttempts,
    },
  };
}

/**
 * Advances to the next or previous question in the study deck.
 * Advancing past the last question wraps around using unanswered/least-practiced priority (STUDY-03).
 */
export function advanceStudyQuestion(
  study,
  direction = 1,
  rng = Math.random,
  questionAttempts = {}
) {
  const total = Array.isArray(study?.questions) ? study.questions.length : 0;
  if (total === 0) return study;

  if (direction < 0) {
    if (study.currentIndex > 0) {
      return {
        ...study,
        currentIndex: study.currentIndex - 1,
      };
    }
    return study;
  }

  if (study.currentIndex < total - 1) {
    return {
      ...study,
      currentIndex: study.currentIndex + 1,
    };
  }

  // Wrap around with unanswered/least-practiced priority + fresh intra-tier shuffle (STUDY-03)
  return {
    ...study,
    questions: orderQuestionsByAttempts(
      study.questions,
      normalizeQuestionAttempts(questionAttempts),
      rng
    ),
    currentIndex: 0,
    shuffledOptionsCache: {},
    eliminated: {},
    userAnswers: {},
  };
}
