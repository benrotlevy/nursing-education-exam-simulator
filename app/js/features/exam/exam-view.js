/**
 * Exam Feature View (`app/js/features/exam/exam-view.js`)
 * Pure DOM rendering functions for Exam Setup, Active Exam, Quick Grid, and Exam Results screens.
 */

import {
  CLUSTER_FILTER_PREFIX,
  DOMAIN_FILTER_PREFIX,
  EXAM_DOMAINS,
  OPTION_LETTERS,
} from '../../config.js';
import {
  computeExamDomainBreakdown,
  formatExamCountdown,
  getExamTimerUrgency,
} from '../../domain/exam-session.js';
import { formatQuestionAttemptsBadge, getDomainMeta } from '../../domain/question-pool.js';
import { getQuestionAttemptCount, getShuffledQuestionOptions } from '../../domain/shuffle.js';
import { escapeHTML } from '../../ui/dom.js';
import { renderExplanationHTML } from '../../ui/explanation-card.js';

export function populateExamSetupSelectors({
  document = globalThis.document,
  sources = [],
  categories = [],
  domains = EXAM_DOMAINS,
} = {}) {
  const sourceSelect = document?.getElementById('examSourceSelect');
  if (sourceSelect) {
    sourceSelect.innerHTML = '<option value="ALL">כל המאגר מעורבב (מומלץ ביותר)</option>';
    for (const src of sources) {
      const opt = document.createElement('option');
      opt.value = src;
      opt.textContent = src;
      sourceSelect.appendChild(opt);
    }
  }

  const examCatSelect = document?.getElementById('examCategorySelect');
  if (examCatSelect) {
    examCatSelect.innerHTML = '<option value="ALL">כל התחומים והנושאים</option>';

    if (Array.isArray(domains) && domains.length > 0) {
      const domainGroup = document.createElement('optgroup');
      domainGroup.label = '🎯 5 תחומי המבחן הממשלתי (לפי משקל)';
      for (const dom of domains) {
        const opt = document.createElement('option');
        opt.value = `${DOMAIN_FILTER_PREFIX}${dom.id}`;
        opt.textContent = `${dom.order}. ${dom.name} (${dom.weight}%)`;
        domainGroup.appendChild(opt);
      }
      examCatSelect.appendChild(domainGroup);

      const clusterGroup = document.createElement('optgroup');
      clusterGroup.label = '🧩 19 מקבצי למידה (לפי עדיפות)';
      for (const dom of domains) {
        for (const cl of dom.clusters || []) {
          const opt = document.createElement('option');
          opt.value = `${CLUSTER_FILTER_PREFIX}${cl.id}`;
          opt.textContent = `${cl.emoji} ${dom.order}.${cl.priorityOrder || ''} ${cl.name} (${dom.shortName})`;
          clusterGroup.appendChild(opt);
        }
      }
      examCatSelect.appendChild(clusterGroup);
    }

    if (Array.isArray(categories) && categories.length > 0) {
      const catGroup = document.createElement('optgroup');
      catGroup.label = '📚 קטגוריות נושאיות';
      for (const cat of categories) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        catGroup.appendChild(opt);
      }
      examCatSelect.appendChild(catGroup);
    }
  }
}

