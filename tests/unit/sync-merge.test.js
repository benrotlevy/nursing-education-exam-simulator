import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  recordMistakeAddition,
  recordMistakeRemoval,
  backfillQuestionAttemptsFromMistakes,
  mergeLastCompletedExam,
  mergeCloudAndLocalProgress,
} from '../../app/js/domain/sync-merge.js';

describe('app/js/domain/sync-merge.js — Timestamped Mistake Deletion & Reset Propagation (SYNC-02, SYNC-03)', () => {
  it('resolves mistake additions and removals by per-item updatedAt timestamp without zombie mistakes [SYNC-02]', () => {
    // Device A had q_001 and q_002 added at t=1000, then answered q_001 correctly at t=2000 (removed)
    let mistakesA = new Set();
    let tsA = {};
    ({ mistakes: mistakesA, mistakeTimestamps: tsA } = recordMistakeAddition(
      mistakesA,
      tsA,
      'q_001',
      1000
    ));
    ({ mistakes: mistakesA, mistakeTimestamps: tsA } = recordMistakeAddition(
      mistakesA,
      tsA,
      'q_002',
      1000
    ));
    ({ mistakes: mistakesA, mistakeTimestamps: tsA } = recordMistakeRemoval(
      mistakesA,
      tsA,
      'q_001',
      2000
    ));

    // Stale remote cloud document still lists q_001 as an active mistake at t=1000, plus a new mistake q_003 at t=2500
    const remote = {
      mistakes: ['q_001', 'q_002', 'q_003'],
      mistakeTimestamps: {
        q_001: { updatedAt: 1000, removed: false },
        q_002: { updatedAt: 1000, removed: false },
        q_003: { updatedAt: 2500, removed: false },
      },
      userStats: { totalAnswered: 10, totalCorrect: 7, examsCompleted: 1, lastResetAt: 0 },
    };

    const merged = mergeCloudAndLocalProgress(
      {
        mistakes: mistakesA,
        mistakeTimestamps: tsA,
        userStats: { totalAnswered: 12, totalCorrect: 9, examsCompleted: 1, lastResetAt: 0 },
      },
      remote
    );

    // q_001 MUST stay removed (not resurrected!), while q_002 and q_003 remain active
    assert.equal(merged.mistakes.has('q_001'), false);
    assert.equal(merged.mistakes.has('q_002'), true);
    assert.equal(merged.mistakes.has('q_003'), true);
    assert.equal(merged.userStats.totalAnswered, 12);
    assert.equal(merged.userStats.totalCorrect, 9);
  });

  it('propagates userStats.lastResetAt across devices and discards pre-reset mistakes and counters [SYNC-03]', () => {
    const staleRemote = {
      mistakes: ['q_010', 'q_020'],
      mistakeTimestamps: {
        q_010: { updatedAt: 1000, removed: false },
        q_020: { updatedAt: 1500, removed: false },
      },
      userStats: {
        totalAnswered: 150,
        totalCorrect: 120,
        examsCompleted: 5,
        lastResetAt: 0,
        categoryStats: { 'משוב, הערכה ורפלקציה': { correct: 20, total: 25 } },
      },
    };

    // User reset stats locally at t=5000
    const freshlyResetLocal = {
      mistakes: new Set(),
      mistakeTimestamps: {},
      userStats: {
        totalAnswered: 0,
        totalCorrect: 0,
        examsCompleted: 0,
        lastResetAt: 5000,
        categoryStats: {},
      },
    };

    const merged = mergeCloudAndLocalProgress(freshlyResetLocal, staleRemote);
    assert.equal(merged.mistakes.size, 0);
    assert.equal(merged.userStats.totalAnswered, 0);
    assert.equal(merged.userStats.totalCorrect, 0);
    assert.equal(merged.userStats.examsCompleted, 0);
    assert.equal(merged.userStats.lastResetAt, 5000);
  });

  it('removes a locally saved exam when remote brings a newer releasedSavedExams tombstone', () => {
    const slot = {
      id: 'saved_1000',
      sourceName: 'שחזור מבחן 2024',
      title: 'שחזור מבחן 2024',
      questionCount: 100,
      questionIds: ['q1'],
      savedAt: new Date(1000).toISOString(),
      status: 'READY',
    };

    const laptopLocal = {
      mistakes: new Set(),
      mistakeTimestamps: {},
      userStats: { totalAnswered: 0, totalCorrect: 0, examsCompleted: 0, categoryStats: {} },
      savedExams: [slot],
      releasedSavedExams: {},
    };

    const smartphoneRemote = {
      mistakes: [],
      mistakeTimestamps: {},
      userStats: { totalAnswered: 0, totalCorrect: 0, examsCompleted: 0, categoryStats: {} },
      savedExams: [],
      releasedSavedExams: {
        saved_1000: 2000,
        'שחזור מבחן 2024': 2000,
      },
    };

    const merged = mergeCloudAndLocalProgress(laptopLocal, smartphoneRemote);
    assert.equal(merged.savedExams.length, 0);
    assert.equal(merged.releasedSavedExams.saved_1000, 2000);
    assert.equal(merged.releasedSavedExams['שחזור מבחן 2024'], 2000);
  });

  it('keeps a re-saved exam when its savedAt timestamp is newer than a prior tombstone and prefers COMPLETED slots', () => {
    const olderReady = {
      id: 'saved_3000',
      sourceName: 'שחזור מבחן 2024',
      title: 'שחזור מבחן 2024',
      questionCount: 100,
      questionIds: ['q1'],
      savedAt: new Date(3000).toISOString(),
      status: 'READY',
    };
    const completedRemote = {
      ...olderReady,
      status: 'COMPLETED',
      score: 92,
      completedAt: new Date(4000).toISOString(),
    };

    const merged = mergeCloudAndLocalProgress(
      {
        savedExams: [olderReady],
        releasedSavedExams: { 'שחזור מבחן 2024': 2000 },
      },
      {
        savedExams: [completedRemote],
        releasedSavedExams: { 'שחזור מבחן 2024': 1500 },
      }
    );

    assert.equal(merged.savedExams.length, 1);
    assert.equal(merged.savedExams[0].status, 'COMPLETED');
    assert.equal(merged.savedExams[0].score, 92);
    assert.equal(merged.releasedSavedExams['שחזור מבחן 2024'], 2000);
  });

  it('merges userStats.domainStats across devices and clears domainStats on newer lastResetAt [DOMAIN-SYNC-01]', () => {
    const merged = mergeCloudAndLocalProgress(
      {
        userStats: {
          totalAnswered: 10,
          totalCorrect: 7,
          examsCompleted: 1,
          lastResetAt: 0,
          categoryStats: {},
          domainStats: { 'מנהיגות חינוכית': { correct: 5, total: 7 } },
        },
      },
      {
        userStats: {
          totalAnswered: 12,
          totalCorrect: 8,
          examsCompleted: 1,
          lastResetAt: 0,
          categoryStats: {},
          domainStats: {
            'מנהיגות חינוכית': { correct: 4, total: 8 },
            'משוב והערכה': { correct: 4, total: 4 },
          },
        },
      }
    );
    assert.deepEqual(merged.userStats.domainStats['מנהיגות חינוכית'], { correct: 5, total: 8 });
    assert.deepEqual(merged.userStats.domainStats['משוב והערכה'], { correct: 4, total: 4 });

    const clusterMerged = mergeCloudAndLocalProgress(
      {
        userStats: {
          totalAnswered: 5,
          totalCorrect: 4,
          examsCompleted: 1,
          lastResetAt: 0,
          categoryStats: {},
          domainStats: {},
          clusterStats: { D1_C1: { correct: 4, total: 5 } },
        },
      },
      {
        userStats: {
          totalAnswered: 6,
          totalCorrect: 5,
          examsCompleted: 1,
          lastResetAt: 0,
          categoryStats: {},
          domainStats: {},
          clusterStats: {
            D1_C1: { correct: 3, total: 5 },
            D2_C1: { correct: 2, total: 2 },
          },
        },
      }
    );
    assert.deepEqual(clusterMerged.userStats.clusterStats.D1_C1, { correct: 4, total: 5 });
    assert.deepEqual(clusterMerged.userStats.clusterStats.D2_C1, { correct: 2, total: 2 });

    const resetMerged = mergeCloudAndLocalProgress(
      {
        userStats: {
          totalAnswered: 0,
          totalCorrect: 0,
          examsCompleted: 0,
          lastResetAt: 9000,
          categoryStats: {},
          domainStats: {},
          questionAttempts: {},
        },
      },
      {
        userStats: {
          totalAnswered: 12,
          totalCorrect: 8,
          examsCompleted: 1,
          lastResetAt: 1000,
          categoryStats: {},
          domainStats: { 'משוב והערכה': { correct: 4, total: 4 } },
          questionAttempts: { q_001: 4 },
        },
      }
    );
    assert.deepEqual(resetMerged.userStats.domainStats, {});
    assert.deepEqual(resetMerged.userStats.questionAttempts, {});

    const attemptsMerged = mergeCloudAndLocalProgress(
      {
        userStats: {
          totalAnswered: 5,
          totalCorrect: 4,
          examsCompleted: 0,
          lastResetAt: 0,
          categoryStats: {},
          questionAttempts: { q_001: 3, q_002: 1 },
        },
      },
      {
        userStats: {
          totalAnswered: 7,
          totalCorrect: 5,
          examsCompleted: 1,
          lastResetAt: 0,
          categoryStats: {},
          questionAttempts: { q_001: 2, q_002: 4, q_003: 1 },
        },
      }
    );
    assert.deepEqual(attemptsMerged.userStats.questionAttempts, {
      q_001: 3,
      q_002: 4,
      q_003: 1,
    });
  });

  it('backfills questionAttempts safely from pre-v2.8.0 mistakes and mastered mistakeTimestamps without touching reset entries', () => {
    const direct = backfillQuestionAttemptsFromMistakes(
      { q_001: 5 },
      ['q_001', 'q_065', 'q_old_active'],
      {
        q_001: { updatedAt: 6000, removed: true },
        q_065: { updatedAt: 5500, removed: false },
        q_147: { updatedAt: 5600, removed: true },
        q_old_active: { updatedAt: 1000, removed: false },
        q_reset_tombstone: { updatedAt: 5000, removed: true },
      },
      5000
    );

    assert.deepEqual(direct, {
      q_001: 5,
      q_065: 1,
      q_147: 2,
    });
    assert.equal(direct.q_old_active, undefined);
    assert.equal(direct.q_reset_tombstone, undefined);

    const upgradedMerge = mergeCloudAndLocalProgress(
      {
        mistakes: new Set(),
        mistakeTimestamps: {},
        userStats: {
          totalAnswered: 0,
          totalCorrect: 0,
          examsCompleted: 0,
          lastResetAt: 0,
          categoryStats: {},
          questionAttempts: {},
        },
      },
      {
        schemaVersion: 2,
        mistakes: ['q_065'],
        mistakeTimestamps: {
          q_065: { updatedAt: 2000, removed: false },
          q_147: { updatedAt: 3000, removed: true },
          q_mastered: { updatedAt: 3500, removed: true },
        },
        userStats: {
          totalAnswered: 50,
          totalCorrect: 40,
          examsCompleted: 1,
          lastResetAt: 1000,
          categoryStats: { 'אתיקה, חוק ובטיחות המטופל': { correct: 10, total: 12 } },
        },
      }
    );

    assert.equal(upgradedMerge.userStats.totalAnswered, 50);
    assert.deepEqual(upgradedMerge.userStats.questionAttempts, {
      q_065: 1,
      q_147: 2,
      q_mastered: 2,
    });
  });

  it('merges lastCompletedExam by latest completedAt and discards pre-reset exams', () => {
    const olderExam = {
      completedAt: 1000,
      scorePct: 70,
      correctCount: 7,
      totalCount: 10,
      questionIds: ['q_001', 'q_002'],
      userAnswers: { 0: 0 },
      flagged: [1],
    };
    const newerExam = {
      completedAt: 5000,
      scorePct: 90,
      correctCount: 9,
      totalCount: 10,
      questionIds: ['q_003', 'q_004'],
      userAnswers: { 0: 1 },
      flagged: [0],
    };

    const picked = mergeLastCompletedExam(olderExam, newerExam, 0);
    assert.equal(picked?.completedAt, 5000);
    assert.deepEqual(picked?.questionIds, ['q_003', 'q_004']);

    const afterReset = mergeLastCompletedExam(olderExam, newerExam, 6000);
    assert.equal(afterReset, null);

    const integratedMerge = mergeCloudAndLocalProgress(
      {
        lastCompletedExam: newerExam,
        userStats: { totalAnswered: 10, totalCorrect: 9, examsCompleted: 1, lastResetAt: 0 },
      },
      {
        lastCompletedExam: olderExam,
        userStats: { totalAnswered: 10, totalCorrect: 7, examsCompleted: 1, lastResetAt: 0 },
      }
    );
    assert.equal(integratedMerge.lastCompletedExam?.completedAt, 5000);
  });
});
