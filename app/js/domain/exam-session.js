/**
 * Exam Session Domain (`app/js/domain/exam-session.js`)
 * Pure state transitions for starting, answering, eliminating distractors, flagging,
 * navigating, grading, and retrying wrong questions in Exam Mode (EXAM-01..EXAM-09).
 */

import { EXAM_DOMAINS } from '../config.js';
import {
  getShuffledQuestionOptions,
  normalizeQuestionAttempts,
  orderQuestionsByAttempts,
  restoreShuffledQuestionOptions,
  shuffleArray,
} from './shuffle.js';
import { filterQuestionsPool, getClusterMeta, parseTopicFilterValue } from './question-pool.js';
import {
  normalizeLastCompletedExam,
  recordMistakeAddition,
  recordMistakeRemoval,
} from './sync-merge.js';

export const EXAM_SECONDS_PER_QUESTION = 90;

/**
 * Computes countdown timer duration in seconds based on selected timer mode (`NONE` | `MOH_PACE`).
 */
export function computeExamTimerDurationSec(questionCount, timerMode = 'NONE') {
  if (timerMode !== 'MOH_PACE') return 0;
  const count = Math.max(0, Math.floor(Number(questionCount) || 0));
  if (count === 0) return 0;
  return Math.max(60, Math.round(count * EXAM_SECONDS_PER_QUESTION));
}

/**
 * Formats remaining countdown seconds into `MM:SS` or `H:MM:SS`.
 */
export function formatExamCountdown(remainingSec) {
  const safeSec = Math.max(0, Math.floor(Number(remainingSec) || 0));
  const hours = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Returns urgency tier (`normal` | `warning` | `critical`) for countdown styling.
 */
export function getExamTimerUrgency(remainingSec) {
  const safeSec = Math.max(0, Math.floor(Number(remainingSec) || 0));
  if (safeSec <= 300) return 'critical';
  if (safeSec <= 600) return 'warning';
  return 'normal';
}

/**
 * Allocates exact question counts across the 5 official exam domains proportionally
 * using largest-remainder rounding (e.g., 100 -> 40/22/20/9/9, 50 -> 20/11/10/5/4).
 * @param {number} [totalCount=100]
 * @param {Array<Object>} [domains=EXAM_DOMAINS]
 */
export function allocateBlueprintCounts(totalCount = 100, domains = EXAM_DOMAINS) {
  const safeTotal = Math.max(0, Math.floor(Number(totalCount) || 0));
  if (!Array.isArray(domains) || domains.length === 0) return [];

  const totalWeight = domains.reduce((sum, d) => sum + (Number(d.weight) || 0), 0);
  if (safeTotal === 0 || totalWeight <= 0) {
    return domains.map((d) => ({
      domainId: d.id,
      name: d.name,
      shortName: d.shortName,
      weight: d.weight,
      order: d.order,
      targetCount: 0,
    }));
  }

  const rows = domains.map((d, idx) => {
    const exact = (safeTotal * (Number(d.weight) || 0)) / totalWeight;
    const targetCount = Math.floor(exact);
    return {
      idx,
      domainId: d.id,
      name: d.name,
      shortName: d.shortName,
      weight: d.weight,
      order: d.order,
      targetCount,
      remainder: exact - targetCount,
    };
  });

  const allocated = rows.reduce((sum, r) => sum + r.targetCount, 0);
  let remaining = safeTotal - allocated;

  const byPriority = [...rows].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-9) {
      return b.remainder - a.remainder;
    }
    if (b.weight !== a.weight) return b.weight - a.weight;
    return a.order - b.order;
  });

  for (const row of byPriority) {
    if (remaining <= 0) break;
    rows[row.idx].targetCount += 1;
    remaining -= 1;
  }

  return rows.map(({ idx: _idx, remainder: _rem, ...rest }) => rest);
}

