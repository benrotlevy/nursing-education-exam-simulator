import { normalizeQuestionAttempts } from './shuffle.js';

/**
 * Cloud & Local State Merge Domain (`app/js/domain/sync-merge.js`)
 * Implements deterministic, timestamp-aware conflict resolution for mistakes (`SYNC-02`)
 * and `lastResetAt`-aware statistics merging (`SYNC-03`).
 */

/**
 * Normalizes and validates a compact `lastCompletedExam` snapshot so both
 * `localStorage` and Cloud Firestore adhere strictly to schema bounds (`firestore.rules`).
 * @param {any} raw
 * @returns {Object|null}
 */
export function normalizeLastCompletedExam(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!Array.isArray(raw.questionIds) || raw.questionIds.length === 0) return null;

  const questionIds = raw.questionIds
    .slice(0, 200)
    .map((id) => (typeof id === 'string' ? id : String(id || '').trim()))
    .filter(Boolean);
  if (questionIds.length === 0) return null;

  const totalCount = questionIds.length;
  const completedAt = Math.max(0, Math.floor(Number(raw.completedAt) || 0));
  const scorePct = Math.min(100, Math.max(0, Math.round(Number(raw.scorePct) || 0)));
  const correctCount = Math.min(totalCount, Math.max(0, Math.floor(Number(raw.correctCount) || 0)));

  const userAnswers = {};
  if (raw.userAnswers && typeof raw.userAnswers === 'object' && !Array.isArray(raw.userAnswers)) {
    for (const [k, v] of Object.entries(raw.userAnswers)) {
      const qIdx = Math.floor(Number(k));
      const ans = Math.floor(Number(v));
      if (
        Number.isInteger(qIdx) &&
        qIdx >= 0 &&
        qIdx < totalCount &&
        Number.isInteger(ans) &&
        ans >= 0
      ) {
        userAnswers[String(qIdx)] = ans;
      }
    }
  }

  const flaggedSet = new Set();
  if (Array.isArray(raw.flagged) || raw.flagged instanceof Set) {
    for (const rawIdx of raw.flagged) {
      const idx = Math.floor(Number(rawIdx));
      if (Number.isInteger(idx) && idx >= 0 && idx < totalCount) {
        flaggedSet.add(idx);
      }
    }
  }
  const flagged = Array.from(flaggedSet).sort((a, b) => a - b);

  const optionOrders = {};
  if (
    raw.optionOrders &&
    typeof raw.optionOrders === 'object' &&
    !Array.isArray(raw.optionOrders)
  ) {
    for (const [k, arr] of Object.entries(raw.optionOrders)) {
      const qIdx = Math.floor(Number(k));
      if (Number.isInteger(qIdx) && qIdx >= 0 && qIdx < totalCount && Array.isArray(arr)) {
        optionOrders[String(qIdx)] = arr.map((n) => Math.floor(Number(n) || 0));
      }
    }
  }

  return {
    completedAt,
    isBlueprint: Boolean(raw.isBlueprint),
    isSavedExam: Boolean(raw.isSavedExam),
    savedExamId:
      typeof raw.savedExamId === 'string' && raw.savedExamId ? raw.savedExamId.slice(0, 128) : null,
    savedExamTitle:
      typeof raw.savedExamTitle === 'string' && raw.savedExamTitle
        ? raw.savedExamTitle.slice(0, 250)
        : null,
    scorePct,
    correctCount,
    totalCount,
    questionIds,
    userAnswers,
    flagged,
    optionOrders,
  };
}

/**
 * Merges local and remote `lastCompletedExam` snapshots by latest `completedAt`,
 * discarding any exam completed on or before `effectiveResetAt`.
 * @param {Object|null} localExam
 * @param {Object|null} remoteExam
 * @param {number} [effectiveResetAt=0]
 * @returns {Object|null}
 */
