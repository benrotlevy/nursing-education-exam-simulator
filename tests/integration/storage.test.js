import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createStorageAdapter } from '../../app/js/core/storage.js';
import { STORAGE_KEYS } from '../../app/js/config.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

const sampleQuestions = [
  { id: 'q_001', question: 'שאלה 1', options: ['א', 'ב', 'ג', 'ד'], correctIndex: 0 },
  { id: 'q_002', question: 'שאלה 2', options: ['א', 'ב', 'ג', 'ד'], correctIndex: 1 },
];

describe('app/js/core/storage.js — Persistence & Corrupt-JSON Resilience (SYNC-01, EXAM-10)', () => {
  it('saves and restores progress under nursing_progress_v2 including mistakes Set and userStats [SYNC-01]', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    const storage = createStorageAdapter({ localStorage, sessionStorage });

    storage.saveProgress({
      mistakes: new Set(['q_001', 'q_002']),
      mistakeTimestamps: { q_001: { addedAt: 1700000000000 } },
      savedExams: [{ id: 'saved_1', sourceName: 'שחזור 2023', questionCount: 100 }],
      userStats: {
        totalAnswered: 20,
        totalCorrect: 16,
        examsCompleted: 2,
        lastResetAt: 1700000005000,
        categoryStats: { 'משוב, הערכה ורפלקציה': { correct: 8, total: 10 } },
        questionAttempts: { q_001: 3, q_002: 1 },
      },
    });

    const loaded = storage.loadProgress();
    assert.equal(loaded.schemaVersion, 2);
    assert.deepStrictEqual(Array.from(loaded.mistakes), ['q_001', 'q_002']);
    assert.equal(loaded.mistakeTimestamps.q_001.addedAt, 1700000000000);
    assert.equal(loaded.savedExams.length, 1);
    assert.equal(loaded.userStats.totalAnswered, 20);
    assert.equal(loaded.userStats.lastResetAt, 1700000005000);
    assert.deepStrictEqual(loaded.userStats.questionAttempts, { q_001: 3, q_002: 1 });
  });

  it('survives corrupt JSON in localStorage and sessionStorage without throwing [SYNC-01]', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    localStorage.setItem(STORAGE_KEYS.PROGRESS, '{corrupt_json:::');
    sessionStorage.setItem(STORAGE_KEYS.EXAM_SESSION, '{not_valid_json');
    sessionStorage.setItem(STORAGE_KEYS.STUDY_SESSION, '<<<invalid>>>');

    const storage = createStorageAdapter({ localStorage, sessionStorage });
    const progress = storage.loadProgress();
    assert.equal(progress.schemaVersion, 2);
    assert.equal(progress.mistakes.size, 0);
    assert.equal(storage.loadExamSession(sampleQuestions), null);
    assert.equal(storage.loadStudySession(sampleQuestions), null);
  });

  it('serializes and restores active exam session including flagged Set and eliminated Sets [EXAM-10]', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    const storage = createStorageAdapter({ localStorage, sessionStorage });

    storage.saveExamSession('ACTIVE', {
      isSavedExam: false,
      timerEnabled: true,
      timerDurationSec: 900,
      timerEndsAt: 1800000900000,
      questions: sampleQuestions,
      currentIndex: 1,
      userAnswers: { 0: 2 },
      flagged: new Set([1]),
      eliminated: { 0: new Set([1, 3]) },
      shuffledOptionsCache: {
        0: { options: ['א', 'ב', 'ג', 'ד'], correctIndex: 0 },
      },
    });

    const restored = storage.loadExamSession(sampleQuestions);
    assert.ok(restored);
    assert.equal(restored.activeExamScreen, 'ACTIVE');
    assert.equal(restored.currentExam.timerEnabled, true);
    assert.equal(restored.currentExam.timerDurationSec, 900);
    assert.equal(restored.currentExam.timerEndsAt, 1800000900000);
    assert.equal(restored.currentExam.currentIndex, 1);
    assert.equal(restored.currentExam.userAnswers[0], 2);
    assert.equal(restored.currentExam.flagged.has(1), true);
    assert.equal(restored.currentExam.eliminated[0].has(1), true);
    assert.equal(restored.currentExam.eliminated[0].has(3), true);
  });

  it('persists and restores study session and active tab', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    const storage = createStorageAdapter({ localStorage, sessionStorage });

    storage.saveStudySession({
      questions: sampleQuestions,
      currentIndex: 1,
      mistakesOnly: true,
      difficultyFilter: 'HARD',
      selectedCategory: 'משוב, הערכה ורפלקציה',
      userAnswers: { 0: 1 },
      eliminated: { 1: new Set([0, 2]) },
      shuffledOptionsCache: {},
    });

    const restoredStudy = storage.loadStudySession(sampleQuestions);
    assert.ok(restoredStudy);
    assert.equal(restoredStudy.currentIndex, 1);
    assert.equal(restoredStudy.mistakesOnly, true);
    assert.equal(restoredStudy.difficultyFilter, 'HARD');
    assert.equal(restoredStudy.selectedCategory, 'משוב, הערכה ורפלקציה');
    assert.equal(restoredStudy.eliminated[1] instanceof Set, true);
    assert.equal(restoredStudy.eliminated[1].has(0), true);
    assert.equal(restoredStudy.eliminated[1].has(2), true);

    storage.saveActiveTab('saved-exams');
    assert.equal(storage.loadActiveTab(), 'saved-exams');
  });

  it('clears all localStorage, sessionStorage, and memory fallback keys on clearAllLocalData()', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    const storage = createStorageAdapter({ localStorage, sessionStorage });

    storage.saveProgress({
      mistakes: new Set(['Q1']),
      savedExams: [{ id: 's1', sourceName: 'Src', questionIds: ['Q1'], savedAt: '2026-11-18' }],
      releasedSavedExams: {},
      lastCompletedExam: {
        completedAt: 1733800000000,
        scorePct: 100,
        correctCount: 1,
        totalCount: 1,
        questionIds: ['Q1'],
        userAnswers: { 0: 0 },
        flagged: [0],
      },
      userStats: { totalAnswered: 5, totalCorrect: 4, examsCompleted: 1, categoryStats: {} },
    });
    assert.equal(storage.loadProgress().lastCompletedExam?.scorePct, 100);
    assert.deepStrictEqual(storage.loadProgress().lastCompletedExam?.flagged, [0]);
    localStorage.setItem('nursing_access_approval_v1', JSON.stringify({ approved: true }));
    localStorage.setItem('nursing_signin_notified_v1', JSON.stringify({ 'a@b.com': true }));
    storage.saveExamSession('ACTIVE', {
      questions: sampleQuestions,
      currentIndex: 0,
      userAnswers: { 0: 1 },
      flagged: new Set(),
      eliminated: {},
      shuffledOptionsCache: {},
    });
    storage.saveStudySession({
      questions: sampleQuestions,
      currentIndex: 0,
      mistakesOnly: false,
      selectedCategory: 'ALL',
      userAnswers: {},
      shuffledOptionsCache: {},
    });
    storage.saveActiveTab('stats');

    storage.clearAllLocalData();

    assert.equal(localStorage.getItem('nursing_progress_v2'), null);
    assert.equal(localStorage.getItem('nursing_access_approval_v1'), null);
    assert.equal(localStorage.getItem('nursing_signin_notified_v1'), null);
    assert.equal(sessionStorage.getItem('nursing_exam_session_v2'), null);
    assert.equal(sessionStorage.getItem('nursing_study_session_v2'), null);
    assert.equal(sessionStorage.getItem('nursing_active_tab_v2'), null);
    assert.equal(storage.fallbackMemoryMap.size, 0);
    assert.equal(storage.loadExamSession(sampleQuestions), null);
    assert.equal(storage.loadStudySession(sampleQuestions), null);
    assert.equal(storage.loadProgress().userStats.totalAnswered, 0);
    assert.equal(storage.loadProgress().lastCompletedExam, null);
  });

  it('preserves pre-v2.8.0 v2 progress payloads without data loss and backfills questionAttempts from mistake history', () => {
    const localStorage = createMemoryStorage();
    const sessionStorage = createMemoryStorage();
    const storage = createStorageAdapter({ localStorage, sessionStorage });

    const preV280Payload = {
      schemaVersion: 2,
      mistakes: ['q_065'],
      mistakeTimestamps: {
        q_065: { updatedAt: 2000, removed: false },
        q_147: { updatedAt: 3000, removed: true },
        q_pre_reset: { updatedAt: 500, removed: false },
      },
      savedExams: [{ id: 'saved_old', sourceName: 'שחזור 2023', questionCount: 100 }],
      userStats: {
        totalAnswered: 85,
        totalCorrect: 70,
        examsCompleted: 2,
        lastResetAt: 1000,
        categoryStats: { 'אתיקה, חוק ובטיחות המטופל': { correct: 15, total: 20 } },
      },
    };
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(preV280Payload));

    const loaded = storage.loadProgress();
    assert.equal(loaded.schemaVersion, 2);
    assert.equal(loaded.userStats.totalAnswered, 85);
    assert.equal(loaded.userStats.totalCorrect, 70);
    assert.equal(loaded.userStats.examsCompleted, 2);
    assert.equal(loaded.savedExams.length, 1);
    assert.equal(loaded.mistakes.has('q_065'), true);
    assert.deepStrictEqual(loaded.userStats.domainStats, {});
    assert.deepStrictEqual(loaded.userStats.clusterStats, {});
    assert.deepStrictEqual(loaded.userStats.questionAttempts, {
      q_065: 1,
      q_147: 2,
    });
  });
});