/**
 * Samples questions according to the official Ministry of Health domain blueprint
 * while prioritizing unanswered/least-practiced items within each domain bucket.
 */
export function sampleBlueprintQuestions(
  pool = [],
  totalCount = 100,
  domains = EXAM_DOMAINS,
  rng = Math.random,
  questionAttempts = {}
) {
  const allocations = allocateBlueprintCounts(totalCount, domains);
  const desiredTotal = Math.min(totalCount, pool.length);

  const buckets = new Map(domains.map((d) => [d.name, []]));
  const untaggedBucket = [];
  for (const q of pool) {
    if (q?.domain && buckets.has(q.domain)) {
      buckets.get(q.domain).push(q);
    } else if (q) {
      untaggedBucket.push(q);
    }
  }

  const chosen = [];
  const chosenIds = new Set();
  const targetByDomain = {};
  const actualByDomain = {};

  for (const alloc of allocations) {
    targetByDomain[alloc.name] = alloc.targetCount;
    const prioritizedBucket = orderQuestionsByAttempts(
      buckets.get(alloc.name) || [],
      questionAttempts,
      rng
    );
    const takeCount = Math.min(alloc.targetCount, prioritizedBucket.length);
    const picked = prioritizedBucket.slice(0, takeCount);
    for (const q of picked) {
      chosen.push(q);
      chosenIds.add(q.id);
    }
    actualByDomain[alloc.name] = picked.length;
  }

  let hasShortfall = Object.keys(targetByDomain).some(
    (name) => (actualByDomain[name] || 0) < (targetByDomain[name] || 0)
  );

  if (chosen.length < desiredTotal) {
    hasShortfall = true;
    const remainingPool = orderQuestionsByAttempts(
      pool.filter((q) => q && !chosenIds.has(q.id)),
      questionAttempts,
      rng
    );
    for (const q of remainingPool) {
      if (chosen.length >= desiredTotal) break;
      chosen.push(q);
      chosenIds.add(q.id);
      if (q.domain) {
        actualByDomain[q.domain] = (actualByDomain[q.domain] || 0) + 1;
      }
    }
  }

  const shuffledFinal = shuffleArray(chosen, rng);

  return {
    questions: shuffledFinal,
    blueprintMeta: {
      totalRequested: totalCount,
      totalSelected: shuffledFinal.length,
      hasShortfall,
      targetByDomain,
      actualByDomain,
      untaggedRemaining: untaggedBucket.length,
    },
  };
}

/**
 * Computes per-domain score breakdown for a completed or active exam session.
 */
export function computeExamDomainBreakdown(exam, domains = EXAM_DOMAINS) {
  if (!exam || !Array.isArray(exam.questions) || exam.questions.length === 0) return [];
  const counts = {};

  exam.questions.forEach((q, idx) => {
    if (!q?.domain) return;
    if (!counts[q.domain]) {
      counts[q.domain] = { correct: 0, total: 0 };
    }
    counts[q.domain].total += 1;
    const userChoice = exam.userAnswers?.[idx];
    const shuffled = exam.shuffledOptionsCache?.[idx];
    if (shuffled && userChoice !== undefined && userChoice === shuffled.correctIndex) {
      counts[q.domain].correct += 1;
    }
  });

  return domains
    .filter((d) => counts[d.name]?.total > 0)
    .map((d) => {
      const { correct, total } = counts[d.name];
      return {
        domainId: d.id,
        order: d.order,
        name: d.name,
        shortName: d.shortName,
        weight: d.weight,
        correct,
        total,
        pct: total > 0 ? Math.round((correct / total) * 100) : 0,
      };
    });
}

/**
 * Creates a new exam session from the given filter criteria.
 */
