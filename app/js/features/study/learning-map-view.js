/**
 * Guided Learning Map View (`app/js/features/study/learning-map-view.js`)
 * Renders the 5-domain, 19 color-prioritized cluster roadmap with 5-question concept guides,
 * official reading references, per-cluster mastery progress, and direct Practice / Exam triggers.
 */

import { EXAM_DOMAINS } from '../../config.js';
import { computeLearningMapProgress } from '../../domain/stats.js';
import { escapeHTML } from '../../ui/dom.js';

const PRIORITY_LABELS = Object.freeze({
  1: 'עדיפות ראשונה',
  2: 'עדיפות שנייה',
  3: 'עדיפות שלישית',
  4: 'עדיפות רביעית',
});

export function renderLearningMapView({
  document = globalThis.document,
  allQuestions = [],
  savedExams = [],
  userStats = {},
  domains = EXAM_DOMAINS,
  isDemoMode = false,
} = {}) {
  const container = document?.getElementById('studyLearningMapContainer');
  if (!container) return [];

  const roadmap = computeLearningMapProgress({
    allQuestions,
    savedExams,
    domains,
    userStats,
  });

  const actionDisabledAttr = isDemoMode
    ? ' disabled title="סינון לפי מקבץ זמין למשתמשים מורשים במאגר המלא בלבד"'
    : '';

  const domainsHtml = roadmap
    .map((dom, idx) => {
      const clustersHtml = dom.clusters
        .map((cl) => {
          const priorityLabel = PRIORITY_LABELS[cl.priorityOrder] || '';
          const pctLabel = cl.total > 0 ? `${cl.pct}%` : 'טרם תורגל';
          const topicsHtml = (cl.topics || [])
            .map(
              (topic) => `
                <li class="lmap-topic-item">
                  <span class="lmap-topic-name"><bdi dir="ltr">${escapeHTML(topic.title)}</bdi></span>
                  <span class="lmap-topic-src"><bdi dir="ltr">${escapeHTML(topic.source)}</bdi></span>
                </li>
              `
            )
            .join('');

          const fq = cl.fiveQuestions || {};
          const fiveQHtml = cl.fiveQuestions
            ? `
              <details class="lmap-concept-guide">
                <summary class="lmap-concept-summary">
                  <span>🧭 מדריך 5 השאלות להבנת המקבץ</span>
                  <span class="summary-arrow">▼</span>
                </summary>
                <div class="lmap-fiveq-grid">
                  <div class="lmap-fiveq-row"><strong>מה זה?</strong> <span>${escapeHTML(fq.what)}</span></div>
                  <div class="lmap-fiveq-row"><strong>מה המטרה?</strong> <span>${escapeHTML(fq.goal)}</span></div>
                  <div class="lmap-fiveq-row"><strong>איך זה נראה בשטח?</strong> <span>${escapeHTML(fq.field)}</span></div>
                  <div class="lmap-fiveq-row"><strong>מה תפקיד המדריך?</strong> <span>${escapeHTML(fq.role)}</span></div>
                  <div class="lmap-fiveq-row"><strong>למה הוא קשור?</strong> <span>${escapeHTML(fq.connection)}</span></div>
                </div>
              </details>
            `
            : '';

          const avail = cl.activeTotal ?? cl.totalInDb;
          const quarantined = cl.quarantinedCount || 0;
          const practiced = cl.uniquePracticed ?? 0;
          const unseen = cl.unansweredInDb ?? Math.max(0, avail - practiced);

          return `
            <article class="lmap-cluster-card cluster-${escapeHTML(cl.color || 'blue')}" data-cluster-id="${escapeHTML(cl.id)}">
              <div class="lmap-cluster-header">
                <div class="lmap-cluster-title-group">
                  <span class="lmap-priority-pill">${cl.emoji} ${escapeHTML(priorityLabel)}</span>
                  <h4 class="lmap-cluster-title">${escapeHTML(cl.name)}</h4>
                </div>
                <span class="lmap-cluster-pct" style="color:${cl.barColor}">${pctLabel}</span>
              </div>

              <div class="cat-bar-bg">
                <div class="cat-bar-fill" style="width:${cl.pct}%; background:${cl.barColor}"></div>
              </div>

              <div class="lmap-cluster-meta">
                <div class="lmap-meta-row">
                  <span><strong>${avail}</strong> שאלות לתרגול${quarantined > 0 ? ` <span class="lmap-quarantine-note">(+${quarantined} שמורות במבחן)</span>` : ''}</span>
                  <span>כוסו <bdi dir="ltr">${practiced}/${avail}</bdi> שאלות שונות (${unseen > 0 ? `${unseen} חדשות` : 'הושלם ✓'})</span>
                </div>
                <div class="lmap-meta-row">
                  <span>${cl.total > 0 ? `דיוק מצטבר: <bdi dir="ltr">${cl.correct}/${cl.total}</bdi> תשובות` : 'דיוק מצטבר: טרם נרשמו תשובות'}</span>
                </div>
                ${cl.hasUntrackedLegacyAnswers ? '<div class="lmap-legacy-note">ℹ️ מעקב "שאלות שונות" החל מהעדכון האחרון; תשובות עבר נכללות בדיוק המצטבר.</div>' : ''}
              </div>

              <ul class="lmap-topics-list">
                ${topicsHtml}
              </ul>

              ${fiveQHtml}

              <div class="lmap-cluster-actions">
                <button
                  type="button"
                  class="btn btn-primary lmap-cluster-btn"
                  data-action="practice-cluster"
                  data-cluster-id="${escapeHTML(cl.id)}"${actionDisabledAttr}
                >
                  💡 תרגל מקבץ זה
                </button>
                <button
                  type="button"
                  class="btn btn-outline lmap-cluster-btn"
                  data-action="exam-cluster"
                  data-cluster-id="${escapeHTML(cl.id)}"${actionDisabledAttr}
                >
                  📝 בחן אותי על המקבץ
                </button>
              </div>
            </article>
          `;
        })
        .join('');

      const domainPctLabel = dom.domainAnswered > 0 ? `${dom.domainAccuracy}%` : 'טרם נבחן';
      const domainAvail = dom.domainActiveTotal ?? dom.domainTotalInDb;
      const domainQuarantined = dom.domainQuarantinedCount || 0;
      const domainUniqueCount = dom.domainUniquePracticed ?? 0;
      const domainUnseenCount = dom.domainUnansweredInDb ?? domainAvail;
      const isOpen = idx === 0 ? ' open' : '';

      return `
        <details class="lmap-domain-card" data-domain-id="${escapeHTML(dom.id)}"${isOpen}>
          <summary class="lmap-domain-summary">
            <div class="lmap-domain-title-wrap">
              <span class="lmap-domain-order">${dom.order}</span>
              <div>
                <div class="lmap-domain-title">${escapeHTML(dom.name)}</div>
                <div class="lmap-domain-sub">${dom.clusters.length} מקבצים &bull; ${domainAvail} שאלות לתרגול${domainQuarantined > 0 ? ` (+${domainQuarantined} שמורות)` : ''} &bull; כוסו <bdi dir="ltr">${domainUniqueCount}/${domainAvail}</bdi> (${domainUnseenCount} חדשות) &bull; ${domainPctLabel}</div>
              </div>
            </div>
            <div class="lmap-domain-right">
              <span class="domain-weight-badge">משקל ${dom.weight}%</span>
              <span class="summary-arrow">▼</span>
            </div>
          </summary>

          <div class="lmap-domain-body">
            ${
              dom.connectionSummary
                ? `<div class="lmap-domain-connection">🔗 <strong>החיבור בין הנושאים:</strong> ${escapeHTML(dom.connectionSummary)}</div>`
                : ''
            }
            <div class="lmap-clusters-grid">
              ${clustersHtml}
            </div>
          </div>
        </details>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="lmap-legend-card">
      <div class="lmap-legend-header">
        <strong>🗺️ מפת למידה למבחן הממשלתי (לפי שעות לימוד וסדר מקבצים)</strong>
        <span class="lmap-legend-rule">כלל זהב: לא ללמוד עמוד אחרי עמוד — ללמוד מקבץ אחרי מקבץ</span>
      </div>
      <div class="lmap-legend-chips">
        <span class="lmap-legend-chip chip-yellow">🟨 עדיפות 1</span>
        <span class="lmap-legend-chip chip-green">🟩 עדיפות 2</span>
        <span class="lmap-legend-chip chip-pink">🩷 עדיפות 3</span>
        <span class="lmap-legend-chip chip-blue">🟦 עדיפות 4</span>
      </div>
      <div class="lmap-fiveq-summary">
        לכל מושג שאלו: <strong>מה זה?</strong> &bull; <strong>מה המטרה?</strong> &bull; <strong>איך זה נראה בשטח?</strong> &bull; <strong>מה תפקיד המדריך?</strong> &bull; <strong>למה הוא קשור?</strong>
      </div>
    </div>
    <div class="lmap-domains-stack">
      ${domainsHtml}
    </div>
  `;

  return roadmap;
}
