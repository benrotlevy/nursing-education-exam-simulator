import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { renderStatsView } from '../../app/js/features/stats/stats-view.js';

describe('app/js/features/stats/stats-view.js — Statistics Dashboard DOM Rendering (STATS-01, STATS-02)', () => {
  it('renders accuracy metrics, 6 category progress bars, and readiness insight banner [STATS-01, STATS-02]', () => {
    const window = new Window();
    const document = window.document;
    document.body.innerHTML = `
      <div id="statAccuracyVal"></div>
      <div id="statTotalAnswered"></div>
      <div id="statMistakesActive"></div>
      <div id="statExamsCompleted"></div>
      <div id="categoryStatsBars"></div>
      <h4 id="statsInsightTitle"></h4>
      <p id="statsInsightDesc"></p>
    `;

    const vm = renderStatsView({
      document,
      userStats: {
        totalAnswered: 20,
        totalCorrect: 15,
        examsCompleted: 2,
        categoryStats: {
          'משוב, הערכה ורפלקציה': { correct: 2, total: 5 },
          'אתיקה, חוק ובטיחות המטופל': { correct: 13, total: 15 },
        },
      },
      mistakes: new Set(['q_001', 'q_002', 'q_003']),
      allQuestions: [],
    });

    assert.equal(document.getElementById('statAccuracyVal').textContent, '75%');
    assert.equal(document.getElementById('statTotalAnswered').textContent, '20');
    assert.equal(document.getElementById('statMistakesActive').textContent, '3');
    assert.equal(document.getElementById('statExamsCompleted').textContent, '2');

    const bars = document.querySelectorAll('#categoryStatsBars .cat-bar-item');
    assert.equal(bars.length, 6);
    assert.equal(vm.accuracyPct, 75);
    assert.ok(document.getElementById('statsInsightDesc').textContent.includes('40%'));
  });

  it('renders 5 official weighted domain bars and weighted predicted exam score [DOMAIN-STATS-DOM]', () => {
    const window = new Window();
    const document = window.document;
    document.body.innerHTML = `
      <div id="statPredictedScore"></div>
      <div id="statPredictedCoverage"></div>
      <div id="statAccuracyVal"></div>
      <div id="statTotalAnswered"></div>
      <div id="statMistakesActive"></div>
      <div id="statExamsCompleted"></div>
      <div id="domainStatsBars"></div>
      <div id="categoryStatsBars"></div>
      <h4 id="statsInsightTitle"></h4>
      <p id="statsInsightDesc"></p>
    `;

    renderStatsView({
      document,
      userStats: {
        totalAnswered: 12,
        totalCorrect: 10,
        examsCompleted: 1,
        categoryStats: {},
        domainStats: {
          'מודלים, גישות ושיטות הוראה והדרכה': { correct: 8, total: 10 },
          'משוב והערכה': { correct: 2, total: 2 },
        },
      },
      allQuestions: [],
    });

    assert.equal(document.getElementById('statPredictedScore').textContent, '84%');
    assert.match(document.getElementById('statPredictedCoverage').textContent, /2 מתוך 5 תחומים/);
    const domainRows = document.querySelectorAll('#domainStatsBars .domain-bar-item');
    assert.equal(domainRows.length, 5);
    assert.ok(domainRows[0].textContent.includes('40%'));
  });

  it('renders active-pool counts, quarantined saved count, and legacy untracked note only when applicable', () => {
    const window = new Window();
    const document = window.document;
    document.body.innerHTML = `
      <div id="statPredictedScore"></div>
      <div id="statPredictedCoverage"></div>
      <div id="statAccuracyVal"></div>
      <div id="statTotalAnswered"></div>
      <div id="statMistakesActive"></div>
      <div id="statExamsCompleted"></div>
      <div id="domainStatsBars"></div>
      <div id="categoryStatsBars"></div>
      <h4 id="statsInsightTitle"></h4>
      <p id="statsInsightDesc"></p>
    `;

    const d1Name = 'מודלים, גישות ושיטות הוראה והדרכה';
    const d2Name = 'מנהיגות חינוכית';
    renderStatsView({
      document,
      allQuestions: [
        { id: 'q1', domain: d1Name },
        { id: 'q2', domain: d1Name },
        { id: 'q3', domain: d1Name },
        { id: 'q4', domain: d2Name },
      ],
      savedExams: [{ id: 's1', questionIds: ['q3'] }],
      userStats: {
        totalAnswered: 14,
        totalCorrect: 11,
        examsCompleted: 1,
        categoryStats: {},
        domainStats: {
          [d1Name]: { correct: 9, total: 12 },
          [d2Name]: { correct: 2, total: 2 },
        },
        questionAttempts: { q1: 1, q4: 2 },
      },
    });

    const d1Row = document.querySelector('#domainStatsBars .domain-bar-item[data-domain-id="D1"]');
    const d2Row = document.querySelector('#domainStatsBars .domain-bar-item[data-domain-id="D2"]');

    assert.ok(d1Row.textContent.includes('2 שאלות לתרגול'));
    assert.ok(d1Row.textContent.includes('+1 שמורות במבחן'));
    assert.ok(d1Row.textContent.includes('דיוק מצטבר: 9/12 תשובות'));
    assert.ok(d1Row.querySelector('.stats-legacy-note'), 'Expected legacy note on D1');

    assert.equal(
      d2Row.querySelector('.stats-legacy-note'),
      null,
      'Must omit legacy note when trackedAttemptsSum >= total'
    );
  });
});