export function createExamSession({
  allQuestions = [],
  savedExams = [],
  mistakes = new Set(),
  source = 'ALL',
  category = 'ALL',
  domain = 'ALL',
  cluster = 'ALL',
  countChoice = '10',
  blueprintMode = false,
  difficulty = 'ALL',
  unseenOnly = false,
  timerMode = 'NONE',
  now = Date.now(),
  questionAttempts = {},
  rng = Math.random,
} = {}) {
  const isMistakesOnly = countChoice === 'MISTAKES_ONLY';
  const isBlueprint =
    !isMistakesOnly && (Boolean(blueprintMode) || countChoice === 'BLUEPRINT_100');
  const normalizedDifficulty = difficulty === 'HARD' ? 'HARD' : 'ALL';
  const effectiveUnseenOnly = Boolean(unseenOnly) && !isMistakesOnly;

  const parsedTopic = parseTopicFilterValue(category);
  const effectiveDomain =
    isBlueprint && domain === 'ALL'
      ? 'ALL'
      : domain && domain !== 'ALL'
        ? domain
        : parsedTopic.domain;
  const effectiveCluster = isBlueprint
    ? 'ALL'
    : cluster && cluster !== 'ALL'
      ? cluster
      : parsedTopic.cluster;
  const effectiveCategory = isBlueprint ? 'ALL' : parsedTopic.category;

  const pool = filterQuestionsPool({
    allQuestions,
    savedExams,
    source,
    category: effectiveCategory,
    domain: effectiveDomain,
    cluster: effectiveCluster,
    mistakesOnly: isMistakesOnly,
    mistakes,
    difficulty: normalizedDifficulty,
    unseenOnly: effectiveUnseenOnly,
    questionAttempts,
  });

  if (isMistakesOnly && pool.length === 0) {
    return {
      ok: false,
      reason: 'EMPTY_MISTAKES',
      message: 'מאגר הטעויות שלך ריק כרגע! כל הכבוד, נסה מבחן רגיל.',
    };
  }

  if (pool.length === 0) {
    if (effectiveUnseenOnly) {
      return {
        ok: false,
        reason: 'EMPTY_POOL',
        message:
          'אין שאלות חדשות שטרם נענו בסינון הנוכחי! נסה לשנות סינון או לבחור "עדיפות לחדשות".',
      };
    }
    if (normalizedDifficulty === 'HARD') {
      return {
        ok: false,
        reason: 'EMPTY_POOL',
        message:
          'אין שאלות אתגר זמינות בסינון הנוכחי (ייתכן שהן שמורות במבחן נעול או שאין התאמה לנושא שנבחר).',
      };
    }
    return {
      ok: false,
      reason: 'EMPTY_POOL',
      message: 'לא נמצאו שאלות התואמות לסינון זה. אנא בחר סינון רחב יותר.',
    };
  }

  let selectedQuestions;
  let blueprintMeta = null;
  let requestedCount;

  if (isBlueprint) {
    const targetTotal =
      countChoice === 'BLUEPRINT_100' ? 100 : Number.parseInt(String(countChoice), 10) || 100;
    requestedCount = targetTotal;
    const sampled = sampleBlueprintQuestions(
      pool,
      targetTotal,
      EXAM_DOMAINS,
      rng,
      questionAttempts
    );
    selectedQuestions = sampled.questions;
    blueprintMeta = sampled.blueprintMeta;
  } else {
    const prioritized = orderQuestionsByAttempts(pool, questionAttempts, rng);
    requestedCount = isMistakesOnly
      ? prioritized.length
      : Number.parseInt(String(countChoice), 10) || 10;

    const picked =
      prioritized.length > requestedCount ? prioritized.slice(0, requestedCount) : prioritized;
    selectedQuestions = shuffleArray(picked, rng);
  }

  const unseenSelectedCount = selectedQuestions.filter(
    (q) => (Number(questionAttempts?.[q.id]) || 0) === 0
  ).length;
  const blueprintShortfall = blueprintMeta
    ? Math.max(0, (blueprintMeta.totalRequested || 0) - selectedQuestions.length)
    : 0;

  const timerDurationSec = computeExamTimerDurationSec(selectedQuestions.length, timerMode);
  const timerEnabled = timerDurationSec > 0;
  const timerEndsAt = timerEnabled ? Number(now) + timerDurationSec * 1000 : null;

  return {
    ok: true,
    totalAvailable: pool.length,
    requestedCount: isMistakesOnly ? selectedQuestions.length : requestedCount,
    unseenSelectedCount,
    blueprintShortfall,
    exam: {
      isSavedExam: false,
      savedExamId: null,
      savedExamTitle: null,
      isBlueprint,
      blueprintMeta,
      timerEnabled,
      timerDurationSec,
      timerEndsAt,
      questions: selectedQuestions,
      currentIndex: 0,
      userAnswers: {},
      flagged: new Set(),
      eliminated: {},
      shuffledOptionsCache: {},
    },
  };
}

