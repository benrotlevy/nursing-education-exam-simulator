import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOTAL_CATALOG_QUESTIONS } from '../../app/js/config.js';
import {
  VALID_CATEGORIES,
  VALID_CLUSTERS_BY_DOMAIN,
  VALID_DOMAINS,
  normalizeOrigExplanation,
  stripLiteratureLine,
} from '../../tools/build-questions.js';
import {
  buildDeterministicFixtureQuestions,
  loadTestQuestions,
} from '../helpers/load-test-questions.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../..');

const sourcePath = path.join(repoRoot, 'data-pipeline', 'source', 'clean_questions.json');
const runtimePath = path.join(repoRoot, 'app', 'data', 'questions.json');
const demoPath = path.join(repoRoot, 'app', 'data', 'questions-demo.json');
const encryptedPath = path.join(repoRoot, 'app', 'data', 'questions.enc.json');

const hasLocalPlaintextCatalogs =
  process.env.FORCE_CI_FIXTURE !== '1' &&
  fs.existsSync(sourcePath) &&
  fs.existsSync(runtimePath);
const sourceQuestions = hasLocalPlaintextCatalogs
  ? JSON.parse(fs.readFileSync(sourcePath, 'utf8'))
  : null;
const runtimePayload = hasLocalPlaintextCatalogs
  ? JSON.parse(fs.readFileSync(runtimePath, 'utf8'))
  : null;
const runtimeQuestions = runtimePayload ? runtimePayload.questions : await loadTestQuestions();
const demoPayload = JSON.parse(fs.readFileSync(demoPath, 'utf8'));
const encryptedEnvelope = JSON.parse(fs.readFileSync(encryptedPath, 'utf8'));

function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseExplanationComponents(detailedText) {
  if (!detailedText) return { rationale: '', distractors: [] };
  let rationale = '';
  let distractorRaw = '';
  const ratMatch = detailedText.match(
    /•?\s*הרציונל[^\n:]*:\s*([\s\S]*?)(?=•?\s*ניתוח המסיחים|•?\s*(מקור|עיגון) בספרות|$)/
  );
  if (ratMatch) rationale = ratMatch[1].trim();
  const distMatch = detailedText.match(
    /•?\s*ניתוח המסיחים[^\n:]*:\s*([\s\S]*?)(?=•?\s*(מקור|עיגון) בספרות|$)/
  );
  if (distMatch) distractorRaw = distMatch[1].trim();

  if (!rationale && !distractorRaw) {
    const clean = detailedText
      .replace(/•?\s*(מקור בספרות|עיגון בספרות|סילבוס)[^\n]*/gi, '')
      .trim();
    return { rationale: clean, distractors: [] };
  }

  let distractors = [];
  if (distractorRaw) {
    if (distractorRaw.includes('\n-') || distractorRaw.startsWith('-')) {
      distractors = distractorRaw
        .split(/\n?-\s+/)
        .map((d) => d.trim())
        .filter((d) => d.length > 1);
    } else if (distractorRaw.includes(';')) {
      distractors = distractorRaw
        .split(';')
        .map((d) => d.trim())
        .filter((d) => d.length > 1);
    } else if (distractorRaw.includes('. ') || distractorRaw.includes('.\n')) {
      distractors = distractorRaw
        .split(/(?<=\.)\s+/)
        .map((d) => d.trim())
        .filter((d) => d.length > 1);
    } else {
      distractors = [distractorRaw];
    }
  }
  return { rationale, distractors };
}

