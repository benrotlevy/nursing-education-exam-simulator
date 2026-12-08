/**
 * Test Catalog Loader (`tests/helpers/load-test-questions.js`)
 *
 * Loads the real active-catalog (570-question) dataset when available locally (`app/data/questions.json`
 * or decrypted from `app/data/questions.enc.json` via `.secrets/catalog-key.json` /
 * `CATALOG_KEY_BASE64`), and falls back to a deterministic 570-question fixture
 * matching exact schema, category, domain, cluster, and source distributions when running in CI.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, EXAM_DOMAINS } from '../../app/js/config.js';
import { decryptCatalogPayload } from '../../app/js/services/catalog-crypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

const ALL_CLUSTERS = EXAM_DOMAINS.flatMap((d) =>
  (d.clusters || []).map((c) => ({ domain: d.name, cluster: c.name }))
);

const HARD_BLUEPRINT_DOMAIN_COUNTS = [24, 13, 12, 6, 5];
const HARD_BLUEPRINT_SLOTS = EXAM_DOMAINS.flatMap((dom, domIdx) => {
  const target = HARD_BLUEPRINT_DOMAIN_COUNTS[domIdx] || 0;
  const clusters = dom.clusters || [];
  return Array.from({ length: target }, (_, k) => ({
    domain: dom.name,
    cluster: clusters[k % clusters.length].name,
  }));
});

const SOURCE_DISTRIBUTION = [
  ['מבחן מסכם בהדרכה קלינית 2023 (הדסה/העברית)', 97, false],
  ['שחזור מבחן ממשלתי 2023 (שחזור חליל)', 82, false],
  ['שחזור ממשלתי 2024 (מסומן במרקר צהוב)', 54, false],
  ['שחזור מבחן ממשלתי 4.6.18', 50, true],
  ['מבחן בית קורס הדרכה קלינית (27.10.2024)', 49, false],
  ['מבחן תרגול בהדרכה קלינית', 31, false],
  ['תרגילים להכנה למבחן ממשלתי בהדרכה קלינית', 25, false],
  ['שחזור הדרכה קלינית 23/12/25', 22, false],
  ['שחזור מבחן מתכונת בית חולים מאיר 18.11.2020', 17, true],
  ['שחזור ממשלתי 2024 - מסמך ערעור', 16, false],
  ['תרגול ממוקד — Smith (2015): מנהיגות וחונכות', 14, false],
  ['תרגול ממוקד — Smith (2015): שדה קליני וצוות בין-מקצועי', 13, false],
  ['תרגול ממוקד — Smith (2015): שיטות ותיאוריות הוראה', 10, false],
  ['שחזור מבחן בהדרכה קלינית2019', 8, true],
  ['תרגול ממוקד — Smith (2015): אתיקה, יושרה והערכה', 6, false],
  ['שחזור מבחן מאי 2025', 5, false],
  ['שחזור מבחן אמצע 06.05.2025', 4, false],
  ['שחזור מבחן אמצע ומאי 2025', 3, false],
  ['שחזור מבחן ממשלתי הדרכה קלינית 2021', 3, true],
  ['שחזור מבחן מתכונת עמק יזרעאל נובמבר 2020', 1, true],
  ['סימולציית אתגר מתקדמת — רמת מבחן ממשלתי (60 שאלות)', 60, false, 'hard'],
];

let cachedQuestions = null;

export function buildDeterministicFixtureQuestions() {
  const result = [];
  let idx = 0;
  let hardIdx = 0;

  for (const [source, count, legacyRescue, difficulty] of SOURCE_DISTRIBUTION) {
    for (let i = 0; i < count; i++) {
      const id = `q_${String(idx + 1).padStart(3, '0')}`;
      const category = CATEGORIES[idx % CATEGORIES.length];
      const { domain, cluster } =
        difficulty === 'hard'
          ? HARD_BLUEPRINT_SLOTS[hardIdx++] || ALL_CLUSTERS[idx % ALL_CLUSTERS.length]
          : ALL_CLUSTERS[idx % ALL_CLUSTERS.length];
      const item = {
        id,
        source,
        category,
        domain,
        cluster,
        question: `שאלה לדוגמה מספר ${idx + 1} בנושא ${category} (${source})`,
        options: [
          `אפשרות א עבור שאלה ${idx + 1}`,
          `אפשרות ב עבור שאלה ${idx + 1}`,
          `אפשרות ג עבור שאלה ${idx + 1}`,
          `אפשרות ד עבור שאלה ${idx + 1}`,
        ],
        correctIndex: idx % 4,
        verified: true,
        shortExplanation: `עיקרון פדגוגי מרכזי עבור שאלה ${idx + 1}.`,
        detailedExplanation:
          `• הרציונל הפדגוגי: עיקרון מרכזי עבור ${category} בשאלה ${idx + 1}.\n` +
          `• ניתוח המסיחים:\n` +
          `- מסיח 1 שגוי בהקשר הקליני.\n` +
          `- מסיח 2 חלקי בלבד.\n` +
          `- מסיח 3 אינו תואם את ההנחיות.`,
        originalExplanation: null,
      };
      if (legacyRescue) {
        item.legacyRescue = true;
      }
      if (difficulty === 'hard') {
        item.difficulty = 'hard';
      }
      result.push(item);
      idx += 1;
    }
  }

  return result;
}

export async function loadTestQuestions() {
  if (process.env.FORCE_CI_FIXTURE === '1') {
    return buildDeterministicFixtureQuestions();
  }

  if (cachedQuestions) {
    return cachedQuestions;
  }

  const runtimePath = path.join(REPO_ROOT, 'app', 'data', 'questions.json');
  if (fs.existsSync(runtimePath)) {
    const parsed = JSON.parse(fs.readFileSync(runtimePath, 'utf8'));
    cachedQuestions = Array.isArray(parsed) ? parsed : parsed.questions;
    return cachedQuestions;
  }

  const encPath = path.join(REPO_ROOT, 'app', 'data', 'questions.enc.json');
  const keyPath = path.join(REPO_ROOT, '.secrets', 'catalog-key.json');
  let keyBase64 = process.env.CATALOG_KEY_BASE64 ? process.env.CATALOG_KEY_BASE64.trim() : '';
  if (!keyBase64 && fs.existsSync(keyPath)) {
    const keyDoc = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
    keyBase64 = String(keyDoc?.keyBase64 || '').trim();
  }

  if (keyBase64 && fs.existsSync(encPath)) {
    const envelope = JSON.parse(fs.readFileSync(encPath, 'utf8'));
    const decrypted = await decryptCatalogPayload(envelope, keyBase64);
    cachedQuestions = decrypted.questions;
    return cachedQuestions;
  }

  cachedQuestions = buildDeterministicFixtureQuestions();
  return cachedQuestions;
}

export function loadTestCatalogKey() {
  const keyPath = path.join(REPO_ROOT, '.secrets', 'catalog-key.json');
  if (process.env.CATALOG_KEY_BASE64) {
    return process.env.CATALOG_KEY_BASE64.trim();
  }
  if (fs.existsSync(keyPath)) {
    const keyDoc = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
    return String(keyDoc?.keyBase64 || '').trim();
  }
  return '';
}
