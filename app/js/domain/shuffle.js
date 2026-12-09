/**
 * Pure Randomization & Option Shuffling Domain (`app/js/domain/shuffle.js`)
 * Implements Fisher-Yates shuffle with injectable RNG for deterministic unit tests (POOL-01, POOL-02).
 */

/**
 * Returns a new shuffled copy of `arr` using Fisher-Yates without mutating `arr`.
 * @template T
 * @param {ReadonlyArray<T>} arr
 * @param {() => number} [rng=Math.random]
 * @returns {T[]}
 */
export function shuffleArray(arr, rng = Math.random) {
  if (!Array.isArray(arr)) return [];
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Shuffles a question's options while tracking the new `correctIndex` and original index order.
 * @param {{ options: string[], correctIndex: number }} question
 * @param {() => number} [rng=Math.random]
 * @returns {{ options: string[], correctIndex: number, order: number[] }}
 */
export function getShuffledQuestionOptions(question, rng = Math.random) {
  const indexedOptions = question.options.map((optText, origIndex) => ({
    origIndex,
    text: optText,
    isCorrect: origIndex === question.correctIndex,
  }));

  const shuffled = shuffleArray(indexedOptions, rng);
  const newCorrectIndex = shuffled.findIndex((item) => item.isCorrect);

  return {
    options: shuffled.map((item) => item.text),
    correctIndex: newCorrectIndex,
    order: shuffled.map((item) => item.origIndex),
  };
}

/**
 * Restores a shuffled option arrangement from a saved `optionOrder` permutation.
 * Falls back cleanly to identity order if `optionOrder` is missing or malformed.
 * @param {{ options: string[], correctIndex: number }} question
 * @param {number[]} [optionOrder]
 * @returns {{ options: string[], correctIndex: number, order: number[] }}
 */
export function restoreShuffledQuestionOptions(question, optionOrder) {
  const rawOptions = Array.isArray(question?.options) ? question.options : [];
  const len = rawOptions.length;
  const fallbackOrder = rawOptions.map((_opt, i) => i);

  if (!Array.isArray(optionOrder) || optionOrder.length !== len) {
    return {
      options: [...rawOptions],
      correctIndex: question?.correctIndex ?? 0,
      order: fallbackOrder,
    };
  }

  const seen = new Set();
  const normalizedOrder = [];
  for (const rawIdx of optionOrder) {
    const idx = Math.floor(Number(rawIdx));
    if (!Number.isInteger(idx) || idx < 0 || idx >= len || seen.has(idx)) {
      return {
        options: [...rawOptions],
        correctIndex: question?.correctIndex ?? 0,
        order: fallbackOrder,
      };
    }
    seen.add(idx);
    normalizedOrder.push(idx);
  }

  return {
    options: normalizedOrder.map((origIdx) => rawOptions[origIdx]),
    correctIndex: normalizedOrder.indexOf(question?.correctIndex ?? 0),
    order: normalizedOrder,
  };
}

/**
 * Returns the sanitized non-negative integer practice count for a question ID.
 * @param {string} questionId
 * @param {Record<string, number>} [questionAttempts={}]
 * @returns {number}
 */
export function getQuestionAttemptCount(questionId, questionAttempts = {}) {
  if (!questionId || !questionAttempts || typeof questionAttempts !== 'object') return 0;
  const val = Math.floor(Number(questionAttempts[questionId]) || 0);
  return val > 0 ? val : 0;
}

/**
 * Normalizes a questionAttempts map so only valid non-empty IDs with positive integer counts are kept.
 * @param {Record<string, number>} [raw={}]
 * @returns {Record<string, number>}
 */
export function normalizeQuestionAttempts(raw = {}) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [qId, count] of Object.entries(raw)) {
    if (!qId) continue;
    const n = Math.floor(Number(count) || 0);
    if (n > 0) out[qId] = n;
  }
  return out;
}

/**
 * Returns a new normalized questionAttempts map with `questionId` incremented by 1.
 * @param {Record<string, number>} [questionAttempts={}]
 * @param {string} questionId
 * @returns {Record<string, number>}
 */
export function incrementQuestionAttempt(questionAttempts = {}, questionId) {
  const next = normalizeQuestionAttempts(questionAttempts);
  if (questionId) {
    next[questionId] = (next[questionId] || 0) + 1;
  }
  return next;
}

/**
 * Orders questions ascending by prior attempt count (0 first, then 1, 2, ...),
 * independently Fisher-Yates shuffling questions within each attempt tier.
 * @template {{ id?: string }} T
 * @param {ReadonlyArray<T>} questions
 * @param {Record<string, number>} [questionAttempts={}]
 * @param {() => number} [rng=Math.random]
 * @returns {T[]}
 */
export function orderQuestionsByAttempts(questions = [], questionAttempts = {}, rng = Math.random) {
  if (!Array.isArray(questions) || questions.length === 0) return [];
  const buckets = new Map();
  for (const q of questions) {
    if (!q) continue;
    const count = getQuestionAttemptCount(q.id, questionAttempts);
    if (!buckets.has(count)) {
      buckets.set(count, []);
    }
    buckets.get(count).push(q);
  }
  const sortedTiers = Array.from(buckets.keys()).sort((a, b) => a - b);
  const result = [];
  for (const tier of sortedTiers) {
    result.push(...shuffleArray(buckets.get(tier), rng));
  }
  return result;
}
