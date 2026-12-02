/**
 * Statistics & Analytics View (`app/js/features/stats/stats-view.js`)
 * Pure DOM rendering for overall metrics, weighted official domain progress bars,
 * predicted exam score, secondary category bars, and readiness insight banner.
 */

import { EXAM_DOMAINS } from '../../config.js';
import { computeDashboardStats } from '../../domain/stats.js';
import { escapeHTML } from '../../ui/dom.js';

export function renderStatsView({
  document = globalThis.document,
  userStats = {},
  mistakes = new Set(),
  allQuestions = [],
  savedExams = [],
  categories,
  domains = EXAM_DOMAINS,
  isDemoMode = false,
} = {}) {
  const vm = computeDashboardStats({
    userStats,
    mistakes,
    allQuestions,
    savedExams,
    categories,
    domains,
  });

  const predEl = document?.getElementById('statPredictedScore');
  if (predEl) {
    predEl.textContent = vm.predictedExamScore !== null ? `${vm.predictedExamScore}%` : '—';
  }
  const predCovEl = document?.getElementById('statPredictedCoverage');
  if (predCovEl) {
    predCovEl.textContent =
      vm.testedDomainsCount > 0
        ? `מבוסס על ${vm.testedDomainsCount} מתוך ${vm.totalDomainsCount} תחומים (${vm.coveredWeight}% ממשקל הבחינה)`
        : 'ענה על שאלות לחישוב ציון חזוי';
  }

  const accEl = document?.getElementById('statAccuracyVal');
  if (accEl) accEl.textContent = `${vm.accuracyPct}%`;

  const totalEl = document?.getElementById('statTotalAnswered');
  if (totalEl) totalEl.textContent = String(vm.totalAnswered);

  const mistakesEl = document?.getElementById('statMistakesActive');
  if (mistakesEl) mistakesEl.textContent = String(vm.mistakesCount);

  const examsEl = document?.getElementById('statExamsCompleted');
  if (examsEl) examsEl.textContent = String(vm.examsCompleted);

  const domainContainer = document?.getElementById('domainStatsBars');
  if (domainContainer) {
    domainContainer.innerHTML = '';
    const practiceDisabledAttr = isDemoMode
      ? ' disabled title="סינון לפי תחום זמין למשתמשים מורשים במאגר המלא בלבד"'
      : '';

    vm.domainBreakdown.forEach((domItem) => {
      const domEl = document.createElement('div');
      domEl.className = 'domain-bar-item';
      domEl.setAttribute('data-domain-id', domItem.id);
      const pctText = domItem.total > 0 ? `${domItem.pct}%` : 'טרם נבחן';
      const pointsText =
        domItem.total > 0
          ? `תרומה צפויה: ${domItem.expectedPointsEarned} מתוך ${domItem.weight} נק׳`
          : `שווה ${domItem.weight} נק׳ במבחן הממשלתי`;

      const avail = domItem.activeTotal ?? domItem.totalInDb;
      const quarantined = domItem.quarantinedCount || 0;
      const accuracyRowText =
        domItem.total > 0
          ? `דיוק מצטבר: <bdi dir="ltr">${domItem.correct}/${domItem.total}</bdi> תשובות`
          : 'טרם נרשמו תשובות';

      domEl.innerHTML = `
        <div class="domain-bar-header">
          <div class="domain-bar-title-group">
            <span>${domItem.order}. ${escapeHTML(domItem.name)}</span>
            <span class="domain-weight-badge">משקל ${domItem.weight}%</span>
          </div>
          <div class="domain-bar-actions">
            <span class="domain-bar-pct" style="color:${domItem.barColor}">${pctText}</span>
            <button type="button" class="btn-practice-domain" data-action="practice-domain" data-domain-id="${escapeHTML(domItem.id)}"${practiceDisabledAttr}>
              🎯 תרגל
            </button>
          </div>
        </div>
        <div class="cat-bar-bg">
          <div class="cat-bar-fill" style="width:${domItem.pct}%; background:${domItem.barColor}"></div>
        </div>
        <div class="domain-bar-meta">
          <div class="domain-meta-row">
            <span><strong>${avail}</strong> שאלות לתרגול${quarantined > 0 ? ` (+${quarantined} שמורות במבחן)` : ''} &bull; כוסו <bdi dir="ltr">${domItem.uniquePracticed ?? 0}/${avail}</bdi> שאלות שונות</span>
            <span>${accuracyRowText} &bull; ${pointsText}</span>
          </div>
          ${domItem.hasUntrackedLegacyAnswers ? '<div class="stats-legacy-note">ℹ️ מעקב "שאלות שונות" החל מהעדכון האחרון; תשובות עבר נכללות בדיוק המצטבר.</div>' : ''}
        </div>
      `;
      domainContainer.appendChild(domEl);
    });
  }

  const container = document?.getElementById('categoryStatsBars');
  if (container) {
    container.innerHTML = '';

    vm.categoryBreakdown.forEach((catItem) => {
      const barEl = document.createElement('div');
      barEl.className = 'cat-bar-item';
      barEl.innerHTML = `
        <div class="cat-bar-header">
          <span>${escapeHTML(catItem.category)} <small class="u-text-muted">(<bdi dir="ltr">${catItem.correct}/${catItem.total}</bdi> שנענו &bull; מתוך ${catItem.totalInDb} שאלות במאגר)</small></span>
          <span style="font-weight:800; color:${catItem.barColor}">${catItem.total > 0 ? catItem.pct + '%' : 'טרם נבחן'}</span>
        </div>
        <div class="cat-bar-bg">
          <div class="cat-bar-fill" style="width:${catItem.pct}%; background:${catItem.barColor}"></div>
        </div>
      `;
      container.appendChild(barEl);
    });
  }

  const bannerTitle = document?.getElementById('statsInsightTitle');
  const bannerDesc = document?.getElementById('statsInsightDesc');
  if (bannerTitle) bannerTitle.textContent = vm.insightTitle;
  if (bannerDesc) bannerDesc.textContent = vm.insightDesc;

  return vm;
}