/**
 * Ensures the question at `questionIndex` has cached shuffled options.
 */
export function ensureExamQuestionShuffle(
  exam,
  questionIndex = exam.currentIndex,
  rng = Math.random
) {
  const q = exam.questions[questionIndex];
  if (!q) return exam;
  if (exam.shuffledOptionsCache && exam.shuffledOptionsCache[questionIndex]) {
    return exam;
  }
  return {
    ...exam,
    shuffledOptionsCache: {
      ...(exam.shuffledOptionsCache || {}),
      [questionIndex]: getShuffledQuestionOptions(q, rng),
    },
  };
}

/**
 * Records the user's answer for the current question and clears any elimination on that option (EXAM-03).
 */
export function selectExamAnswer(exam, shuffledOptionIndex, questionIndex = exam.currentIndex) {
  const prevEliminatedForQ = exam.eliminated?.[questionIndex];
  const nextEliminated = { ...(exam.eliminated || {}) };

  if (prevEliminatedForQ instanceof Set && prevEliminatedForQ.has(shuffledOptionIndex)) {
    const nextSet = new Set(prevEliminatedForQ);
    nextSet.delete(shuffledOptionIndex);
    nextEliminated[questionIndex] = nextSet;
  }

  return {
    ...exam,
    eliminated: nextEliminated,
    userAnswers: {
      ...(exam.userAnswers || {}),
      [questionIndex]: shuffledOptionIndex,
    },
  };
}

/**
 * Toggles distractor elimination (strikethrough) on an option and clears selection if it was selected (EXAM-04).
 */
export function toggleEliminateOption(exam, optionIndex, questionIndex = exam.currentIndex) {
  const prevSet = exam.eliminated?.[questionIndex];
  const nextSet = new Set(prevSet instanceof Set ? prevSet : []);
  const nextAnswers = { ...(exam.userAnswers || {}) };

  if (nextSet.has(optionIndex)) {
    nextSet.delete(optionIndex);
  } else {
    nextSet.add(optionIndex);
    if (nextAnswers[questionIndex] === optionIndex) {
      delete nextAnswers[questionIndex];
    }
  }

  return {
    ...exam,
    userAnswers: nextAnswers,
    eliminated: {
      ...(exam.eliminated || {}),
      [questionIndex]: nextSet,
    },
  };
}

/**
 * Toggles the flagged status of a question (EXAM-05).
 */
export function toggleFlagQuestion(exam, questionIndex = exam.currentIndex) {
  const nextFlagged = new Set(exam.flagged instanceof Set ? exam.flagged : []);
  if (nextFlagged.has(questionIndex)) {
    nextFlagged.delete(questionIndex);
  } else {
    nextFlagged.add(questionIndex);
  }
  return {
    ...exam,
    flagged: nextFlagged,
  };
}

/**
 * Navigates to a bounded question index in the active exam (EXAM-06).
 */
export function navigateExamQuestion(exam, targetIndex) {
  const total = Array.isArray(exam.questions) ? exam.questions.length : 0;
  if (total === 0) return exam;
  const bounded = Math.max(0, Math.min(total - 1, Number(targetIndex) || 0));
  return {
    ...exam,
    currentIndex: bounded,
  };
}

