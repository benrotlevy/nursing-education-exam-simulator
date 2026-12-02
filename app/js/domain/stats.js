/**
 * Statistics & Readiness Analytics Domain (`app/js/domain/stats.js`)
 * Pure calculations for overall accuracy, official weighted domain readiness,
 * predicted exam score, weakest-domain prioritization, legacy category mastery,
 * and stats reset (STATS-01..STATS-04).
 */

import { CATEGORIES, EXAM_DOMAINS } from '../config.js';
import { getActiveQuestionPool } from './question-pool.js';
import { getQuestionAttemptCount } from './shuffle.js';

function getProgressBarColor(total, pct) {
  if (total <= 0) return 'var(--primary)';
  if (pct >= 80) return 'var(--success)';
  if (pct >= 65) return 'var(--warning)';
  return 'var(--danger)';
}

/**
 * Computes readiness analytics across the 5 official Ministry of Health exam domains
 * weighted by official exam point proportions (`40 / 22 / 20 / 9 / 9`).
 */
export function computeDomainReadiness({
  allQuestions = [],
  savedExams = [],
  domains = EXAM_DOMAINS,
  userStats = {},
} = {}) {
  let coveredWeight = 0;
  let weightedEarned = 0;
  let testedDomainsCount = 0;
  let priorityWeakestDomain = null;
  let highestExpectedLoss = -1;

  const activeQuestions =
    Array.isArray(savedExams) && savedExams.length > 0
      ? getActiveQuestionPool(allQuestions, savedExams)
      : allQuestions;

  const domainBreakdown = domains.map((dom) => {
    const domData = userStats?.domainStats?.[dom.name] || { correct: 0, total: 0 };
    const correct = Number(domData.correct) || 0;
    const total = Number(domData.total) || 0;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const accuracyRatio = total > 0 ? correct / total : 0;
    const weight = Number(dom.weight) || 0;
    const domAll = allQuestions.filter((q) => q.domain === dom.name);
    const domActive = activeQuestions.filter((q) => q.domain === dom.name);
    const totalInDb = domAll.length;
    const activeTotal = domActive.length;
    const quarantinedCount = Math.max(0, totalInDb - activeTotal);
    const uniquePracticed = domActive.filter(
      (q) => getQuestionAttemptCount(q.id, userStats?.questionAttempts) > 0
    ).length;
    const unansweredInDb = Math.max(0, activeTotal - uniquePracticed);
    const coveragePct = activeTotal > 0 ? Math.round((uniquePracticed / activeTotal) * 100) : 0;
    const trackedAttemptsSum = domAll.reduce(
      (sum, q) => sum + getQuestionAttemptCount(q.id, userStats?.questionAttempts),
      0
    );
    const hasUntrackedLegacyAnswers = total > trackedAttemptsSum;

    const expectedPointsEarned = total > 0 ? Math.round(weight * accuracyRatio * 10) / 10 : 0;
    const rawLoss = total > 0 ? weight * (1 - accuracyRatio) : 0;
    const expectedPointsLost = Math.round(rawLoss * 10) / 10;

    if (total > 0) {
      testedDomainsCount += 1;
      coveredWeight += weight;
      weightedEarned += weight * accuracyRatio;
    }

    if (total >= 3 && (pct < 75 || expectedPointsLost >= 3)) {
      if (
        rawLoss > highestExpectedLoss ||
        (Math.abs(rawLoss - highestExpectedLoss) < 1e-9 &&
          weight > (priorityWeakestDomain?.weight || 0))
      ) {
        highestExpectedLoss = rawLoss;
        priorityWeakestDomain = {
          id: dom.id,
          order: dom.order,
          name: dom.name,
          shortName: dom.shortName,
          weight,
          pct,
          correct,
          total,
          expectedPointsLost,
        };
      }
    }

    return {
      id: dom.id,
      order: dom.order,
      name: dom.name,
      shortName: dom.shortName,
      weight,
      correct,
      total,
      pct,
      totalInDb,
      activeTotal,
      quarantinedCount,
      uniquePracticed,
      unansweredInDb,
      coveragePct,
      trackedAttemptsSum,
      hasUntrackedLegacyAnswers,
      expectedPointsEarned,
      expectedPointsLost,
      barColor: getProgressBarColor(total, pct),
    };
  });

  const predictedExamScore =
    coveredWeight > 0 ? Math.round((weightedEarned / coveredWeight) * 100) : null;

  return {
    domainBreakdown,
    predictedExamScore,
    coveredWeight,
    testedDomainsCount,
    totalDomainsCount: domains.length,
    priorityWeakestDomain,
  };
}

/**
 * Finds the tested official domain with the highest expected exam points lost
 * (`weight * (1 - accuracy)`), returning `null` if no domain has been tested yet.
 */
