import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getQuestionAttemptCount,
  getShuffledQuestionOptions,
  incrementQuestionAttempt,
  normalizeQuestionAttempts,
  orderQuestionsByAttempts,
  shuffleArray,
} from '../../app/js/domain/shuffle.js';
import { loadTestQuestions } from '../helpers/load-test-questions.js';

const questions = await loadTestQuestions();

describe('app/js/domain/shuffle.js — Fisher-Yates & Option Tracking (POOL-01, POOL-02)', () => {
  it('returns a new permutation without mutating the input array and supports injectable RNG [POOL-01]', () => {
    const input = Object.freeze(['א', 'ב', 'ג', 'ד']);
    const zeroRng = () => 0; // Deterministic swap with index 0 each step
    const result = shuffleArray(input, zeroRng);

    assert.notStrictEqual(result, input);
    assert.deepStrictEqual(input, ['א', 'ב', 'ג', 'ד']);
    assert.deepStrictEqual([...result].sort(), [...input].sort());
    assert.deepStrictEqual(shuffleArray(null), []);
  });

  it('tracks correctIndex with 100% accuracy across 1,000 shuffles of real questions [POOL-02]', () => {
    for (let i = 0; i < 1000; i++) {
      const q = questions[i % questions.length];
      const expectedCorrectText = q.options[q.correctIndex];
      const shuffled = getShuffledQuestionOptions(q);

      assert.equal(shuffled.options.length, q.options.length);
      assert.equal(shuffled.options[shuffled.correctIndex], expectedCorrectText);
    }
  });

  it('orders questions strictly ascending by attempt count while shuffling within each tier [ATTEMPTS-01]', () => {
    const items = [{ id: 'q_a' }, { id: 'q_b' }, { id: 'q_c' }, { id: 'q_d' }, { id: 'q_e' }];
    const attempts = normalizeQuestionAttempts({
      q_a: 3,
      q_b: 1,
      q_c: 0,
      q_d: -2,
      bad_null: null,
    });
    assert.deepEqual(attempts, { q_a: 3, q_b: 1 });
    assert.equal(getQuestionAttemptCount('q_a', attempts), 3);
    assert.equal(getQuestionAttemptCount('q_c', attempts), 0);

    const incremented = incrementQuestionAttempt(attempts, 'q_b');
    assert.equal(incremented.q_b, 2);

    const ordered = orderQuestionsByAttempts(items, attempts, () => 0);
    // Tier 0: q_c, q_d, q_e (in shuffled order); Tier 1: q_b; Tier 3: q_a
    assert.deepEqual(new Set(ordered.slice(0, 3).map((q) => q.id)), new Set(['q_c', 'q_d', 'q_e']));
    assert.equal(ordered[3].id, 'q_b');
    assert.equal(ordered[4].id, 'q_a');
    assert.deepEqual(orderQuestionsByAttempts([], attempts), []);
  });
});