/**
 * Returns the number of unanswered questions in the exam (EXAM-08).
 */
export function countUnansweredQuestions(exam) {
  const total = Array.isArray(exam?.questions) ? exam.questions.length : 0;
  const answered = exam?.userAnswers ? Object.keys(exam.userAnswers).length : 0;
  return Math.max(0, total - answered);
}

/**
 * Grades an active exam session, updates userStats, mistakes, mistakeTimestamps, and savedExams (EXAM-07).
 */
export function gradeExamSession({
  exam,
  userStats,
  mistakes = new Set(),
  mistakeTimestamps = {},
  savedExams = [],
  now = Date.now(),
  rng = Math.random,
}) {
  const total = exam.questions.length;
  let correctCount = 0;
  const wrongQuestions = [];
  const nextShuffledCache = { ...(exam.shuffledOptionsCache || {}) };

  let nextMistakes = new Set(mistakes);
  let nextMistakeTimestamps = { ...mistakeTimestamps };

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

  const nextQuestionAttempts = normalizeQuestionAttempts(userStats?.questionAttempts);

  let totalAnswered = Number(userStats?.totalAnswered) || 0;
  let totalCorrect = Number(userStats?.totalCorrect) || 0;
  const examsCompleted = (Number(userStats?.examsCompleted) || 0) + 1;

  exam.questions.forEach((q, idx) => {
    const userChoice = exam.userAnswers?.[idx];
    if (!nextShuffledCache[idx]) {
      nextShuffledCache[idx] = getShuffledQuestionOptions(q, rng);
    }
    const shuffledData = nextShuffledCache[idx];
    const isCorrect = userChoice !== undefined && userChoice === shuffledData.correctIndex;

    if (userChoice !== undefined && q?.id) {
      nextQuestionAttempts[q.id] = (nextQuestionAttempts[q.id] || 0) + 1;
    }

    totalAnswered++;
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

    if (isCorrect) {
      correctCount++;
      totalCorrect++;
      nextCategoryStats[cat].correct++;
      if (nextMistakes.has(q.id)) {
        const res = recordMistakeRemoval(nextMistakes, nextMistakeTimestamps, q.id, now);
        nextMistakes = res.mistakes;
        nextMistakeTimestamps = res.mistakeTimestamps;
      }
    } else {
      wrongQuestions.push({ question: q, userChoice, shuffledData });
      const res = recordMistakeAddition(nextMistakes, nextMistakeTimestamps, q.id, now);
      nextMistakes = res.mistakes;
      nextMistakeTimestamps = res.mistakeTimestamps;
    }
  });

  const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  let titleMessage = '💪 התחלה טובה! כדאי לחזור על השאלות שטעית בהן.';
  if (scorePct >= 85) {
    titleMessage = '🌟 תוצאה מעולה! מוכנות גבוהה למבחן!';
  } else if (scorePct >= 70) {
    titleMessage = '👍 עבודה טובה! עם עוד קצת תרגול זה יהיה מושלם.';
  }

  let nextSavedExams = Array.isArray(savedExams) ? [...savedExams] : [];
  if (exam.isSavedExam && exam.savedExamId) {
    nextSavedExams = nextSavedExams.map((slot) =>
      slot.id === exam.savedExamId
        ? {
            ...slot,
            status: 'COMPLETED',
            score: scorePct,
            completedAt: new Date(now).toISOString(),
          }
        : slot
    );
  }

  const gradedExam = {
    ...exam,
    shuffledOptionsCache: nextShuffledCache,
  };

  return {
    exam: gradedExam,
    examDomainBreakdown: computeExamDomainBreakdown(gradedExam),
    scorePct,
    correctCount,
    wrongCount: total - correctCount,
    totalCount: total,
    titleMessage,
    wrongQuestions,
    mistakes: nextMistakes,
    mistakeTimestamps: nextMistakeTimestamps,
    savedExams: nextSavedExams,
    userStats: {
      totalAnswered,
      totalCorrect,
      examsCompleted,
      lastResetAt: Number(userStats?.lastResetAt) || 0,
      categoryStats: nextCategoryStats,
      domainStats: nextDomainStats,
      clusterStats: nextClusterStats,
      questionAttempts: nextQuestionAttempts,
    },
  };
}

