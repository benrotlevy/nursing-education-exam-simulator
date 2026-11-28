import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  reserveExamSlot,
  createSavedExamRun,
  releaseSavedExamSlot,
} from '../../app/js/domain/saved-exams.js';
import { getActiveQuestionPool } from '../../app/js/domain/question-pool.js';
import { loadTestQuestions } from '../helpers/load-test-questions.js';

const allQuestions = await loadTestQuestions();

describe('app/js/domain/saved-exams.js — Saved Exams Quarantine Lifecycle (SAVED-01..SAVED-05)', () => {
  it('reserves up to 3 full exams, quarantines their questions, launches saved runs, and releases slots [SAVED-01..SAVED-05]', () => {
    const src1 = 'מבחן מסכם בהדרכה קלינית 2023 (הדסה/העברית)';
    const src2 = 'שחזור מבחן ממשלתי 2023 (שחזור חליל)';
    const src3 = 'שחזור ממשלתי 2024 (מסומן במרקר צהוב)';
    const src4 = 'מבחן בית קורס הדרכה קלינית (27.10.2024)';

    const n1 = allQuestions.filter((q) => q.source === src1).length;
    const n2 = allQuestions.filter((q) => q.source === src2).length;
    const n3 = allQuestions.filter((q) => q.source === src3).length;
    const total = allQuestions.length;

    let savedExams = [];

    const r1 = reserveExamSlot({
      allQuestions,
      savedExams,
      sourceName: src1,
      idGenerator: () => 'saved_1',
    });
    assert.equal(r1.ok, true);
    savedExams = r1.savedExams;
    assert.equal(getActiveQuestionPool(allQuestions, savedExams).length, total - n1);

    // Duplicate source rejected (SAVED-02)
    const dup = reserveExamSlot({ allQuestions, savedExams, sourceName: src1 });
    assert.equal(dup.ok, false);
    assert.equal(dup.reason, 'DUPLICATE_SOURCE');

    const r2 = reserveExamSlot({
      allQuestions,
      savedExams,
      sourceName: src2,
      idGenerator: () => 'saved_2',
    });
    savedExams = r2.savedExams;
    assert.equal(getActiveQuestionPool(allQuestions, savedExams).length, total - n1 - n2);

    const r3 = reserveExamSlot({
      allQuestions,
      savedExams,
      sourceName: src3,
      idGenerator: () => 'saved_3',
    });
    savedExams = r3.savedExams;
    assert.equal(getActiveQuestionPool(allQuestions, savedExams).length, total - n1 - n2 - n3);

    // 4th exam rejected when 3/3 full (SAVED-02)
    const r4 = reserveExamSlot({ allQuestions, savedExams, sourceName: src4 });
    assert.equal(r4.ok, false);
    assert.equal(r4.reason, 'LIMIT_REACHED');

    // Start saved exam 1 (SAVED-03)
    const run = createSavedExamRun({
      allQuestions,
      savedExams,
      savedExamId: 'saved_1',
    });
    assert.equal(run.ok, true);
    assert.equal(run.exam.isSavedExam, true);
    assert.equal(run.exam.questions.length, n1);

    // Release saved_1 -> its questions return to active pool (SAVED-05)
    const rel1 = releaseSavedExamSlot(savedExams, 'saved_1');
    assert.equal(rel1.removedSlot.questionCount, n1);
    savedExams = rel1.savedExams;
    assert.equal(getActiveQuestionPool(allQuestions, savedExams).length, total - n2 - n3);
  });
});