export function renderActiveExamQuestion({ document = globalThis.document, exam } = {}) {
  if (!exam || !Array.isArray(exam.questions)) return;
  const q = exam.questions[exam.currentIndex];
  if (!q) return;

  const abandonBtn = document?.querySelector('.btn-abandon-exam');
  if (abandonBtn && !abandonBtn.id) {
    abandonBtn.id = 'btnAbandonExam';
  }

  const total = exam.questions.length;
  const curNum = exam.currentIndex + 1;
  const progressCountEl = document?.getElementById('examProgressCount');
  if (progressCountEl) {
    progressCountEl.textContent = `שאלה ${curNum} מתוך ${total}`;
  }

  const answeredCount = Object.keys(exam.userAnswers || {}).length;
  const answeredCountEl = document?.getElementById('examAnsweredCount');
  if (answeredCountEl) {
    answeredCountEl.textContent = `נענו: ${answeredCount} מתוך ${total}`;
  }

  const progressBarEl = document?.getElementById('examProgressBar');
  if (progressBarEl) {
    progressBarEl.style.width = `${(answeredCount / total) * 100}%`;
  }

  const domainEl = document?.getElementById('examQDomain');
  if (domainEl) {
    const domMeta = getDomainMeta(q.domain);
    if (domMeta) {
      domainEl.textContent = `${domMeta.shortName} (${domMeta.weight}%)`;
      domainEl.style.display = 'inline-flex';
    } else {
      domainEl.style.display = 'none';
    }
  }

  const catEl = document?.getElementById('examQCategory');
  if (catEl) catEl.textContent = q.category || 'כללי';

  const srcEl = document?.getElementById('examQSource');
  if (srcEl) {
    srcEl.textContent = q.source || 'שחזור מבחן';
    srcEl.hidden = true;
    srcEl.style.display = 'none';
  }

  const unverifiedEl = document?.getElementById('examQUnverified');
  if (unverifiedEl) {
    unverifiedEl.style.display = q.verified === false ? 'inline-flex' : 'none';
  }

  const flagBtn = document?.getElementById('examFlagBtn');
  if (flagBtn) {
    if (exam.flagged instanceof Set && exam.flagged.has(exam.currentIndex)) {
      flagBtn.classList.add('flagged');
      flagBtn.innerHTML = '<span>★</span> מסומן לעיון';
    } else {
      flagBtn.classList.remove('flagged');
      flagBtn.innerHTML = '<span>☆</span> סימון לעיון חוזר';
    }
  }

  const qTextEl = document?.getElementById('examQText');
  if (qTextEl) qTextEl.textContent = q.question;

  const shuffledData =
    exam.shuffledOptionsCache?.[exam.currentIndex] || getShuffledQuestionOptions(q);
  const container = document?.getElementById('examOptionsContainer');
  if (container) {
    container.innerHTML = '';
    const eliminatedSet =
      exam.eliminated && exam.eliminated[exam.currentIndex] instanceof Set
        ? exam.eliminated[exam.currentIndex]
        : new Set();

    shuffledData.options.forEach((optText, optIdx) => {
      const item = document.createElement('div');
      item.className = 'option-item';

      const isSelected = exam.userAnswers?.[exam.currentIndex] === optIdx;
      if (isSelected) {
        item.classList.add('selected');
      }
      const isEliminated = eliminatedSet.has(optIdx);
      if (isEliminated) {
        item.classList.add('eliminated');
      }

      const letter = OPTION_LETTERS[optIdx] || String(optIdx + 1);
      item.innerHTML = `
        <div
          class="option-select-area"
          role="button"
          tabindex="0"
          data-action="select-exam-option"
          data-index="${optIdx}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
        >
          <div class="option-letter">${escapeHTML(letter)}</div>
          <div class="option-content">${escapeHTML(optText)}</div>
        </div>
        <div class="option-eliminate-rail">
          <button
            type="button"
            class="btn-eliminate-option"
            data-action="toggle-eliminate-option"
            data-index="${optIdx}"
            aria-pressed="${isEliminated ? 'true' : 'false'}"
            title="${isEliminated ? 'בטל פסילת מסיח' : 'פסול מסיח (סימון קו חוצה)'}"
            aria-label="${isEliminated ? 'בטל פסילת מסיח' : 'פסול מסיח'}"
          >
            <span class="eliminate-icon" aria-hidden="true">${isEliminated ? '↩' : '✕'}</span>
            <span class="eliminate-label">${isEliminated ? 'בטל' : 'פסול'}</span>
          </button>
        </div>
      `;
      container.appendChild(item);
    });
  }

  const prevBtn = document?.getElementById('btnPrevExam');
  if (prevBtn) {
    prevBtn.style.visibility = exam.currentIndex === 0 ? 'hidden' : 'visible';
  }
  const isLast = exam.currentIndex === total - 1;
  const nextBtn = document?.getElementById('btnNextExam');
  if (nextBtn) {
    nextBtn.style.display = isLast ? 'none' : 'inline-flex';
  }
  const submitBtn = document?.getElementById('btnSubmitExam');
  if (submitBtn) {
    submitBtn.style.display = isLast ? 'inline-flex' : 'none';
  }

  updateQuickGridActive({ document, currentIndex: exam.currentIndex });
}

export function renderExamQuickGrid({ document = globalThis.document, exam } = {}) {
  const grid = document?.getElementById('examQuickGrid');
  if (!grid || !exam || !Array.isArray(exam.questions)) return;
  grid.innerHTML = '';

  exam.questions.forEach((_, idx) => {
    const cell = document.createElement('div');
    cell.className = 'grid-cell grid-q-btn';
    cell.setAttribute('data-action', 'jump-exam-question');
    cell.setAttribute('data-index', String(idx));
    cell.textContent = String(idx + 1);

    if (Object.prototype.hasOwnProperty.call(exam.userAnswers || {}, idx)) {
      cell.classList.add('answered');
    }
    if (exam.flagged instanceof Set && exam.flagged.has(idx)) {
      cell.classList.add('flagged');
    }
    if (idx === exam.currentIndex) {
      cell.classList.add('active');
    }

    grid.appendChild(cell);
  });
}