export function mergeLastCompletedExam(localExam, remoteExam, effectiveResetAt = 0) {
  const cutoff = Number(effectiveResetAt) || 0;
  const localNorm = normalizeLastCompletedExam(localExam);
  const remoteNorm = normalizeLastCompletedExam(remoteExam);

  const validLocal =
    localNorm && !(cutoff > 0 && localNorm.completedAt > 0 && localNorm.completedAt <= cutoff)
      ? localNorm
      : null;
  const validRemote =
    remoteNorm && !(cutoff > 0 && remoteNorm.completedAt > 0 && remoteNorm.completedAt <= cutoff)
      ? remoteNorm
      : null;

  if (validLocal && validRemote) {
    return validRemote.completedAt >= validLocal.completedAt ? validRemote : validLocal;
  }
  return validRemote || validLocal || null;
}

/**
 * Records a mistake addition with a monotonic timestamp so cloud sync can resolve additions vs removals.
 * @param {Set<string>} mistakes
 * @param {Record<string, { updatedAt: number, removed?: boolean }>} mistakeTimestamps
 * @param {string} questionId
 * @param {number} [now=Date.now()]
 */
export function recordMistakeAddition(
  mistakes,
  mistakeTimestamps = {},
  questionId,
  now = Date.now()
) {
  const nextMistakes = new Set(mistakes);
  nextMistakes.add(questionId);
  const nextTimestamps = {
    ...mistakeTimestamps,
    [questionId]: { updatedAt: now, removed: false },
  };
  return { mistakes: nextMistakes, mistakeTimestamps: nextTimestamps };
}

/**
 * Records a mistake removal with a monotonic tombstone timestamp (`removed: true`)
 * so that an answered mistake is never resurrected by a stale cloud document (SYNC-02).
 * @param {Set<string>} mistakes
 * @param {Record<string, { updatedAt: number, removed?: boolean }>} mistakeTimestamps
 * @param {string} questionId
 * @param {number} [now=Date.now()]
 */
export function recordMistakeRemoval(
  mistakes,
  mistakeTimestamps = {},
  questionId,
  now = Date.now()
) {
  const nextMistakes = new Set(mistakes);
  nextMistakes.delete(questionId);
  const nextTimestamps = {
    ...mistakeTimestamps,
    [questionId]: { updatedAt: now, removed: true },
  };
  return { mistakes: nextMistakes, mistakeTimestamps: nextTimestamps };
}

/**
 * Safely infers minimum per-question attempt floors from existing `mistakes` and `mistakeTimestamps`
 * so users upgrading from pre-v2.8.0 catalogs retain history of questions they previously missed
 * or mastered (`removed: true`), strictly excluding pre-reset entries and reset tombstones.
 *
 * @param {Record<string, number>} questionAttempts
 * @param {Set<string>|string[]} mistakes
 * @param {Record<string, { updatedAt?: number, addedAt?: number, removed?: boolean }>} mistakeTimestamps
 * @param {number} [lastResetAt=0]
 * @returns {Record<string, number>}
 */
export function backfillQuestionAttemptsFromMistakes(
  questionAttempts = {},
  mistakes = [],
  mistakeTimestamps = {},
  lastResetAt = 0
) {
  const result = normalizeQuestionAttempts(questionAttempts);
  const resetCutoff = Number(lastResetAt) || 0;
  const timestamps =
    mistakeTimestamps && typeof mistakeTimestamps === 'object' ? mistakeTimestamps : {};
  const activeSet =
    mistakes instanceof Set ? mistakes : new Set(Array.isArray(mistakes) ? mistakes : []);

  for (const qId of activeSet) {
    if (typeof qId !== 'string' || !qId) continue;
    const meta = timestamps[qId];
    const ts = meta && typeof meta === 'object' ? Number(meta.updatedAt ?? meta.addedAt) || 0 : 0;
    if (resetCutoff > 0 && ts > 0 && ts <= resetCutoff) continue;
    result[qId] = Math.max(result[qId] || 0, 1);
  }

  for (const [qId, entry] of Object.entries(timestamps)) {
    if (typeof qId !== 'string' || !qId || !entry || typeof entry !== 'object') continue;
    const ts = Number(entry.updatedAt ?? entry.addedAt) || 0;
    if (resetCutoff > 0 && ts <= resetCutoff) continue;
    const inferredFloor = entry.removed ? 2 : 1;
    result[qId] = Math.max(result[qId] || 0, inferredFloor);
  }

  return result;
}