function renderExplanationHTML(q) {
  const shortText =
    q.shortExplanation ||
    (q.aiExplanation ? q.aiExplanation.split('\n')[0] : q.explanation) ||
    'התשובה המסומנת היא התשובה הנכונה.';
  const detailedText = q.detailedExplanation || q.aiExplanation || q.explanation || '';
  const origText =
    q.originalExplanation &&
    q.originalExplanation.trim() &&
    !q.originalExplanation.startsWith('התשובה הנכונה היא:')
      ? q.originalExplanation.trim()
      : null;

  let html = '<div class="expl-sections-container">';

  html += `
        <div class="expl-short-card">
          <div class="expl-short-badge">💡 בשורה אחת:</div>
          <div class="expl-short-text">${escapeHTML(shortText)}</div>
        </div>
      `;

  if (detailedText && detailedText.trim() !== shortText.trim()) {
    const parsed = parseExplanationComponents(detailedText);

    let contentHtml = '';
    if (parsed.rationale) {
      contentHtml += `
            <div class="expl-rationale-block">
              <div class="expl-block-header">🎯 הרציונל הקליני / פדגוגי:</div>
              <div class="expl-block-text">${escapeHTML(parsed.rationale).replace(/\n/g, '<br>')}</div>
            </div>
          `;
    }

    if (parsed.distractors && parsed.distractors.length > 0) {
      const itemsHtml = parsed.distractors
        .map(
          (d) => `
            <div class="expl-distractor-item">
              <span class="expl-distractor-icon">✕</span>
              <span class="expl-distractor-text">${escapeHTML(d)}</span>
            </div>
          `
        )
        .join('');

      contentHtml += `
            <div class="expl-distractors-block">
              <div class="expl-distractors-header">🔍 ניתוח המסיחים השגויים (מדוע שאר האפשרויות שגויות):</div>
              <div class="expl-distractor-list">
                ${itemsHtml}
              </div>
            </div>
          `;
    }

    if (!contentHtml) {
      const fallbackClean = escapeHTML(detailedText)
        .replace(/•?\s*(מקור בספרות|עיגון בספרות)[^\n]*/gi, '')
        .replace(/\n/g, '<br>');
      contentHtml = `<div class="expl-block-text">${fallbackClean}</div>`;
    }

    html += `
          <details class="expl-details-accordion">
            <summary class="expl-accordion-summary">
              <span class="summary-left">
                <span>📖</span>
                <span>הסבר פדגוגי מפורט וניתוח מסיחים</span>
              </span>
              <span class="summary-arrow">▼</span>
            </summary>
            <div class="expl-details-content">
              ${contentHtml}
            </div>
          </details>
        `;
  }

  if (origText) {
    html += `
          <div class="expl-original-tag">
            <span class="expl-pill pill-orig">🏷️ הערת שחזור מקורית:</span>
            <span>${escapeHTML(origText)}</span>
          </div>
        `;
  }

  html += '</div>';
  return html;
}