export function findPriorityWeakestDomain(domains = EXAM_DOMAINS, userStats = {}) {
  let best = null;
  let bestLoss = -1;

  for (const dom of domains) {
    const domData = userStats?.domainStats?.[dom.name];
    if (!domData || !(domData.total > 0)) continue;
    const correct = Number(domData.correct) || 0;
    const total = Number(domData.total) || 0;
    const weight = Number(dom.weight) || 0;
    const accuracyRatio = correct / total;
    const loss = weight * (1 - accuracyRatio);

    if (
      loss > bestLoss ||
      (Math.abs(loss - bestLoss) < 1e-9 &&
        (weight > (best?.weight || 0) ||
          (weight === (best?.weight || 0) && dom.order < (best?.order || 999))))
    ) {
      bestLoss = loss;
      best = {
        ...dom,
        pct: Math.round(accuracyRatio * 100),
        expectedPointsLost: Math.round(loss * 10) / 10,
      };
    }
  }

  return best;
}

/**
 * Computes overall summary metrics and readiness insight message (`STATS-01`, `STATS-02`).
 */
export function computeDashboardStats({
  allQuestions = [],
  savedExams = [],
  categories = CATEGORIES,
  domains = EXAM_DOMAINS,
  userStats = {},
  mistakes = new Set(),
} = {}) {
  const totalAnswered = Number(userStats?.totalAnswered) || 0;
  const totalCorrect = Number(userStats?.totalCorrect) || 0;
  const examsCompleted = Number(userStats?.examsCompleted) || 0;
  const mistakesCount =
    mistakes instanceof Set ? mistakes.size : Array.isArray(mistakes) ? mistakes.length : 0;
  const accuracyPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  let weakestCategoryForBanner = null;
  let minPctForBanner = 101;

  const categoryBreakdown = categories.map((catName) => {
    const catData = userStats?.categoryStats?.[catName] || { correct: 0, total: 0 };
    const correct = Number(catData.correct) || 0;
    const total = Number(catData.total) || 0;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const totalInDb = allQuestions.filter((q) => q.category === catName).length;

    if (total >= 3 && pct < minPctForBanner) {
      minPctForBanner = pct;
      weakestCategoryForBanner = catName;
    }

    return {
      category: catName,
      correct,
      total,
      pct,
      totalInDb,
      barColor: getProgressBarColor(total, pct),
    };
  });

  const domainReadiness = computeDomainReadiness({
    allQuestions,
    savedExams,
    domains,
    userStats,
  });

  let insightTitle;
  let insightDesc;

  if (totalAnswered < 10) {
    insightTitle = 'התחלת תרגול טרייה:';
    insightDesc = 'פתור לפחות 15-20 שאלות כדי שהמערכת תזהה את תחומי החוזק והחולשה במדויק.';
  } else if (domainReadiness.priorityWeakestDomain) {
    const wd = domainReadiness.priorityWeakestDomain;
    insightTitle = '🚨 התחום בעל ההשפעה הגבוהה ביותר לשיפור הציון:';
    insightDesc = `בתחום "${wd.shortName}" (משקל ${wd.weight}% במבחן) הצלחת ב-${wd.pct}% (${wd.expectedPointsLost} נק׳ מבחן בסיכון). תרגול תחום זה כעת יניב את השיפור הגדול ביותר.`;
  } else if (weakestCategoryForBanner && minPctForBanner < 75) {
    insightTitle = '🚨 המלצה ממוקדת לחיזוק:';
    insightDesc = `זוהה אחוז הצלחה נמוך יחסית (${minPctForBanner}%) בנושא: "${weakestCategoryForBanner}". מומלץ לתרגל נושא זה במצב למידה.`;
  } else if (mistakesCount > 5) {
    insightTitle = '📌 מאגר טעויות ממתין לך:';
    insightDesc = `יש לך ${mistakesCount} שאלות במאגר הטעויות. חזרה עליהן כעת תקבע את הידע לקראת המבחן!`;
  } else {
    insightTitle = '🏆 שליטה גבוהה בחומר!';
    insightDesc = 'כל הכבוד! הישג מרשים בכל הנושאים. המשך לתרגל מבחנים שלמים לשמירה על חדות.';
  }

  return {
    accuracyPct,
    totalAnswered,
    totalCorrect,
    examsCompleted,
    mistakesCount,
    categoryBreakdown,
    ...domainReadiness,
    insightTitle,
    insightDesc,
  };
}

/**
 * Finds the weakest category with at least 1 answered question, falling back to `categories[0]` (`STATS-02`, `STATS-03`).
 */
