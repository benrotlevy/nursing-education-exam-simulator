/**
 * Question Pool & Quarantine Domain (`app/js/domain/question-pool.js`)
 * Pure filtering, source discovery, and saved-exam quarantine isolation (POOL-03..POOL-05).
 */

import { CLUSTER_FILTER_PREFIX, DOMAIN_FILTER_PREFIX, EXAM_DOMAINS, LIMITS } from '../config.js';

/**
 * Resolves an official exam domain entry by short ID (`D1`..`D5`) or exact Hebrew name.
 * @param {string} domainIdOrName
 * @returns {Object|null}
 */
export function getDomainMeta(domainIdOrName) {
  if (!domainIdOrName || typeof domainIdOrName !== 'string') return null;
  const trimmed = domainIdOrName.trim();
  return EXAM_DOMAINS.find((d) => d.id === trimmed || d.name === trimmed) || null;
}

/**
 * Resolves a domain ID or name to its canonical Hebrew domain name.
 * @param {string} domainIdOrName
 * @returns {string}
 */
export function resolveDomainName(domainIdOrName) {
  return getDomainMeta(domainIdOrName)?.name || '';
}

/**
 * Resolves an official learning-map cluster by cluster ID (e.g., `D1_C1`)
 * or `(domainIdOrName, clusterName)` pair, enriching it with parent domain metadata.
 * @param {string} clusterIdOrDomain
 * @param {string} [clusterName]
 * @returns {Object|null}
 */
export function getClusterMeta(clusterIdOrDomain, clusterName) {
  if (!clusterIdOrDomain || typeof clusterIdOrDomain !== 'string') return null;
  const first = clusterIdOrDomain.trim();

  if (clusterName === undefined) {
    for (const dom of EXAM_DOMAINS) {
      const found = (dom.clusters || []).find((c) => c.id === first);
      if (found) {
        return {
          ...found,
          domainId: dom.id,
          domainName: dom.name,
          domainShortName: dom.shortName,
          domainWeight: dom.weight,
        };
      }
    }
    return null;
  }

  if (!clusterName || typeof clusterName !== 'string') return null;
  const dom = getDomainMeta(first);
  if (!dom) return null;
  const target = clusterName.trim();
  const found = (dom.clusters || []).find((c) => c.name === target || c.id === target);
  if (!found) return null;
  return {
    ...found,
    domainId: dom.id,
    domainName: dom.name,
    domainShortName: dom.shortName,
    domainWeight: dom.weight,
  };
}

/**
 * Parses a unified topic dropdown filter value (`ALL`, `domain:D1`, `cluster:D1_C1`, or legacy category name)
 * into separate `{ domain, cluster, category }` filter fields.
 * @param {string} [filterValue='ALL']
 * @returns {{ domain: string, cluster: string, category: string }}
 */
export function parseTopicFilterValue(filterValue = 'ALL') {
  if (!filterValue || filterValue === 'ALL') {
    return { domain: 'ALL', cluster: 'ALL', category: 'ALL' };
  }
  const str = String(filterValue);
  if (str.startsWith(CLUSTER_FILTER_PREFIX)) {
    const rawCluster = str.slice(CLUSTER_FILTER_PREFIX.length);
    const meta = getClusterMeta(rawCluster);
    if (meta) {
      return { domain: meta.domainName, cluster: meta.name, category: 'ALL' };
    }
  }
  if (str.startsWith(DOMAIN_FILTER_PREFIX)) {
    const rawDomain = str.slice(DOMAIN_FILTER_PREFIX.length);
    const resolved = resolveDomainName(rawDomain);
    if (resolved) {
      return { domain: resolved, cluster: 'ALL', category: 'ALL' };
    }
  }
  return { domain: 'ALL', cluster: 'ALL', category: str };
}

/**
 * Returns a Set of all question IDs currently quarantined inside `savedExams`.
 * @param {Array<{ questionIds?: string[] }>} [savedExams=[]]
 * @returns {Set<string>}
 */