export function renderExamTimerBadge({
  document = globalThis.document,
  exam,
  now = Date.now(),
} = {}) {
  const badge = document?.getElementById('examTimerBadge');
  const valueEl = document?.getElementById('examTimerValue');
  const enabled = Boolean(exam?.timerEnabled && exam?.timerEndsAt);

  if (!enabled) {
    if (badge) {
      badge.hidden = true;
      badge.classList.remove('is-warning', 'is-critical');
    }
    return { enabled: false, remainingSec: 0 };
  }

  const remainingMs = Math.max(0, Number(exam.timerEndsAt) - Number(now));
  const remainingSec = Math.ceil(remainingMs / 1000);
  const urgency = getExamTimerUrgency(remainingSec);

  if (valueEl) {
    valueEl.textContent = formatExamCountdown(remainingSec);
  } else if (badge) {
    badge.textContent = `⏱️ ${formatExamCountdown(remainingSec)}`;
  }

  if (badge) {
    badge.hidden = false;
    badge.classList.toggle('is-warning', urgency === 'warning');
    badge.classList.toggle('is-critical', urgency === 'critical');
  }

  return { enabled: true, remainingSec };
}

export function updateQuickGridActive({ document = globalThis.document, currentIndex = 0 } = {}) {
  const cells = document?.querySelectorAll('#examQuickGrid .grid-cell');
  if (!cells) return;
  cells.forEach((cell, idx) => {
    if (idx === currentIndex) {
      cell.classList.add('active');
    } else {
      cell.classList.remove('active');
    }
  });
}