/**
 * Normalizes a Mistakes representation (Set/Array + optional timestamps map) into a
 * unified map `{ [qId]: { updatedAt: number, removed: boolean } }`.
 */
function normalizeMistakeMeta(mistakes, mistakeTimestamps = {}, defaultTimestamp = 1) {
  const map = {};
  if (mistakeTimestamps && typeof mistakeTimestamps === 'object') {
    for (const [qId, entry] of Object.entries(mistakeTimestamps)) {
      if (entry && typeof entry === 'object') {
        map[qId] = {
          updatedAt: Number(entry.updatedAt ?? entry.addedAt) || defaultTimestamp,
          removed: Boolean(entry.removed),
        };
      }
    }
  }

  const activeSet =
    mistakes instanceof Set ? mistakes : new Set(Array.isArray(mistakes) ? mistakes : []);
  for (const qId of activeSet) {
    if (!map[qId]) {
      map[qId] = { updatedAt: defaultTimestamp, removed: false };
    }
  }

  return map;
}

/**
 * Merges local and remote `releasedSavedExams` tombstone maps using monotonic max timestamps
 * and caps the retained entries so cloud documents stay bounded.
 */
function mergeReleasedTombstones(localReleased, remoteReleased, maxEntries = 200) {
  const localMap = localReleased && typeof localReleased === 'object' ? localReleased : {};
  const remoteMap = remoteReleased && typeof remoteReleased === 'object' ? remoteReleased : {};

  const merged = {};
  for (const key of new Set([...Object.keys(localMap), ...Object.keys(remoteMap)])) {
    if (!key) continue;
    const ts = Math.max(Number(localMap[key]) || 0, Number(remoteMap[key]) || 0);
    if (ts > 0) {
      merged[key] = ts;
    }
  }

  const keys = Object.keys(merged);
  if (keys.length <= maxEntries) return merged;

  keys.sort((a, b) => merged[b] - merged[a]);
  const pruned = {};
  for (const key of keys.slice(0, maxEntries)) {
    pruned[key] = merged[key];
  }
  return pruned;
}

/**
 * Returns true if a saved exam slot has not been superseded by a release tombstone.
 */
function isSavedSlotActive(slot, releasedMap) {
  if (!slot) return false;
  const idTs = slot.id ? Number(releasedMap[slot.id]) || 0 : 0;
  const sourceTs = slot.sourceName ? Number(releasedMap[slot.sourceName]) || 0 : 0;
  const releasedTimestamp = Math.max(idTs, sourceTs);
  if (!releasedTimestamp) return true;
  const slotSavedAt = slot.savedAt ? new Date(slot.savedAt).getTime() : 0;
  return slotSavedAt > releasedTimestamp;
}

/**
 * Resolves two active saved exam slots sharing an ID or sourceName (e.g. READY vs COMPLETED).
 */
function pickPreferredSavedSlot(localSlot, remoteSlot) {
  const localCompleted = localSlot.status === 'COMPLETED';
  const remoteCompleted = remoteSlot.status === 'COMPLETED';
  if (remoteCompleted !== localCompleted) {
    return remoteCompleted ? remoteSlot : localSlot;
  }
  const localTime = new Date(
    (localCompleted ? localSlot.completedAt : null) || localSlot.savedAt || 0
  ).getTime();
  const remoteTime = new Date(
    (remoteCompleted ? remoteSlot.completedAt : null) || remoteSlot.savedAt || 0
  ).getTime();
  return remoteTime > localTime ? remoteSlot : localSlot;
}

/**
 * Merges local and remote progress deterministically:
 * 1. If one side has a newer `userStats.lastResetAt` than the other side's `updatedAt` / `lastResetAt`,
 *    earlier pre-reset counters and pre-reset mistakes from the stale side are discarded (SYNC-03).
 * 2. Per-question mistake additions/removals are resolved by highest `updatedAt` timestamp (SYNC-02).
 */