export function getQuarantinedQuestionIdSet(savedExams = []) {
  const set = new Set();
  if (!Array.isArray(savedExams)) return set;
  for (const slot of savedExams) {
    if (slot && Array.isArray(slot.questionIds)) {
      for (const id of slot.questionIds) {
        set.add(id);
      }
    }
  }
  return set;
}

/**
 * Returns the active question pool excluding any quarantined questions from `savedExams`.
 * @param {Array<Object>} allQuestions
 * @param {Array<Object>} [savedExams=[]]
 * @returns {Array<Object>}
 */
export function getActiveQuestionPool(allQuestions = [], savedExams = []) {
  if (!Array.isArray(allQuestions)) return [];
  const quarantined = getQuarantinedQuestionIdSet(savedExams);
  if (quarantined.size === 0) return [...allQuestions];
  return allQuestions.filter((q) => !quarantined.has(q.id));
}

/**
 * Extracts unique non-empty source names from a question list in order of appearance.
 * @param {Array<{ source?: string }>} allQuestions
 * @returns {string[]}
 */
export function extractUniqueSources(allQuestions = []) {
  if (!Array.isArray(allQuestions)) return [];
  const set = new Set();
  for (const q of allQuestions) {
    if (q && q.source) {
      set.add(q.source);
    }
  }
  return Array.from(set);
}

/**
 * Returns full exams (`>= minQuestions`) sorted descending by question count,
 * optionally excluding sources already present in `savedExams`.
 * @param {Array<Object>} allQuestions
 * @param {Array<{ sourceName: string }>} [savedExams=[]]
 * @param {number} [minQuestions=LIMITS.MIN_FULL_EXAM_QUESTIONS]
 * @returns {Array<{ sourceName: string, questionCount: number }>}
 */
export function getAvailableFullExams(
  allQuestions = [],
  savedExams = [],
  minQuestions = LIMITS.MIN_FULL_EXAM_QUESTIONS
) {
  const countsBySource = {};
  if (Array.isArray(allQuestions)) {
    for (const q of allQuestions) {
      if (q && q.source && !q.legacyRescue) {
        countsBySource[q.source] = (countsBySource[q.source] || 0) + 1;
      }
    }
  }

  const alreadySaved = new Set(
    Array.isArray(savedExams) ? savedExams.map((s) => s.sourceName) : []
  );

  return Object.entries(countsBySource)
    .filter(([src, count]) => count >= minQuestions && !alreadySaved.has(src))
    .sort((a, b) => b[1] - a[1])
    .map(([sourceName, questionCount]) => ({ sourceName, questionCount }));
}

/**
 * Reconciles persisted mistakes and savedExams against the currently active catalog IDs.
 * Call ONLY when the full catalog is loaded (never in Demo Mode) so retired legacy IDs
 * never linger as phantom mistake counts or broken saved-exam slots.
 * @param {Object} options
 * @param {Array<{ id: string }>} [options.allQuestions=[]]
 * @param {Set<string>|Array<string>} [options.mistakes=new Set()]
 * @param {Object<string, number>} [options.mistakeTimestamps={}]
 * @param {Array<Object>} [options.savedExams=[]]
 * @returns {{ changed: boolean, mistakes: Set<string>, mistakeTimestamps: Object, savedExams: Array<Object> }}
 */
export function reconcileUserProgressWithCatalog({
  allQuestions = [],
  mistakes = new Set(),
  mistakeTimestamps = {},
  savedExams = [],
} = {}) {
  const validIds = new Set(
    Array.isArray(allQuestions) ? allQuestions.filter((q) => q && q.id).map((q) => q.id) : []
  );

  let changed = false;
  const sourceMistakes = mistakes instanceof Set ? mistakes : new Set(mistakes || []);
  const nextMistakes = new Set();
  for (const id of sourceMistakes) {
    if (validIds.has(id)) {
      nextMistakes.add(id);
    } else {
      changed = true;
    }
  }

  const nextTimestamps = {};
  if (mistakeTimestamps && typeof mistakeTimestamps === 'object') {
    for (const [id, ts] of Object.entries(mistakeTimestamps)) {
      if (validIds.has(id)) {
        nextTimestamps[id] = ts;
      } else {
        changed = true;
      }
    }
  }

  const nextSavedExams = [];
  for (const slot of Array.isArray(savedExams) ? savedExams : []) {
    if (!slot || !Array.isArray(slot.questionIds)) {
      changed = true;
      continue;
    }
    const filteredIds = slot.questionIds.filter((id) => validIds.has(id));
    if (filteredIds.length === 0) {
      changed = true;
      continue;
    }
    if (
      filteredIds.length !== slot.questionIds.length ||
      slot.questionCount !== filteredIds.length
    ) {
      changed = true;
      nextSavedExams.push({
        ...slot,
        questionIds: filteredIds,
        questionCount: filteredIds.length,
      });
    } else {
      nextSavedExams.push(slot);
    }
  }

  return {
    changed,
    mistakes: nextMistakes,
    mistakeTimestamps: nextTimestamps,
    savedExams: nextSavedExams,
  };
}