export function renderLastCompletedExamCard({
  document = globalThis.document,
  lastCompletedExam = null,
} = {}) {
  const card = document?.getElementById('lastExamSummaryCard');
  if (!card) return;

  if (
    !lastCompletedExam ||
    !Array.isArray(lastCompletedExam.questionIds) ||
    lastCompletedExam.questionIds.length === 0
  ) {
    card.hidden = true;
    return;
  }

  card.hidden = false;

  const typeLabel = lastCompletedExam.isSavedExam
    ? `מבחן שמור${lastCompletedExam.savedExamTitle ? `: ${lastCompletedExam.savedExamTitle}` : ''}`
    : lastCompletedExam.isBlueprint
      ? 'סימולציית מבחן ממשלתי'
      : 'מבחן תרגול';

  let formattedDate = '';
  if (lastCompletedExam.completedAt > 0) {
    try {
      formattedDate = new Intl.DateTimeFormat('he-IL', {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(lastCompletedExam.completedAt));
    } catch {
      formattedDate = new Date(lastCompletedExam.completedAt).toLocaleDateString();
    }
  }

  const metaEl = document?.getElementById('lastExamMetaText');
  if (metaEl) {
    metaEl.textContent = formattedDate ? `${typeLabel} • ${formattedDate}` : typeLabel;
  }

  const scoreEl = document?.getElementById('lastExamScoreBadge');
  if (scoreEl) {
    const pct = Number(lastCompletedExam.scorePct) || 0;
    const correct = Number(lastCompletedExam.correctCount) || 0;
    const total = Number(lastCompletedExam.totalCount) || lastCompletedExam.questionIds.length;
    scoreEl.textContent = `ציון ${pct}% (${correct}/${total})`;
  }

  const flaggedEl = document?.getElementById('lastExamFlaggedBadge');
  if (flaggedEl) {
    const flaggedCount = Array.isArray(lastCompletedExam.flagged)
      ? lastCompletedExam.flagged.length
      : 0;
    if (flaggedCount > 0) {
      flaggedEl.hidden = false;
      flaggedEl.textContent = `★ ${flaggedCount} סומנו לעיון`;
    } else {
      flaggedEl.hidden = true;
      flaggedEl.textContent = '';
    }
  }
}

export function applyExamReviewFilter({ document = globalThis.document, filter = 'ALL' } = {}) {
  const normalizedFilter = filter === 'WRONG' || filter === 'FLAGGED' ? filter : 'ALL';

  const buttonMap = {
    ALL: document?.getElementById('btnReviewFilterAll'),
    WRONG: document?.getElementById('btnReviewFilterWrong'),
    FLAGGED: document?.getElementById('btnReviewFilterFlagged'),
  };
  for (const [key, btn] of Object.entries(buttonMap)) {
    if (!btn) continue;
    const isActive = key === normalizedFilter;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }

  const items = document?.querySelectorAll?.('#examReviewList .review-item') || [];
  let visibleCount = 0;
  items.forEach((item) => {
    const isCorrect = item.getAttribute('data-review-correct') === 'true';
    const isFlagged = item.getAttribute('data-review-flagged') === 'true';
    const show =
      normalizedFilter === 'ALL' ||
      (normalizedFilter === 'WRONG' && !isCorrect) ||
      (normalizedFilter === 'FLAGGED' && isFlagged);
    item.hidden = !show;
    if (show) visibleCount += 1;
  });

  const emptyNote = document?.getElementById('examReviewEmptyFilterNote');
  if (emptyNote) {
    emptyNote.hidden = items.length === 0 || visibleCount > 0;
  }

  return visibleCount;
}

export function renderExamResultsView({
  document = globalThis.document,
  exam,
  scorePct = 0,
  correctCount = 0,
  total = 0,
  questionAttempts = {},
  activeSavedExams = null,
} = {}) {
  const scoreValEl = document?.getElementById('resScoreVal');
  if (scoreValEl) scoreValEl.textContent = `${scorePct}%`;

  const correctCountEl = document?.getElementById('resCorrectCount');
  if (correctCountEl) correctCountEl.textContent = String(correctCount);

  const wrongCountEl = document?.getElementById('resWrongCount');
  if (wrongCountEl) wrongCountEl.textContent = String(total - correctCount);

  const totalCountEl = document?.getElementById('resTotalCount');
  if (totalCountEl) totalCountEl.textContent = String(total);

  const titleMsgEl = document?.getElementById('resTitleMsg');
  if (titleMsgEl) {
    if (scorePct >= 85) {
      titleMsgEl.textContent = '🌟 תוצאה מעולה! מוכנות גבוהה למבחן!';
    } else if (scorePct >= 70) {
      titleMsgEl.textContent = '👍 עבודה טובה! עם עוד קצת תרגול זה יהיה מושלם.';
    } else {
      titleMsgEl.textContent = '💪 התחלה טובה! כדאי לחזור על השאלות שטעית בהן.';
    }
  }

  const subtitleMsgEl = document?.getElementById('resSubtitleMsg');
  if (subtitleMsgEl) {
    subtitleMsgEl.textContent = exam?.isBlueprint
      ? 'להלן סיכום התוצאות לפי 5 תחומי המבחן הממשלתי והסברים לכל שאלה:'
      : 'להלן סיכום התוצאות והשאלות שטעית בהן:';
  }

  const domainBreakdownEl = document?.getElementById('examResultsDomainBreakdown');
  if (domainBreakdownEl) {
    const breakdown = computeExamDomainBreakdown(exam);
    if (breakdown.length > 0) {
      const rowsHtml = breakdown
        .map((row) => {
          const scoreClass = row.pct >= 80 ? 'is-good' : row.pct >= 65 ? 'is-mid' : 'is-low';
          return `
            <div class="results-domain-row">
              <div class="results-domain-name">
                <span>${row.order}. ${escapeHTML(row.shortName)}</span>
                <span class="results-domain-weight">${row.weight}%</span>
              </div>
              <div class="results-domain-score ${scoreClass}">
                <bdi dir="ltr">${row.correct}/${row.total}</bdi> (${row.pct}%)
              </div>
            </div>
          `;
        })
        .join('');
      domainBreakdownEl.innerHTML = `
        <div class="results-domain-title">📊 התפלגות ציונים לפי תחומי המבחן הממשלתי:</div>
        <div class="results-domain-grid">${rowsHtml}</div>
      `;
      domainBreakdownEl.style.display = 'block';
    } else {
      domainBreakdownEl.innerHTML = '';
      domainBreakdownEl.style.display = 'none';
    }
  }

  const banner = document?.getElementById('savedExamResultsBanner');
  if (banner) {
    const stillExistsInSaved = Array.isArray(activeSavedExams)
      ? activeSavedExams.some((s) => s.id === exam?.savedExamId)
      : true;
    banner.style.display =
      exam?.isSavedExam && exam?.savedExamId && stillExistsInSaved ? 'flex' : 'none';
  }

  renderExamReviewList({ document, exam, questionAttempts });
}

export function renderExamReviewList({
  document = globalThis.document,
  exam,
  questionAttempts = {},
} = {}) {
  const list = document?.getElementById('examReviewList');
  if (!list || !exam || !Array.isArray(exam.questions)) return;

  const domainShortByName = new Map(EXAM_DOMAINS.map((d) => [d.name, d.shortName]));
  let wrongCount = 0;
  let flaggedCount = 0;

  const cardsHtml = exam.questions
    .map((q, idx) => {
      const userChoice = exam.userAnswers?.[idx];
      const shuffledData = exam.shuffledOptionsCache?.[idx] || getShuffledQuestionOptions(q);
      const isCorrect = userChoice !== undefined && userChoice === shuffledData.correctIndex;
      const isFlagged = Boolean(
        exam.flagged &&
        (typeof exam.flagged.has === 'function'
          ? exam.flagged.has(idx)
          : Array.isArray(exam.flagged) && exam.flagged.includes(idx))
      );

      if (!isCorrect) wrongCount += 1;
      if (isFlagged) flaggedCount += 1;

      const statusText = isCorrect
        ? '<span class="u-text-success u-fw-800">✔ תשובה נכונה</span>'
        : '<span class="u-text-danger u-fw-800">✖ שגיאה</span>';

      const attemptBadge = formatQuestionAttemptsBadge(
        getQuestionAttemptCount(q.id, questionAttempts)
      );
      const attemptBadgeHtml = `<span class="badge badge-attempts ${attemptBadge.isUnseen ? 'is-unseen' : 'is-practiced'}">${escapeHTML(attemptBadge.text)}</span>`;
      const flaggedBadgeHtml = isFlagged
        ? ' <span class="badge badge-flagged">★ סומן לעיון</span>'
        : '';

      const optionsHtml = shuffledData.options
        .map((opt, oIdx) => {
          let itemClass = 'review-opt-item';
          let badgeHtml;
          if (oIdx === shuffledData.correctIndex) {
            itemClass += ' opt-correct';
            badgeHtml = '<span class="option-status-badge badge-correct">✓ תשובה נכונה</span>';
          } else if (oIdx === userChoice && !isCorrect) {
            itemClass += ' opt-wrong';
            badgeHtml = '<span class="option-status-badge badge-wrong">✕ הבחירה שלך</span>';
          } else {
            badgeHtml = '<span class="option-status-badge badge-distractor">✕ מסיח שגוי</span>';
          }
          const letter = OPTION_LETTERS[oIdx] || String(oIdx + 1);
          return `
            <div class="${itemClass}">
              <div class="option-letter">${escapeHTML(letter)}</div>
              <div class="option-content">${escapeHTML(opt)}</div>
              ${badgeHtml}
            </div>
          `;
        })
        .join('');

      const domShortName = q.domain ? domainShortByName.get(q.domain) : null;
      const srcPart = q.source ? ` &bull; ${escapeHTML(q.source)}` : '';
      const diffPart = q.difficulty === 'hard' ? ' &bull; 🔥 רמה מתקדמת' : '';
      const metaLabel = domShortName
        ? `שאלה ${idx + 1} &bull; ${escapeHTML(domShortName)} &bull; ${escapeHTML(q.category)}${srcPart}${diffPart}`
        : `שאלה ${idx + 1} &bull; ${escapeHTML(q.category)}${srcPart}${diffPart}`;

      return `
        <div class="review-item ${isCorrect ? 'was-correct' : 'was-wrong'}${isFlagged ? ' was-flagged' : ''}" data-review-correct="${isCorrect ? 'true' : 'false'}" data-review-flagged="${isFlagged ? 'true' : 'false'}">
          <div class="review-item-header">
            <span class="review-item-meta">${metaLabel} ${attemptBadgeHtml}${flaggedBadgeHtml}</span>
            ${statusText}
          </div>
          <div class="review-item-question">${escapeHTML(q.question)}</div>
          <div class="review-item-options">
            ${optionsHtml}
          </div>
          ${renderExplanationHTML(q)}
          <button type="button" class="btn-report-issue review-report-btn" data-action="open-report-dialog" data-report-source="review" data-question-id="${escapeHTML(q.id)}">🚩 דווח על טעות</button>
        </div>
      `;
    })
    .join('');

  list.innerHTML = cardsHtml;

  const allCountEl = document?.getElementById('reviewFilterAllCount');
  if (allCountEl) allCountEl.textContent = String(exam.questions.length);
  const wrongCountEl = document?.getElementById('reviewFilterWrongCount');
  if (wrongCountEl) wrongCountEl.textContent = String(wrongCount);
  const flaggedCountEl = document?.getElementById('reviewFilterFlaggedCount');
  if (flaggedCountEl) flaggedCountEl.textContent = String(flaggedCount);

  applyExamReviewFilter({ document, filter: 'ALL' });
}
