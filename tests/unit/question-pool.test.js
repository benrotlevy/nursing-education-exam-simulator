import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getQuarantinedQuestionIdSet,
  getActiveQuestionPool,
  extractUniqueSources,
  getAvailableFullExams,
  filterQuestionsPool,
  reconcileUserProgressWithCatalog,
} from '../../app/js/domain/question-pool.js';
import { loadTestQuestions } from '../helpers/load-test-questions.js';

const allQuestions = await loadTestQuestions();

describe('app/js/domain/question-pool.js — Quarantine Isolation & Pool Filtering (POOL-03..POOL-05)', () => {
  it('excludes quarantined saved-exam question IDs from active pool with zero leaks [POOL-03]', () => {
    const exam1Src = 'שחזור מבחן ממשלתי 2023 (שחזור חליל)';
    const exam1Qs = allQuestions.filter((q) => q.source === exam1Src);
    assert.ok(exam1Qs.length >= 20);

    const savedExams = [
      { id: 'saved_1', sourceName: exam1Src, questionIds: exam1Qs.map((q) => q.id) },
    ];

    const qSet = getQuarantinedQuestionIdSet(savedExams);
    assert.equal(qSet.size, exam1Qs.length);

    const activePool = getActiveQuestionPool(allQuestions, savedExams);
    assert.equal(activePool.length, allQuestions.length - exam1Qs.length);
    assert.equal(
      activePool.some((q) => q.source === exam1Src),
      false
    );
  });

  it('filters active pool by source, category, and mistakesOnly accurately [POOL-04]', () => {
    const targetCategory = 'משוב, הערכה ורפלקציה';
    const catPool = filterQuestionsPool({
      allQuestions,
      category: targetCategory,
    });
    assert.ok(catPool.length > 0);
    assert.equal(
      catPool.every((q) => q.category === targetCategory),
      true
    );

    const mistakes = new Set([catPool[0].id, catPool[1].id]);
    const mistakePool = filterQuestionsPool({
      allQuestions,
      category: targetCategory,
      mistakesOnly: true,
      mistakes,
    });
    assert.equal(mistakePool.length, 2);

    const hardPool = filterQuestionsPool({
      allQuestions,
      difficulty: 'HARD',
    });
    assert.equal(hardPool.length, 60);
    assert.equal(
      hardPool.every((q) => q.difficulty === 'hard'),
      true
    );
  });

  it('discovers unique sources and returns available full exams (>=20 questions) excluding already saved [POOL-05]', () => {
    const sources = extractUniqueSources(allQuestions);
    assert.ok(sources.length > 5);

    const availableAll = getAvailableFullExams(allQuestions, []);
    assert.ok(availableAll.length > 0);
    assert.equal(
      availableAll.every((e) => e.questionCount >= 20),
      true
    );

    const firstSource = availableAll[0].sourceName;
    const availableAfterSave = getAvailableFullExams(allQuestions, [{ sourceName: firstSource }]);
    assert.equal(
      availableAfterSave.some((e) => e.sourceName === firstSource),
      false
    );
  });

  it('excludes legacyRescue questions from Saved Exams full-exam discovery', () => {
    const rescueOnlyMock = Array.from({ length: 25 }, (_, i) => ({
      id: `q_res_${i}`,
      source: 'מבחן עבר 2018',
      legacyRescue: true,
    }));
    const modernMock = Array.from({ length: 20 }, (_, i) => ({
      id: `q_mod_${i}`,
      source: 'מבחן עדכני 2024',
    }));
    const available = getAvailableFullExams([...rescueOnlyMock, ...modernMock], []);
    assert.deepEqual(available, [{ sourceName: 'מבחן עדכני 2024', questionCount: 20 }]);
  });

  it('reconciles mistakes and savedExams against active catalog IDs while dropping retired legacy IDs', () => {
    const activeCatalog = [{ id: 'q_700' }, { id: 'q_701' }, { id: 'q_800' }];
    const res = reconcileUserProgressWithCatalog({
      allQuestions: activeCatalog,
      mistakes: new Set(['q_001', 'q_700']),
      mistakeTimestamps: { q_001: 100, q_700: 200 },
      savedExams: [
        { id: 's_legacy', sourceName: 'old', questionCount: 2, questionIds: ['q_001', 'q_002'] },
        { id: 's_mixed', sourceName: 'mixed', questionCount: 2, questionIds: ['q_701', 'q_999'] },
        { id: 's_clean', sourceName: 'clean', questionCount: 1, questionIds: ['q_800'] },
      ],
    });
    assert.equal(res.changed, true);
    assert.deepEqual([...res.mistakes], ['q_700']);
    assert.deepEqual(res.mistakeTimestamps, { q_700: 200 });
    assert.deepEqual(res.savedExams, [
      { id: 's_mixed', sourceName: 'mixed', questionCount: 1, questionIds: ['q_701'] },
      { id: 's_clean', sourceName: 'clean', questionCount: 1, questionIds: ['q_800'] },
    ]);
  });
});