/**
 * Creates a new exam session containing only the questions answered wrongly or left unanswered (EXAM-09).
 */
export function createRetryWrongExamSession(exam, rng = Math.random) {
  const wrongList = (exam?.questions || []).filter((_q, idx) => {
    const userChoice = exam.userAnswers?.[idx];
    const shuffled = exam.shuffledOptionsCache?.[idx];
    return !shuffled || userChoice === undefined || userChoice !== shuffled.correctIndex;
  });

  if (wrongList.length === 0) {
    return {
      ok: false,
      message: 'אין שאלות שגויות לתרגול חוזר!',
    };
  }

  return {
    ok: true,
    exam: {
      isSavedExam: false,
      savedExamId: null,
      savedExamTitle: null,
      timerEnabled: false,
      timerDurationSec: 0,
      timerEndsAt: null,
      questions: shuffleArray(wrongList, rng),
      currentIndex: 0,
      userAnswers: {},
      flagged: new Set(),
      eliminated: {},
      shuffledOptionsCache: {},
    },
  };
}

export { normalizeLastCompletedExam };

/**
 * Derives a permutation order array mapping shuffled option texts back to `question.options` indices.
 */
function deriveOptionOrder(question, cachedShuffled) {
  const rawOptions = Array.isArray(question?.options) ? question.options : [];
  const fallback = rawOptions.map((_o, i) => i);
  if (Array.isArray(cachedShuffled?.order) && cachedShuffled.order.length === rawOptions.length) {
    return [...cachedShuffled.order];
  }
  if (
    !Array.isArray(cachedShuffled?.options) ||
    cachedShuffled.options.length !== rawOptions.length
  ) {
    return fallback;
  }
  const used = new Set();
  const derived = [];
  for (const text of cachedShuffled.options) {
    const matchIdx = rawOptions.findIndex((origText, i) => origText === text && !used.has(i));
    if (matchIdx === -1) return fallback;
    used.add(matchIdx);
    derived.push(matchIdx);
  }
  return derived;
}

/**
 * Builds a compact, Firestore-compliant `lastCompletedExam` snapshot (~3.6 KB for 100 items)
 * retaining question order, user answers, flagged indices, and option shuffle permutations.
 */
export function buildCompletedExamSnapshot(exam, graded, now = Date.now()) {
  if (!exam || !Array.isArray(exam.questions) || exam.questions.length === 0) {
    return null;
  }

  const questionIds = exam.questions.slice(0, 200).map((q) => String(q.id));
  const totalCount = questionIds.length;
  const userAnswers = {};
  if (exam.userAnswers && typeof exam.userAnswers === 'object') {
    for (const [k, v] of Object.entries(exam.userAnswers)) {
      const idx = Math.floor(Number(k));
      const ans = Math.floor(Number(v));
      if (
        Number.isInteger(idx) &&
        idx >= 0 &&
        idx < totalCount &&
        Number.isInteger(ans) &&
        ans >= 0
      ) {
        userAnswers[String(idx)] = ans;
      }
    }
  }

  const flaggedArr = Array.from(
    exam.flagged instanceof Set ? exam.flagged : Array.isArray(exam.flagged) ? exam.flagged : []
  )
    .map((n) => Math.floor(Number(n)))
    .filter((n) => Number.isInteger(n) && n >= 0 && n < totalCount)
    .sort((a, b) => a - b);

  const optionOrders = {};
  exam.questions.slice(0, 200).forEach((q, idx) => {
    optionOrders[String(idx)] = deriveOptionOrder(q, exam.shuffledOptionsCache?.[idx]);
  });

  const correctCount = Number(graded?.correctCount) || 0;
  const scorePct =
    typeof graded?.scorePct === 'number'
      ? graded.scorePct
      : totalCount > 0
        ? Math.round((correctCount / totalCount) * 100)
        : 0;

  return normalizeLastCompletedExam({
    completedAt: Math.max(1, Math.floor(Number(now) || Date.now())),
    isBlueprint: Boolean(exam.isBlueprint),
    isSavedExam: Boolean(exam.isSavedExam),
    savedExamId: exam.savedExamId ? String(exam.savedExamId).slice(0, 128) : null,
    savedExamTitle: exam.savedExamTitle ? String(exam.savedExamTitle).slice(0, 250) : null,
    scorePct,
    correctCount,
    totalCount,
    questionIds,
    userAnswers,
    flagged: flaggedArr,
    optionOrders,
  });
}

