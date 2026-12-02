import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardStats,
  computeDomainReadiness,
  computeLearningMapProgress,
  findPriorityWeakestDomain,
  findWeakestCategory,
  createResetStatsPayload,
} from '../../app/js/domain/stats.js';
import { CATEGORIES, EXAM_DOMAINS } from '../../app/js/config.js';

describe('app/js/domain/stats.js — Accuracy, Category Breakdown & Weakest Category (STATS-01..STATS-04)', () => {
  it('computes overall accuracy, category breakdown, and identifies weakest category [STATS-01, STATS-02]', () => {
    const userStats = {
      totalAnswered: 20,
      totalCorrect: 15,
      examsCompleted: 2,
      categoryStats: {
        [CATEGORIES[0]]: { correct: 9, total: 10 }, // 90%
        [CATEGORIES[1]]: { correct: 6, total: 10 }, // 60% (weakest!)
      },
    };
    const mistakes = new Set(['q_001', 'q_002']);

    const dashboard = computeDashboardStats({
      allQuestions: [],
      categories: CATEGORIES,
      userStats,
      mistakes,
    });

    assert.equal(dashboard.accuracyPct, 75);
    assert.equal(dashboard.totalAnswered, 20);
    assert.equal(dashboard.examsCompleted, 2);
    assert.equal(dashboard.mistakesCount, 2);
    assert.match(dashboard.insightDesc, new RegExp(CATEGORIES[1]));

    const weakest = findWeakestCategory(CATEGORIES, userStats);
    assert.equal(weakest, CATEGORIES[1]);
  });

  it('creates clean reset stats payload with lastResetAt timestamp [STATS-04]', () => {
    const reset = createResetStatsPayload(1700000099000);
    assert.equal(reset.mistakes.size, 0);
    assert.equal(reset.userStats.totalAnswered, 0);
    assert.equal(reset.userStats.lastResetAt, 1700000099000);
    assert.deepEqual(reset.userStats.domainStats, {});
  });

  it('computes weighted predicted exam score and prioritizes weakest domain by expected points lost [DOMAIN-STATS-01]', () => {
    // D1 weight=40% at 60% accuracy => 16.0 expected points lost
    // D4 weight=9% at 40% accuracy => 5.4 expected points lost
    // Weighted average over D1 (40) + D4 (9) = 49% weight: (40*0.6 + 9*0.4)/49 = 27.6/49 = 56%
    const userStats = {
      totalAnswered: 15,
      totalCorrect: 8,
      examsCompleted: 1,
      categoryStats: {},
      domainStats: {
        [EXAM_DOMAINS[0].name]: { correct: 6, total: 10 },
        [EXAM_DOMAINS[3].name]: { correct: 2, total: 5 },
      },
    };

    const readiness = computeDomainReadiness({ userStats, domains: EXAM_DOMAINS });
    assert.equal(readiness.testedDomainsCount, 2);
    assert.equal(readiness.coveredWeight, 49);
    assert.equal(readiness.predictedExamScore, 56);
    assert.equal(readiness.priorityWeakestDomain.id, 'D1');
    assert.equal(readiness.priorityWeakestDomain.expectedPointsLost, 16);

    const priority = findPriorityWeakestDomain(EXAM_DOMAINS, userStats);
    assert.equal(priority.id, 'D1');

    const roadmap = computeLearningMapProgress({
      allQuestions: [
        { id: 'q_1', domain: EXAM_DOMAINS[0].name, cluster: EXAM_DOMAINS[0].clusters[0].name },
        { id: 'q_2', domain: EXAM_DOMAINS[0].name, cluster: EXAM_DOMAINS[0].clusters[0].name },
        { id: 'q_3', domain: EXAM_DOMAINS[0].name, cluster: EXAM_DOMAINS[0].clusters[0].name },
      ],
      domains: EXAM_DOMAINS,
      userStats: {
        domainStats: userStats.domainStats,
        clusterStats: { D1_C1: { correct: 3, total: 4 } },
        questionAttempts: { q_1: 3, q_2: 1 },
      },
    });
    assert.equal(roadmap.length, 5);
    assert.equal(roadmap[0].clusters[0].id, 'D1_C1');
    assert.equal(roadmap[0].clusters[0].pct, 75);
    assert.equal(roadmap[0].clusters[0].uniquePracticed, 2);
    assert.equal(roadmap[0].clusters[0].unansweredInDb, 1);
    assert.equal(roadmap[0].domainUniquePracticed, 2);
    assert.equal(roadmap[0].domainUnansweredInDb, 1);
    assert.deepEqual(createResetStatsPayload().userStats.questionAttempts, {});
    assert.equal(createResetStatsPayload().userStats.clusterStats !== undefined, true);
  });

  it('excludes savedExams quarantined questions from active domain/cluster section counts and flags untracked legacy answers', () => {
    const dom1 = EXAM_DOMAINS[0];
    const cl1 = dom1.clusters[0];
    const allQuestions = [
      { id: 'q_a', domain: dom1.name, cluster: cl1.name },
      { id: 'q_b', domain: dom1.name, cluster: cl1.name },
      { id: 'q_q1', domain: dom1.name, cluster: cl1.name },
      { id: 'q_q2', domain: dom1.name, cluster: cl1.name },
    ];
    const savedExams = [{ id: 'saved_1', questionIds: ['q_q1', 'q_q2'] }];
    const userStats = {
      domainStats: { [dom1.name]: { correct: 10, total: 12 } },
      clusterStats: { [cl1.id]: { correct: 10, total: 12 } },
      questionAttempts: { q_a: 2, q_q1: 1 },
    };

    const readiness = computeDomainReadiness({
      allQuestions,
      savedExams,
      domains: EXAM_DOMAINS,
      userStats,
    });
    assert.equal(readiness.domainBreakdown[0].totalInDb, 4);
    assert.equal(readiness.domainBreakdown[0].activeTotal, 2);
    assert.equal(readiness.domainBreakdown[0].quarantinedCount, 2);
    assert.equal(readiness.domainBreakdown[0].uniquePracticed, 1);
    assert.equal(readiness.domainBreakdown[0].unansweredInDb, 1);
    assert.equal(readiness.domainBreakdown[0].hasUntrackedLegacyAnswers, true);

    const roadmap = computeLearningMapProgress({
      allQuestions,
      savedExams,
      domains: EXAM_DOMAINS,
      userStats,
    });
    const d1 = roadmap[0];
    assert.equal(d1.domainTotalInDb, 4);
    assert.equal(d1.domainActiveTotal, 2);
    assert.equal(d1.domainQuarantinedCount, 2);
    assert.equal(d1.domainUniquePracticed, 1);
    assert.equal(d1.domainUnansweredInDb, 1);

    const c1 = d1.clusters[0];
    assert.equal(c1.totalInDb, 4);
    assert.equal(c1.activeTotal, 2);
    assert.equal(c1.quarantinedCount, 2);
    assert.equal(c1.uniquePracticed, 1);
    assert.equal(c1.unansweredInDb, 1);
    assert.equal(c1.hasUntrackedLegacyAnswers, true);

    const matchingStats = {
      domainStats: { [dom1.name]: { correct: 2, total: 3 } },
      clusterStats: { [cl1.id]: { correct: 2, total: 3 } },
      questionAttempts: { q_a: 2, q_q1: 1 },
    };
    const exactRoadmap = computeLearningMapProgress({
      allQuestions,
      savedExams,
      domains: EXAM_DOMAINS,
      userStats: matchingStats,
    });
    assert.equal(exactRoadmap[0].clusters[0].hasUntrackedLegacyAnswers, false);
  });
});