export function mergeCloudAndLocalProgress(local = {}, remote = {}) {
  const localStats = local.userStats || {};
  const remoteStats = remote.userStats || {};

  const localResetAt = Number(localStats.lastResetAt) || 0;
  const remoteResetAt = Number(remoteStats.lastResetAt) || 0;
  const effectiveResetAt = Math.max(localResetAt, remoteResetAt);

  // Merge mistake metadata per question ID by latest updatedAt
  const localMeta = normalizeMistakeMeta(local.mistakes, local.mistakeTimestamps, 1);
  const remoteMeta = normalizeMistakeMeta(remote.mistakes, remote.mistakeTimestamps, 1);

  const allQuestionIds = new Set([...Object.keys(localMeta), ...Object.keys(remoteMeta)]);
  const mergedTimestamps = {};
  const mergedMistakes = new Set();

  for (const qId of allQuestionIds) {
    const lEntry = localMeta[qId];
    const rEntry = remoteMeta[qId];

    let winner;
    if (lEntry && rEntry) {
      winner = rEntry.updatedAt > lEntry.updatedAt ? rEntry : lEntry;
    } else {
      winner = lEntry || rEntry;
    }

    // If a global reset happened after this mistake was last touched, mark it removed
    if (effectiveResetAt > 0 && winner.updatedAt < effectiveResetAt) {
      mergedTimestamps[qId] = { updatedAt: effectiveResetAt, removed: true };
      continue;
    }

    mergedTimestamps[qId] = { ...winner };
    if (!winner.removed) {
      mergedMistakes.add(qId);
    }
  }

  // Merge userStats respecting lastResetAt
  let mergedStats;
  if (localResetAt > remoteResetAt) {
    mergedStats = {
      totalAnswered: Number(localStats.totalAnswered) || 0,
      totalCorrect: Number(localStats.totalCorrect) || 0,
      examsCompleted: Number(localStats.examsCompleted) || 0,
      lastResetAt: localResetAt,
      categoryStats: { ...(localStats.categoryStats || {}) },
      domainStats: { ...(localStats.domainStats || {}) },
      clusterStats: { ...(localStats.clusterStats || {}) },
      questionAttempts: normalizeQuestionAttempts(localStats.questionAttempts),
    };
  } else if (remoteResetAt > localResetAt) {
    mergedStats = {
      totalAnswered: Number(remoteStats.totalAnswered) || 0,
      totalCorrect: Number(remoteStats.totalCorrect) || 0,
      examsCompleted: Number(remoteStats.examsCompleted) || 0,
      lastResetAt: remoteResetAt,
      categoryStats: { ...(remoteStats.categoryStats || {}) },
      domainStats: { ...(remoteStats.domainStats || {}) },
      clusterStats: { ...(remoteStats.clusterStats || {}) },
      questionAttempts: normalizeQuestionAttempts(remoteStats.questionAttempts),
    };
  } else {
    const mergedCategoryStats = {};
    const allCats = new Set([
      ...Object.keys(localStats.categoryStats || {}),
      ...Object.keys(remoteStats.categoryStats || {}),
    ]);
    for (const cat of allCats) {
      const lCat = localStats.categoryStats?.[cat] || { correct: 0, total: 0 };
      const rCat = remoteStats.categoryStats?.[cat] || { correct: 0, total: 0 };
      mergedCategoryStats[cat] = {
        total: Math.max(Number(lCat.total) || 0, Number(rCat.total) || 0),
        correct: Math.max(Number(lCat.correct) || 0, Number(rCat.correct) || 0),
      };
    }

    const mergedDomainStats = {};
    const allDomains = new Set([
      ...Object.keys(localStats.domainStats || {}),
      ...Object.keys(remoteStats.domainStats || {}),
    ]);
    for (const dom of allDomains) {
      const lDom = localStats.domainStats?.[dom] || { correct: 0, total: 0 };
      const rDom = remoteStats.domainStats?.[dom] || { correct: 0, total: 0 };
      mergedDomainStats[dom] = {
        total: Math.max(Number(lDom.total) || 0, Number(rDom.total) || 0),
        correct: Math.max(Number(lDom.correct) || 0, Number(rDom.correct) || 0),
      };
    }

    const mergedClusterStats = {};
    const allClusters = new Set([
      ...Object.keys(localStats.clusterStats || {}),
      ...Object.keys(remoteStats.clusterStats || {}),
    ]);
    for (const clId of allClusters) {
      const lCl = localStats.clusterStats?.[clId] || { correct: 0, total: 0 };
      const rCl = remoteStats.clusterStats?.[clId] || { correct: 0, total: 0 };
      mergedClusterStats[clId] = {
        total: Math.max(Number(lCl.total) || 0, Number(rCl.total) || 0),
        correct: Math.max(Number(lCl.correct) || 0, Number(rCl.correct) || 0),
      };
    }

    const localAttempts = normalizeQuestionAttempts(localStats.questionAttempts);
    const remoteAttempts = normalizeQuestionAttempts(remoteStats.questionAttempts);
    const mergedQuestionAttempts = {};
    for (const qId of new Set([...Object.keys(localAttempts), ...Object.keys(remoteAttempts)])) {
      const val = Math.max(localAttempts[qId] || 0, remoteAttempts[qId] || 0);
      if (val > 0) mergedQuestionAttempts[qId] = val;
    }

    mergedStats = {
      totalAnswered: Math.max(
        Number(localStats.totalAnswered) || 0,
        Number(remoteStats.totalAnswered) || 0
      ),
      totalCorrect: Math.max(
        Number(localStats.totalCorrect) || 0,
        Number(remoteStats.totalCorrect) || 0
      ),
      examsCompleted: Math.max(
        Number(localStats.examsCompleted) || 0,
        Number(remoteStats.examsCompleted) || 0
      ),
      lastResetAt: effectiveResetAt,
      categoryStats: mergedCategoryStats,
      domainStats: mergedDomainStats,
      clusterStats: mergedClusterStats,
      questionAttempts: mergedQuestionAttempts,
    };
  }

  mergedStats.questionAttempts = backfillQuestionAttemptsFromMistakes(
    mergedStats.questionAttempts,
    mergedMistakes,
    mergedTimestamps,
    mergedStats.lastResetAt
  );

  // Reconcile savedExams respecting merged cross-device releasedSavedExams tombstones
  const localSaved = Array.isArray(local.savedExams) ? local.savedExams : [];
  const remoteSaved = Array.isArray(remote.savedExams) ? remote.savedExams : [];
  const releasedMap = mergeReleasedTombstones(local.releasedSavedExams, remote.releasedSavedExams);

  // Filter BOTH local and remote slots so deletions on another device remove local copies too
  const activeLocalSaved = localSaved.filter((slot) => isSavedSlotActive(slot, releasedMap));
  const activeRemoteSaved = remoteSaved.filter((slot) => isSavedSlotActive(slot, releasedMap));

  // Combine active local and remote saved exams without duplicates (matched by id or sourceName)
  const combinedSaved = [...activeLocalSaved];
  for (const rSlot of activeRemoteSaved) {
    const matchIdx = combinedSaved.findIndex(
      (lSlot) =>
        lSlot.id === rSlot.id || (lSlot.sourceName && lSlot.sourceName === rSlot.sourceName)
    );
    if (matchIdx === -1) {
      combinedSaved.push(rSlot);
    } else {
      combinedSaved[matchIdx] = pickPreferredSavedSlot(combinedSaved[matchIdx], rSlot);
    }
  }

  const savedExams = combinedSaved.slice(0, 3);
  const lastCompletedExam = mergeLastCompletedExam(
    local.lastCompletedExam,
    remote.lastCompletedExam,
    effectiveResetAt
  );

  return {
    mistakes: mergedMistakes,
    mistakeTimestamps: mergedTimestamps,
    userStats: mergedStats,
    savedExams,
    releasedSavedExams: releasedMap,
    lastCompletedExam,
  };
}