describe('Step 5 Data Integrity & Schema Verification (DATA-01..DATA-05)', () => {
  it('Check 1: Demo & encrypted catalog integrity plus 1-to-1 source equivalence when local plaintext exists', () => {
    assert.equal(demoPayload.demo, true);
    assert.equal(demoPayload.totalCatalogQuestions, TOTAL_CATALOG_QUESTIONS);
    assert.equal(demoPayload.totalQuestions, 10);
    assert.equal(demoPayload.questions.length, 10);

    assert.equal(encryptedEnvelope.version, 1);
    assert.equal(encryptedEnvelope.alg, 'AES-256-GCM');
    assert.equal(encryptedEnvelope.totalQuestions, TOTAL_CATALOG_QUESTIONS);
    assert.ok(typeof encryptedEnvelope.iv === 'string' && encryptedEnvelope.iv.length >= 16);
    assert.ok(
      typeof encryptedEnvelope.ciphertext === 'string' && encryptedEnvelope.ciphertext.length > 1000
    );

    assert.equal(runtimeQuestions.length, TOTAL_CATALOG_QUESTIONS);

    if (!hasLocalPlaintextCatalogs) {
      return;
    }

    assert.equal(runtimePayload.schemaVersion, 2);
    assert.equal(runtimePayload.totalQuestions, TOTAL_CATALOG_QUESTIONS);
    assert.equal(sourceQuestions.length, 1182);

    for (const q of sourceQuestions) {
      assert.ok(
        q.syllabusStatus === 'active' || q.syllabusStatus === 'legacy',
        `Expected valid syllabusStatus on ${q.id}, got ${q.syllabusStatus}`
      );
    }

    const activeSourceQuestions = sourceQuestions.filter((q) => q.syllabusStatus !== 'legacy');
    assert.equal(activeSourceQuestions.length, TOTAL_CATALOG_QUESTIONS);

    for (let i = 0; i < activeSourceQuestions.length; i++) {
      const src = activeSourceQuestions[i];
      const dst = runtimeQuestions[i];

      assert.strictEqual(dst.id, src.id, `ID mismatch at index ${i}`);
      assert.strictEqual(dst.source, src.source.trim(), `Source mismatch on ${src.id}`);
      assert.strictEqual(dst.category, src.category, `Category mismatch on ${src.id}`);
      assert.strictEqual(dst.domain, src.domain, `Domain mismatch on ${src.id}`);
      assert.strictEqual(dst.cluster, src.cluster, `Cluster mismatch on ${src.id}`);
      assert.strictEqual(dst.question, src.question.trim(), `Question stem mismatch on ${src.id}`);
      assert.deepStrictEqual(
        dst.options,
        src.options.map((o) => o.trim()),
        `Options mismatch on ${src.id}`
      );
      assert.strictEqual(dst.correctIndex, src.correctIndex, `correctIndex mismatch on ${src.id}`);
      assert.strictEqual(
        dst.options[dst.correctIndex],
        src.options[src.correctIndex].trim(),
        `Correct answer text mismatch on ${src.id}`
      );
      assert.strictEqual(dst.verified, Boolean(src.verified), `verified mismatch on ${src.id}`);
      assert.strictEqual(
        dst.shortExplanation,
        src.shortExplanation.trim(),
        `shortExplanation mismatch on ${src.id}`
      );
      assert.strictEqual(
        dst.detailedExplanation,
        stripLiteratureLine(src.detailedExplanation),
        `detailedExplanation mismatch on ${src.id}`
      );
      assert.strictEqual(
        dst.originalExplanation,
        normalizeOrigExplanation(src.originalExplanation),
        `originalExplanation mismatch on ${src.id}`
      );
    }
  });

  it('Check 2: Proof that only 100% duplicate fields were removed from runtime JSON', () => {
    if (hasLocalPlaintextCatalogs) {
      for (const src of sourceQuestions) {
        assert.ok(
          typeof src.shortExplanation === 'string' && src.shortExplanation.trim().length > 0,
          `Missing shortExplanation on ${src.id}`
        );
        assert.ok(
          typeof src.detailedExplanation === 'string' && src.detailedExplanation.trim().length > 0,
          `Missing detailedExplanation on ${src.id}`
        );
        assert.strictEqual(
          src.aiExplanation,
          src.detailedExplanation,
          `aiExplanation is not identical to detailedExplanation on ${src.id}`
        );
      }
    }

    for (const dst of [...runtimeQuestions, ...demoPayload.questions]) {
      assert.strictEqual('aiExplanation' in dst, false, `aiExplanation leaked on ${dst.id}`);
      assert.strictEqual('explanation' in dst, false, `explanation leaked on ${dst.id}`);
    }
  });

  it('Check 3: Byte-for-byte UI rendered output equivalence (renderExplanationHTML) across all active questions', () => {
    if (!hasLocalPlaintextCatalogs) {
      for (const q of [...runtimeQuestions, ...demoPayload.questions]) {
        const html = renderExplanationHTML(q);
        assert.ok(html.includes('expl-short-card'), `Missing expl-short-card on ${q.id}`);
      }
      return;
    }

    const activeSourceQuestions = sourceQuestions.filter((q) => q.syllabusStatus !== 'legacy');
    for (let i = 0; i < activeSourceQuestions.length; i++) {
      const srcHtml = renderExplanationHTML(activeSourceQuestions[i]);
      const dstHtml = renderExplanationHTML(runtimeQuestions[i]);
      assert.strictEqual(
        dstHtml,
        srcHtml,
        `Rendered explanation HTML differs on question ${activeSourceQuestions[i].id}`
      );
    }
  });

  function assertCatalogInvariants(questions, label) {
    const validCategories = new Set(VALID_CATEGORIES);
    const validDomains = new Set(VALID_DOMAINS);
    const domainCounts = Object.fromEntries(VALID_DOMAINS.map((d) => [d, 0]));
    const clusterCounts = {};
    const seenIds = new Set();
    const obsoleteRe =
      /אבירם|קירקפטריק|סימפסון|תקשורת מקרבת|הגישה המוטיבציונית|148\/2018|148\/18/;
    let prevNum = 0;

    questions.forEach((q) => {
      assert.match(q.id, /^q_\d{3,4}$/, `[${label}] Invalid ID format: ${q.id}`);
      const num = Number(q.id.slice(2));
      assert.ok(num > prevNum, `[${label}] IDs not in ascending order at ${q.id} (prev ${prevNum})`);
      prevNum = num;
      assert.strictEqual(seenIds.has(q.id), false, `[${label}] Duplicate ID: ${q.id}`);
      seenIds.add(q.id);

      assert.ok(
        validCategories.has(q.category),
        `[${label}] Invalid category on ${q.id}: ${q.category}`
      );
      assert.ok(validDomains.has(q.domain), `[${label}] Invalid domain on ${q.id}: ${q.domain}`);
      assert.ok(
        VALID_CLUSTERS_BY_DOMAIN[q.domain]?.has(q.cluster),
        `[${label}] Invalid cluster "${q.cluster}" for domain "${q.domain}" on ${q.id}`
      );
      domainCounts[q.domain] += 1;
      const clusterKey = `${q.domain}::${q.cluster}`;
      clusterCounts[clusterKey] = (clusterCounts[clusterKey] || 0) + 1;
      assert.ok(
        Array.isArray(q.options) && q.options.length >= 3 && q.options.length <= 4,
        `[${label}] Options count out of range on ${q.id}`
      );
      const uniqueOptions = new Set(q.options);
      assert.strictEqual(
        uniqueOptions.size,
        q.options.length,
        `[${label}] Duplicate option text inside ${q.id}`
      );

      assert.ok(
        Number.isInteger(q.correctIndex) &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.options.length,
        `[${label}] Invalid correctIndex on ${q.id}`
      );

      assert.strictEqual(
        obsoleteRe.test(`${q.question} ${q.options.join(' ')}`),
        false,
        `[${label}] Obsolete-syllabus term found in active question ${q.id}`
      );

      assert.ok(
        q.detailedExplanation.includes('הרציונל'),
        `[${label}] Missing pedagogical rationale header on ${q.id}`
      );
      assert.ok(
        q.detailedExplanation.includes('ניתוח המסיחים'),
        `[${label}] Missing distractor breakdown header on ${q.id}`
      );
      assert.strictEqual(
        /•\s*(מקור בספרות|עיגון בספרות)/.test(q.detailedExplanation),
        false,
        `[${label}] Unstripped literature source line on ${q.id}`
      );
      assert.strictEqual(
        /(?:^|[^\u0590-\u05FF])אפשרות\s*(?:[1-4]|[א-ד](?![\u0590-\u05FF]))/.test(
          q.detailedExplanation
        ),
        false,
        `[${label}] Hardcoded option number reference found in explanation of ${q.id}`
      );
      assert.ok(
        q.difficulty === undefined || q.difficulty === 'hard',
        `[${label}] Invalid difficulty on ${q.id}: ${q.difficulty}`
      );
    });

    const hardQuestions = questions.filter((q) => q.difficulty === 'hard');
    assert.ok(
      hardQuestions.length >= 60,
      `[${label}] Expected >= 60 hard questions, found ${hardQuestions.length}`
    );
    if (label === 'runtimeCatalog') {
      assert.equal(hardQuestions.length, 60, '[runtimeCatalog] Expected exact 60 hard questions');
      const hardDomainTargets = [24, 13, 12, 6, 5];
      VALID_DOMAINS.forEach((dom, i) => {
        const count = hardQuestions.filter((q) => q.domain === dom).length;
        assert.equal(
          count,
          hardDomainTargets[i],
          `[runtimeCatalog] Hard question count mismatch for "${dom}": got ${count}, expected ${hardDomainTargets[i]}`
        );
      });
      if (hasLocalPlaintextCatalogs) {
        for (const hq of hardQuestions) {
          const { distractors } = parseExplanationComponents(hq.detailedExplanation);
          assert.equal(
            distractors.length,
            3,
            `[runtimeCatalog] Expected 3 parsed distractor bullets on hard question ${hq.id}, got ${distractors.length}`
          );
          const wrongOpts = hq.options.filter((_, idx) => idx !== hq.correctIndex);
          wrongOpts.forEach((optText, k) => {
            const match = distractors[k].match(/^"(.+?)"\s*:/);
            assert.ok(
              match,
              `[runtimeCatalog] Hard question ${hq.id} distractor bullet ${k} must start with quoted option prefix`
            );
            const prefixCore = match[1].endsWith('...') ? match[1].slice(0, -3) : match[1];
            assert.ok(
              optText.startsWith(prefixCore),
              `[runtimeCatalog] Hard question ${hq.id} distractor bullet ${k} prefix does not match option verbatim`
            );
          });
        }
      }
    }

    // Ensure sufficient pool depth in every official domain for a full 40/22/20/9/9 exam
    const blueprintMins = [40, 22, 20, 9, 9];
    VALID_DOMAINS.forEach((dom, i) => {
      assert.ok(
        domainCounts[dom] >= blueprintMins[i],
        `[${label}] Domain "${dom}" has ${domainCounts[dom]} items, below blueprint quota ${blueprintMins[i]}`
      );
    });

    // Ensure every single one of the 19 official syllabus clusters has >= 10 active questions
    for (const dom of VALID_DOMAINS) {
      for (const cl of VALID_CLUSTERS_BY_DOMAIN[dom] || []) {
        const count = clusterCounts[`${dom}::${cl}`] || 0;
        assert.ok(
          count >= 10,
          `[${label}] Cluster "${dom} :: ${cl}" has only ${count} active items (minimum required: 10)`
        );
      }
    }

    // Psychometric length-bias guard: correct option must not systematically be the longest option
    if (label === 'runtimeCatalog') {
      const longestCorrectCount = questions.filter((q) => {
        const correctLen = String(q.options[q.correctIndex] || '').length;
        const maxOtherLen = Math.max(
          ...q.options.filter((_, idx) => idx !== q.correctIndex).map((o) => String(o || '').length)
        );
        return correctLen > maxOtherLen;
      }).length;
      const ratio = longestCorrectCount / questions.length;
      assert.ok(
        ratio <= 0.34,
        `[${label}] Psychometric length bias too high: ${longestCorrectCount}/${questions.length} (${(ratio * 100).toFixed(1)}%) > 34% limit`
      );
    }
  }

  it('Check 4: Schema, syllabus-alignment & pedagogical invariants (DATA-01..DATA-05)', () => {
    const demoDomains = new Set(demoPayload.questions.map((q) => q.domain));
    for (const dom of VALID_DOMAINS) {
      assert.ok(demoDomains.has(dom), `Demo catalog must include domain: ${dom}`);
    }
    assertCatalogInvariants(runtimeQuestions, 'runtimeCatalog');
  });

  it('Check 5: Deterministic CI fallback fixture matches active catalog schema, totals, domains & clusters', () => {
    const fixtureQuestions = buildDeterministicFixtureQuestions();
    assert.equal(fixtureQuestions.length, TOTAL_CATALOG_QUESTIONS);
    assertCatalogInvariants(fixtureQuestions, 'ciFallbackFixture');
  });
});