/**
 * Formats a clean Hebrew display label for how many times a question has been practiced.
 * @param {number} [count=0]
 * @returns {{ count: number, text: string, isUnseen: boolean }}
 */
export function formatQuestionAttemptsBadge(count = 0) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) {
    return { count: 0, text: '🆕 טרם תורגלה', isUnseen: true };
  }
  if (n === 1) {
    return { count: 1, text: '🔁 תורגלה פעם 1', isUnseen: false };
  }
  return { count: n, text: `🔁 תורגלה ${n} פעמים`, isUnseen: false };
}

/**
 * Filters the active (non-quarantined) question pool by source, official domain, category, and mistakesOnly.
 * @param {Object} options
 * @param {Array<Object>} options.allQuestions
 * @param {Array<Object>} [options.savedExams=[]]
 * @param {string} [options.source='ALL']
 * @param {string} [options.category='ALL']
 * @param {string} [options.domain='ALL']
 * @param {boolean} [options.mistakesOnly=false]
 * @param {Set<string>} [options.mistakes=new Set()]
 * @returns {Array<Object>}
 */
export function filterQuestionsPool({
  allQuestions = [],
  savedExams = [],
  source = 'ALL',
  category = 'ALL',
  domain = 'ALL',
  cluster = 'ALL',
  mistakesOnly = false,
  mistakes = new Set(),
  difficulty = 'ALL',
  unseenOnly = false,
  questionAttempts = {},
} = {}) {
  let pool = getActiveQuestionPool(allQuestions, savedExams);

  const parsed = parseTopicFilterValue(category);
  const explicitClusterMeta = cluster && cluster !== 'ALL' ? getClusterMeta(cluster) : null;
  const effectiveDomain =
    domain && domain !== 'ALL'
      ? resolveDomainName(domain) || domain
      : explicitClusterMeta
        ? explicitClusterMeta.domainName
        : parsed.domain;
  const effectiveCluster = explicitClusterMeta
    ? explicitClusterMeta.name
    : cluster && cluster !== 'ALL'
      ? cluster
      : parsed.cluster;
  const effectiveCategory =
    (domain && domain !== 'ALL') || (cluster && cluster !== 'ALL') ? 'ALL' : parsed.category;

  if (source && source !== 'ALL') {
    pool = pool.filter((q) => q.source === source);
  }

  if (effectiveDomain && effectiveDomain !== 'ALL') {
    pool = pool.filter((q) => q.domain === effectiveDomain);
  }

  if (effectiveCluster && effectiveCluster !== 'ALL') {
    pool = pool.filter((q) => q.cluster === effectiveCluster);
  }

  if (effectiveCategory && effectiveCategory !== 'ALL') {
    pool = pool.filter((q) => q.category === effectiveCategory);
  }

  if (mistakesOnly) {
    const mistakeSet = mistakes instanceof Set ? mistakes : new Set(mistakes);
    pool = pool.filter((q) => mistakeSet.has(q.id));
  }

  if (difficulty === 'HARD') {
    pool = pool.filter((q) => q.difficulty === 'hard');
  }

  if (unseenOnly && !mistakesOnly) {
    pool = pool.filter((q) => (Number(questionAttempts?.[q.id]) || 0) === 0);
  }

  return pool;
}