export function findWeakestCategory(categories = CATEGORIES, userStats = {}) {
  let weakestCat = null;
  let minPct = 101;

  for (const catName of categories) {
    const catData = userStats?.categoryStats?.[catName];
    if (catData && catData.total > 0) {
      const pct = Math.round((catData.correct / catData.total) * 100);
      if (pct < minPct) {
        minPct = pct;
        weakestCat = catName;
      }
    }
  }

  return weakestCat || categories[0] || '';
}

/**
 * Computes guided Learning Map progress across all 5 official domains (order 1–5)
 * and their color-prioritized learning clusters (`🟨→🟩→🩷→🟦`).
 */
export function computeLearningMapProgress({
  allQuestions = [],
  savedExams = [],
  domains = EXAM_DOMAINS,
  userStats = {},
} = {}) {
  const activeQuestions =
    Array.isArray(savedExams) && savedExams.length > 0
      ? getActiveQuestionPool(allQuestions, savedExams)
      : allQuestions;

  return [...domains]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((dom) => {
      const dData = userStats?.domainStats?.[dom.name] || { correct: 0, total: 0 };
      const domainAnswered = Number(dData.total) || 0;
      const domainCorrect = Number(dData.correct) || 0;
      const domainAccuracy =
        domainAnswered > 0 ? Math.round((domainCorrect / domainAnswered) * 100) : 0;
      const domAll = allQuestions.filter((q) => q.domain === dom.name);
      const domActive = activeQuestions.filter((q) => q.domain === dom.name);
      const domainTotalInDb = domAll.length;
      const domainActiveTotal = domActive.length;
      const domainQuarantinedCount = Math.max(0, domainTotalInDb - domainActiveTotal);
      const domainUniquePracticed = domActive.filter(
        (q) => getQuestionAttemptCount(q.id, userStats?.questionAttempts) > 0
      ).length;
      const domainUnansweredInDb = Math.max(0, domainActiveTotal - domainUniquePracticed);
      const domainCoveragePct =
        domainActiveTotal > 0 ? Math.round((domainUniquePracticed / domainActiveTotal) * 100) : 0;

      const clusters = [...(dom.clusters || [])]
        .sort((a, b) => (a.priorityOrder || 99) - (b.priorityOrder || 99))
        .map((cl) => {
          const cData = userStats?.clusterStats?.[cl.id] || { correct: 0, total: 0 };
          const correct = Number(cData.correct) || 0;
          const total = Number(cData.total) || 0;
          const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
          const clusterAll = allQuestions.filter(
            (q) => q.domain === dom.name && q.cluster === cl.name
          );
          const clusterActive = activeQuestions.filter(
            (q) => q.domain === dom.name && q.cluster === cl.name
          );
          const totalInDb = clusterAll.length;
          const activeTotal = clusterActive.length;
          const quarantinedCount = Math.max(0, totalInDb - activeTotal);
          const uniquePracticed = clusterActive.filter(
            (q) => getQuestionAttemptCount(q.id, userStats?.questionAttempts) > 0
          ).length;
          const unansweredInDb = Math.max(0, activeTotal - uniquePracticed);
          const coveragePct =
            activeTotal > 0 ? Math.round((uniquePracticed / activeTotal) * 100) : 0;
          const trackedAttemptsSum = clusterAll.reduce(
            (sum, q) => sum + getQuestionAttemptCount(q.id, userStats?.questionAttempts),
            0
          );
          const hasUntrackedLegacyAnswers = total > trackedAttemptsSum;

          return {
            ...cl,
            correct,
            total,
            pct,
            totalInDb,
            activeTotal,
            quarantinedCount,
            uniquePracticed,
            unansweredInDb,
            coveragePct,
            trackedAttemptsSum,
            hasUntrackedLegacyAnswers,
            barColor: getProgressBarColor(total, pct),
          };
        });

      return {
        ...dom,
        domainAnswered,
        domainCorrect,
        domainAccuracy,
        domainTotalInDb,
        domainActiveTotal,
        domainQuarantinedCount,
        domainUniquePracticed,
        domainUnansweredInDb,
        domainCoveragePct,
        barColor: getProgressBarColor(domainAnswered, domainAccuracy),
        clusters,
      };
    });
}

/**
 * Creates a clean reset payload for `userStats` and `mistakes` with `lastResetAt` timestamp (`STATS-04`, `SYNC-03`).
 */
export function createResetStatsPayload(now = Date.now()) {
  return {
    mistakes: new Set(),
    mistakeTimestamps: {},
    userStats: {
      totalAnswered: 0,
      totalCorrect: 0,
      examsCompleted: 0,
      lastResetAt: now,
      categoryStats: {},
      domainStats: {},
      clusterStats: {},
      questionAttempts: {},
    },
  };
}
