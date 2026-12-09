import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EXAM_DOMAINS } from '../../app/js/config.js';
import {
  allocateBlueprintCounts,
  buildCompletedExamSnapshot,
  computeExamTimerDurationSec,
  formatExamCountdown,
  getExamTimerUrgency,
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
} from '../../app/js/domain/exam-session.js';
import { loadTestQuestions } from '../helpers/load-test-questions.js';

const allQuestions = await loadTestQuestions();

describe('app/js/domain/exam-session.js — Exam Lifecycle & Grading (EXAM-01..EXAM-09)', () => {
  it('samples the requested count (10/25/50/100/MISTAKES_ONLY) and rejects empty mistakes pool [EXAM-01, EXAM-02]', () => {
    const emptyMistakesResult = createExamSession({
      allQuestions,
      mistakes: new Set(),
      countChoice: 'MISTAKES_ONLY',
    });
    assert.equal(emptyMistakesResult.ok, false);
    assert.equal(emptyMistakesResult.reason, 'EMPTY_MISTAKES');

    const res25 = createExamSession({
      allQuestions,
      countChoice: '25',
    });
    assert.equal(res25.ok, true);
    assert.equal(res25.exam.questions.length, 25);
  });

  it('handles option selection, distractor elimination, flagging, and bounded navigation [EXAM-03..EXAM-06]', () => {
    const { exam: initial } = createExamSession({ allQuestions, countChoice: '10' });
    let exam = ensureExamQuestionShuffle(initial, 0);

    // Eliminate option 1, then select option 1 -> clears elimination
    exam = toggleEliminateOption(exam, 1);
    assert.equal(exam.eliminated[0].has(1), true);

    exam = selectExamAnswer(exam, 1);
    assert.equal(exam.eliminated[0].has(1), false);
    assert.equal(exam.userAnswers[0], 1);

    // Eliminate option 1 while selected -> clears selection
    exam = toggleEliminateOption(exam, 1);
    assert.equal(exam.eliminated[0].has(1), true);
    assert.equal(exam.userAnswers[0], undefined);

    // Flag question 0
    exam = toggleFlagQuestion(exam, 0);
    assert.equal(exam.flagged.has(0), true);
    exam = toggleFlagQuestion(exam, 0);
    assert.equal(exam.flagged.has(0), false);

    // Navigate
    exam = navigateExamQuestion(exam, 5);
    assert.equal(exam.currentIndex, 5);
    exam = navigateExamQuestion(exam, 999);
    assert.equal(exam.currentIndex, 9);
    assert.equal(countUnansweredQuestions(exam), 10);
  });

  it('grades exam session, updates userStats & mistakes with timestamps, and creates retry-wrong exam [EXAM-07, EXAM-09]', () => {
    const sample = allQuestions.slice(0, 4);
    let exam = {
      isSavedExam: true,
      savedExamId: 'saved_1',
      questions: sample,
      currentIndex: 0,
      userAnswers: {},
      flagged: new Set(),
      eliminated: {},
      shuffledOptionsCache: {},
    };

    exam = ensureExamQuestionShuffle(exam, 0);
    exam = ensureExamQuestionShuffle(exam, 1);
    // Answer Q0 correctly, Q1 wrongly, leave Q2 and Q3 unanswered (unvisited!)
    const q0Correct = exam.shuffledOptionsCache[0].correctIndex;
    const q1Wrong = (exam.shuffledOptionsCache[1].correctIndex + 1) % 4;
    exam = selectExamAnswer(exam, q0Correct, 0);
    exam = selectExamAnswer(exam, q1Wrong, 1);

    const initialMistakes = new Set([sample[0].id]);
    const savedExams = [{ id: 'saved_1', status: 'READY', score: null }];

    const graded = gradeExamSession({
      exam,
      userStats: { totalAnswered: 0, totalCorrect: 0, examsCompleted: 0, categoryStats: {} },
      mistakes: initialMistakes,
      mistakeTimestamps: {},
      savedExams,
      now: 1700000000000,
    });

    assert.equal(graded.correctCount, 1);
    assert.equal(graded.wrongCount, 3);
    assert.equal(graded.scorePct, 25);
    assert.equal(graded.userStats.totalAnswered, 4);
    assert.equal(graded.userStats.totalCorrect, 1);
    assert.equal(graded.userStats.examsCompleted, 1);
    assert.equal(graded.userStats.questionAttempts[sample[0].id], 1);
    assert.equal(graded.userStats.questionAttempts[sample[1].id], 1);
    assert.equal(graded.userStats.questionAttempts[sample[2].id], undefined);
    assert.equal(graded.userStats.questionAttempts[sample[3].id], undefined);

    // Q0 was answered right -> removed from mistakes! Q1, Q2, Q3 added to mistakes!
    assert.equal(graded.mistakes.has(sample[0].id), false);
    assert.equal(graded.mistakeTimestamps[sample[0].id].removed, true);
    assert.equal(graded.mistakes.has(sample[1].id), true);
    assert.equal(graded.mistakes.has(sample[2].id), true);
    assert.equal(graded.savedExams[0].status, 'COMPLETED');
    assert.equal(graded.savedExams[0].score, 25);

    const retry = createRetryWrongExamSession(graded.exam);
    assert.equal(retry.ok, true);
    assert.equal(retry.exam.questions.length, 3);
  });

  it('allocates proportional 40/22/20/9/9 blueprint counts and samples exact official exam distribution [BLUEPRINT-01]', () => {
    assert.deepEqual(
      allocateBlueprintCounts(100, EXAM_DOMAINS).map((d) => d.targetCount),
      [40, 22, 20, 9, 9]
    );
    assert.deepEqual(
      allocateBlueprintCounts(50, EXAM_DOMAINS).map((d) => d.targetCount),
      [20, 11, 10, 5, 4]
    );
    assert.deepEqual(
      allocateBlueprintCounts(25, EXAM_DOMAINS).map((d) => d.targetCount),
      [10, 6, 5, 2, 2]
    );
    assert.deepEqual(
      allocateBlueprintCounts(10, EXAM_DOMAINS).map((d) => d.targetCount),
      [4, 2, 2, 1, 1]
    );

    const blueprintRes = createExamSession({
      allQuestions,
      countChoice: 'BLUEPRINT_100',
    });
    assert.equal(blueprintRes.ok, true);
    assert.equal(blueprintRes.exam.isBlueprint, true);
    assert.equal(blueprintRes.exam.questions.length, 100);
    assert.equal(blueprintRes.exam.blueprintMeta.hasShortfall, false);

    const domainCounts = {};
    for (const q of blueprintRes.exam.questions) {
      domainCounts[q.domain] = (domainCounts[q.domain] || 0) + 1;
    }
    assert.equal(domainCounts[EXAM_DOMAINS[0].name], 40);
    assert.equal(domainCounts[EXAM_DOMAINS[1].name], 22);
    assert.equal(domainCounts[EXAM_DOMAINS[2].name], 20);
    assert.equal(domainCounts[EXAM_DOMAINS[3].name], 9);
    assert.equal(domainCounts[EXAM_DOMAINS[4].name], 9);

    // Filter by official domain and verify domainStats tracking on grade
    const d2Res = createExamSession({
      allQuestions,
      category: 'domain:D2',
      countChoice: '10',
    });
    assert.equal(d2Res.ok, true);
    assert.ok(d2Res.exam.questions.every((q) => q.domain === EXAM_DOMAINS[1].name));

    let activeExam = ensureExamQuestionShuffle(d2Res.exam, 0);
    activeExam = selectExamAnswer(activeExam, activeExam.shuffledOptionsCache[0].correctIndex, 0);
    const graded = gradeExamSession({
      exam: activeExam,
      userStats: {
        totalAnswered: 0,
        totalCorrect: 0,
        examsCompleted: 0,
        categoryStats: {},
        domainStats: {},
      },
    });
    assert.equal(graded.userStats.domainStats[EXAM_DOMAINS[1].name].total, 10);
    assert.equal(graded.userStats.domainStats[EXAM_DOMAINS[1].name].correct, 1);
    assert.equal(graded.examDomainBreakdown.length, 1);
    assert.equal(graded.examDomainBreakdown[0].domainId, 'D2');

    // Filter by sub-cluster and verify clusterStats tracking
    const clRes = createExamSession({
      allQuestions,
      category: 'cluster:D1_C2',
      countChoice: '10',
    });
    assert.equal(clRes.ok, true);
    assert.ok(clRes.exam.questions.every((q) => q.cluster === 'שיטות הוראה ולמידה'));
    let activeCl = ensureExamQuestionShuffle(clRes.exam, 0);
    activeCl = selectExamAnswer(activeCl, activeCl.shuffledOptionsCache[0].correctIndex, 0);
    const gradedCl = gradeExamSession({
      exam: activeCl,
      userStats: {
        totalAnswered: 0,
        totalCorrect: 0,
        examsCompleted: 0,
        categoryStats: {},
        domainStats: {},
        clusterStats: {},
      },
    });
    assert.equal(gradedCl.userStats.clusterStats.D1_C2.total, 10);
    assert.equal(gradedCl.userStats.clusterStats.D1_C2.correct, 1);
  });

  it('redistributes shortfall cleanly in blueprint mode when a domain has fewer questions than its target [BLUEPRINT-02]', () => {
    const partialPool = allQuestions.filter((q) => q.domain !== EXAM_DOMAINS[4].name).slice(0, 120);
    const res = createExamSession({
      allQuestions: partialPool,
      countChoice: 'BLUEPRINT_100',
    });
    assert.equal(res.ok, true);
    assert.equal(res.exam.questions.length, 100);
    assert.equal(res.exam.blueprintMeta.hasShortfall, true);
  });

  it('prioritizes unanswered questions before repeated ones in regular and blueprint exams [ATTEMPTS-EXAM-01]', () => {
    const d1Pool = allQuestions.filter((q) => q.domain === EXAM_DOMAINS[0].name);
    const unseenTarget = d1Pool.slice(0, 5);
    const seenAttempts = {};
    for (const q of d1Pool.slice(5)) {
      seenAttempts[q.id] = 3;
    }

    const regularRes = createExamSession({
      allQuestions: d1Pool,
      category: 'domain:D1',
      countChoice: '5',
      questionAttempts: seenAttempts,
    });
    assert.equal(regularRes.ok, true);
    assert.deepEqual(
      new Set(regularRes.exam.questions.map((q) => q.id)),
      new Set(unseenTarget.map((q) => q.id))
    );

    const bpRes = createExamSession({
      allQuestions,
      countChoice: 'BLUEPRINT_100',
      questionAttempts: seenAttempts,
    });
    assert.equal(bpRes.ok, true);
    const selectedIds = new Set(bpRes.exam.questions.map((q) => q.id));
    for (const q of unseenTarget) {
      assert.equal(selectedIds.has(q.id), true, `Expected unseen D1 item ${q.id} in Blueprint`);
    }
  });

  it('computes optional Ministry of Health exam timer durations, countdown formatting, and urgency tiers', () => {
    assert.equal(computeExamTimerDurationSec(10, 'NONE'), 0);
    assert.equal(computeExamTimerDurationSec(10, 'MOH_PACE'), 900);
    assert.equal(computeExamTimerDurationSec(100, 'MOH_PACE'), 9000);

    assert.equal(formatExamCountdown(900), '15:00');
    assert.equal(formatExamCountdown(9000), '2:30:00');
    assert.equal(formatExamCountdown(-5), '00:00');

    assert.equal(getExamTimerUrgency(900), 'normal');
    assert.equal(getExamTimerUrgency(600), 'warning');
    assert.equal(getExamTimerUrgency(300), 'critical');

    const untimed = createExamSession({ allQuestions, countChoice: '10', timerMode: 'NONE' });
    assert.equal(untimed.exam.timerEnabled, false);
    assert.equal(untimed.exam.timerDurationSec, 0);
    assert.equal(untimed.exam.timerEndsAt, null);

    const timed = createExamSession({
      allQuestions,
      countChoice: '10',
      timerMode: 'MOH_PACE',
      now: 1000000,
    });
    assert.equal(timed.exam.timerEnabled, true);
    assert.equal(timed.exam.timerDurationSec, 900);
    assert.equal(timed.exam.timerEndsAt, 1000000 + 900 * 1000);
  });

  it('filters exams to hard difficulty only and guards empty filtered hard pools', () => {
    const hardRes = createExamSession({
      allQuestions,
      countChoice: '25',
      difficulty: 'HARD',
    });
    assert.equal(hardRes.ok, true);
    assert.equal(hardRes.exam.questions.length, 25);
    assert.equal(
      hardRes.exam.questions.every((q) => q.difficulty === 'hard'),
      true
    );

    const emptyHardRes = createExamSession({
      allQuestions: allQuestions.filter((q) => q.difficulty !== 'hard'),
      countChoice: '10',
      difficulty: 'HARD',
    });
    assert.equal(emptyHardRes.ok, false);
    assert.equal(emptyHardRes.reason, 'EMPTY_POOL');
    assert.match(emptyHardRes.message, /שאלות אתגר/);
  });

  it('supports unseenOnly mode while keeping savedExams quarantined and MISTAKES_ONLY intact', () => {
    const sampleSubset = allQuestions.slice(0, 15);
    const saved = [
      {
        id: 'saved_q_zone',
        sourceName: 'Saved',
        questionIds: [sampleSubset[0].id, sampleSubset[1].id],
      },
    ];
    const attempts = {};
    sampleSubset.slice(2, 10).forEach((q) => {
      attempts[q.id] = 2;
    });

    const unseenRes = createExamSession({
      allQuestions: sampleSubset,
      savedExams: saved,
      countChoice: '10',
      unseenOnly: true,
      questionAttempts: attempts,
    });
    assert.equal(unseenRes.ok, true);
    assert.equal(unseenRes.exam.questions.length, 5);
    assert.equal(unseenRes.requestedCount, 10);
    assert.equal(unseenRes.unseenSelectedCount, 5);
    for (const q of unseenRes.exam.questions) {
      assert.equal(attempts[q.id] || 0, 0);
      assert.notEqual(q.id, sampleSubset[0].id);
      assert.notEqual(q.id, sampleSubset[1].id);
    }

    const allSeenAttempts = {};
    sampleSubset.forEach((q) => {
      allSeenAttempts[q.id] = 1;
    });
    const emptyUnseen = createExamSession({
      allQuestions: sampleSubset,
      savedExams: saved,
      countChoice: '10',
      unseenOnly: true,
      questionAttempts: allSeenAttempts,
    });
    assert.equal(emptyUnseen.ok, false);
    assert.equal(emptyUnseen.reason, 'EMPTY_POOL');

    const mistakesOverride = createExamSession({
      allQuestions: sampleSubset,
      mistakes: new Set([sampleSubset[2].id]),
      countChoice: 'MISTAKES_ONLY',
      unseenOnly: true,
      questionAttempts: allSeenAttempts,
    });
    assert.equal(mistakesOverride.ok, true);
    assert.equal(mistakesOverride.exam.questions.length, 1);
  });

  it('builds and hydrates lastCompletedExam snapshots with exact optionOrders and flagged indices', () => {
    let seeded = 17;
    const rng = () => {
      seeded = (seeded * 16807) % 2147483647;
      return (seeded - 1) / 2147483646;
    };

    const startRes = createExamSession({
      allQuestions,
      countChoice: '10',
      rng,
    });
    assert.equal(startRes.ok, true);

    let exam = ensureExamQuestionShuffle(startRes.exam, 0, rng);
    exam = ensureExamQuestionShuffle(exam, 1, rng);
    const chosenOpt0 = exam.shuffledOptionsCache[0].correctIndex;
    const wrongOpt1 = (exam.shuffledOptionsCache[1].correctIndex + 1) % 4;
    exam = selectExamAnswer(exam, chosenOpt0, 0);
    exam = selectExamAnswer(exam, wrongOpt1, 1);
    exam = toggleFlagQuestion(exam, 0);
    exam = toggleFlagQuestion(exam, 4);

    const graded = gradeExamSession({
      exam,
      userStats: { totalAnswered: 0, totalCorrect: 0, examsCompleted: 0, categoryStats: {} },
      now: 1733800123456,
      rng,
    });
    const snapshot = buildCompletedExamSnapshot(graded.exam, graded, 1733800123456);
    assert.ok(snapshot);
    assert.equal(snapshot.completedAt, 1733800123456);
    assert.equal(snapshot.totalCount, 10);
    assert.deepEqual(snapshot.flagged, [0, 4]);
    assert.deepEqual(snapshot.optionOrders['0'], graded.exam.shuffledOptionsCache[0].order);

    const hydrated = hydrateCompletedExamSnapshot(snapshot, allQuestions);
    assert.equal(hydrated.ok, true);
    assert.equal(hydrated.total, 10);
    assert.equal(hydrated.scorePct, graded.scorePct);
    assert.equal(hydrated.correctCount, graded.correctCount);
    assert.equal(hydrated.exam.flagged.has(0), true);
    assert.equal(hydrated.exam.flagged.has(4), true);
    assert.equal(hydrated.exam.userAnswers[0], chosenOpt0);
    assert.deepEqual(
      hydrated.exam.shuffledOptionsCache[0].options,
      graded.exam.shuffledOptionsCache[0].options
    );
    assert.equal(
      hydrated.exam.shuffledOptionsCache[0].correctIndex,
      graded.exam.shuffledOptionsCache[0].correctIndex
    );

    const demoOnlyHydrate = hydrateCompletedExamSnapshot(
      {
        completedAt: 1000,
        scorePct: 100,
        correctCount: 1,
        totalCount: 1,
        questionIds: ['q_999999_only_full'],
        userAnswers: { 0: 0 },
        flagged: [],
      },
      allQuestions.slice(0, 5)
    );
    assert.equal(demoOnlyHydrate.ok, false);
    assert.match(demoOnlyHydrate.message, /הדגמה/);
  });
});