/**
 * Hydrates a stored `lastCompletedExam` snapshot against the active question catalog so
 * exam results, explanations, flagged badges, and shuffled option orders restore verbatim.
 */
export function hydrateCompletedExamSnapshot(snapshot, allQuestions = []) {
  const normalized = normalizeLastCompletedExam(snapshot);
  if (!normalized) {
    return { ok: false, message: 'לא נמצא מבחן אחרון שמור לצפייה.' };
  }

  const byId = new Map(
    (Array.isArray(allQuestions) ? allQuestions : [])
      .filter((q) => q && q.id)
      .map((q) => [String(q.id), q])
  );

  const questions = [];
  const userAnswers = {};
  const flaggedSet = new Set();
  const shuffledOptionsCache = {};
  const origFlaggedSet = new Set(normalized.flagged || []);
  let missingCount = 0;
  let recomputedCorrect = 0;

  normalized.questionIds.forEach((qId, oldIdx) => {
    const q = byId.get(String(qId));
    if (!q) {
      missingCount += 1;
      return;
    }
    const newIdx = questions.length;
    questions.push(q);

    const restoredShuffled = restoreShuffledQuestionOptions(
      q,
      normalized.optionOrders?.[String(oldIdx)]
    );
    shuffledOptionsCache[newIdx] = restoredShuffled;

    const oldChoice = normalized.userAnswers?.[String(oldIdx)];
    if (oldChoice !== undefined && Number.isInteger(oldChoice) && oldChoice >= 0) {
      userAnswers[newIdx] = oldChoice;
      if (oldChoice === restoredShuffled.correctIndex) {
        recomputedCorrect += 1;
      }
    }

    if (origFlaggedSet.has(oldIdx)) {
      flaggedSet.add(newIdx);
    }
  });

  if (questions.length === 0) {
    return {
      ok: false,
      message: 'המבחן האחרון כולל שאלות מהמאגר המלא ואינו זמין במצב הדגמה.',
    };
  }

  const total = questions.length;
  const correctCount = missingCount === 0 ? normalized.correctCount : recomputedCorrect;
  const scorePct =
    missingCount === 0
      ? normalized.scorePct
      : total > 0
        ? Math.round((correctCount / total) * 100)
        : 0;

  return {
    ok: true,
    completedAt: normalized.completedAt,
    missingCount,
    correctCount,
    total,
    scorePct,
    exam: {
      isSavedExam: normalized.isSavedExam,
      savedExamId: normalized.savedExamId,
      savedExamTitle: normalized.savedExamTitle,
      isBlueprint: normalized.isBlueprint,
      blueprintMeta: null,
      timerEnabled: false,
      timerDurationSec: 0,
      timerEndsAt: null,
      questions,
      currentIndex: 0,
      userAnswers,
      flagged: flaggedSet,
      eliminated: {},
      shuffledOptionsCache,
    },
  };
}
