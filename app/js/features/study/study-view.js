/**
 * Study Mode Feature View (`app/js/features/study/study-view.js`)
 * Pure DOM rendering for Study Mode deck, immediate feedback options, and pedagogical explanation box.
 */

import {
  CLUSTER_FILTER_PREFIX,
  DOMAIN_FILTER_PREFIX,
  EXAM_DOMAINS,
  OPTION_LETTERS,
} from '../../config.js';
import { formatQuestionAttemptsBadge, getDomainMeta } from '../../domain/question-pool.js';
import { getQuestionAttemptCount, getShuffledQuestionOptions } from '../../domain/shuffle.js';
import { escapeHTML } from '../../ui/dom.js';
import { renderExplanationHTML } from '../../ui/explanation-card.js';

export function populateStudyCategorySelector({
  document = globalThis.document,
  categories = [],
  domains = EXAM_DOMAINS,
  activeQuestions = null,
} = {}) {
  const studyCatSelect = document?.getElementById('studyCategoryFilter');
  if (studyCatSelect) {
    const prevValue = studyCatSelect.value || 'ALL';
    const hasCounts = Array.isArray(activeQuestions);
    studyCatSelect.innerHTML = `<option value="ALL">${
      hasCounts ? `כל התחומים והנושאים (${activeQuestions.length} שאלות)` : 'כל התחומים והנושאים'
    }</option>`;

    if (Array.isArray(domains) && domains.length > 0) {
      const domainGroup = document.createElement('optgroup');
      domainGroup.label = '🎯 5 תחומי המבחן הממשלתי';
      for (const dom of domains) {
        const opt = document.createElement('option');
        opt.value = `${DOMAIN_FILTER_PREFIX}${dom.id}`;
        if (hasCounts) {
          const domCount = activeQuestions.filter((q) => q.domain === dom.name).length;
          opt.textContent = `${dom.order}. ${dom.shortName} (${domCount} שאלות • ${dom.weight}%)`;
        } else {
          opt.textContent = `${dom.order}. ${dom.shortName} (${dom.weight}%)`;
        }
        domainGroup.appendChild(opt);
      }
      studyCatSelect.appendChild(domainGroup);

      const clusterGroup = document.createElement('optgroup');
      clusterGroup.label = '🧩 19 מקבצי למידה (לפי עדיפות)';
      for (const dom of domains) {
        for (const cl of dom.clusters || []) {
          const opt = document.createElement('option');
          opt.value = `${CLUSTER_FILTER_PREFIX}${cl.id}`;
          if (hasCounts) {
            const clCount = activeQuestions.filter(
              (q) => q.domain === dom.name && q.cluster === cl.name
            ).length;
            opt.textContent = `${cl.emoji} ${dom.order}.${cl.priorityOrder || ''} ${cl.name} (${clCount} שאלות)`;
          } else {
            opt.textContent = `${cl.emoji} ${dom.order}.${cl.priorityOrder || ''} ${cl.name}`;
          }
          clusterGroup.appendChild(opt);
        }
      }
      studyCatSelect.appendChild(clusterGroup);
    }

    if (Array.isArray(categories) && categories.length > 0) {
      const catGroup = document.createElement('optgroup');
      catGroup.label = '📚 קטגוריות נושאיות';
      for (const cat of categories) {
        const opt = document.createElement('option');
        opt.value = cat;
        if (hasCounts) {
          const catCount = activeQuestions.filter((q) => q.category === cat).length;
          opt.textContent = `${cat} (${catCount})`;
        } else {
          opt.textContent = cat;
        }
        catGroup.appendChild(opt);
      }
      studyCatSelect.appendChild(catGroup);
    }

    const hasPrev = Array.from(studyCatSelect.options || []).some((o) => o.value === prevValue);
    if (hasPrev) {
      studyCatSelect.value = prevValue;
    }
  }
}

export function syncStudyFilterControls({ document = globalThis.document, study } = {}) {
  if (!study) return;
  const catSelect = document?.getElementById('studyCategoryFilter');
  if (catSelect) {
    catSelect.value = study.selectedCategory || 'ALL';
  }
  const btnMistakes = document?.getElementById('btnStudyMistakesOnly');
  if (btnMistakes) {
    if (study.mistakesOnly) {
      btnMistakes.classList.add('btn-primary');
      btnMistakes.classList.remove('btn-outline');
    } else {
      btnMistakes.classList.remove('btn-primary');
      btnMistakes.classList.add('btn-outline');
    }
  }
  const btnHard = document?.getElementById('btnStudyHardOnly');
  if (btnHard) {
    const isHard = study.difficultyFilter === 'HARD';
    btnHard.classList.toggle('btn-primary', isHard);
    btnHard.classList.toggle('btn-outline', !isHard);
    btnHard.setAttribute('aria-pressed', isHard ? 'true' : 'false');
  }
}

export function renderStudyQuestionView({
  document = globalThis.document,
  study,
  questionAttempts = {},
} = {}) {
  if (!study) return;
  const total = Array.isArray(study.questions) ? study.questions.length : 0;

  const totalCountEl = document?.getElementById('studyTotalCount');
  if (totalCountEl) totalCountEl.textContent = String(total);

  const attemptsEl = document?.getElementById('studyQAttempts');
  const diffEl = document?.getElementById('studyQDifficulty');
  const unseenEl = document?.getElementById('studyUnseenBadge');

  const box = document?.getElementById('studyExplanationBox');

  if (total === 0) {
    box?.classList.remove('visible');
    if (attemptsEl) attemptsEl.style.display = 'none';
    if (diffEl) diffEl.hidden = true;
    if (unseenEl) unseenEl.style.display = 'none';
    const curIdxEl = document?.getElementById('studyCurrentIndex');
    if (curIdxEl) curIdxEl.textContent = '0';
    const qTextEl = document?.getElementById('studyQText');
    if (qTextEl) {
      if (study.mistakesOnly) {
        qTextEl.textContent = 'מאגר הטעויות שלך ריק כרגע! כל הכבוד 🎉';
      } else if (study.difficultyFilter === 'HARD') {
        qTextEl.textContent = 'אין שאלות אתגר בסינון הנוכחי.';
      } else {
        qTextEl.textContent = 'אין שאלות בקטגוריה זו.';
      }
    }
    const container = document?.getElementById('studyOptionsContainer');
    if (container) container.innerHTML = '';
    return;
  }

  const q = study.questions[study.currentIndex];
  if (!q) return;

  const curIdxEl = document?.getElementById('studyCurrentIndex');
  if (curIdxEl) curIdxEl.textContent = String(study.currentIndex + 1);

  if (unseenEl) {
    const unseenCount = study.questions.filter(
      (item) => getQuestionAttemptCount(item?.id, questionAttempts) === 0
    ).length;
    unseenEl.style.display = 'inline-flex';
    unseenEl.classList.toggle('is-unseen', unseenCount > 0);
    unseenEl.classList.toggle('is-complete', unseenCount === 0);
    unseenEl.textContent = unseenCount > 0 ? `🆕 ${unseenCount} חדשות` : '✅ כולן תורגלו';
  }

  const domainEl = document?.getElementById('studyQDomain');
  if (domainEl) {
    const domMeta = getDomainMeta(q.domain);
    if (domMeta) {
      domainEl.textContent = `${domMeta.shortName} (${domMeta.weight}%)`;
      domainEl.style.display = 'inline-flex';
    } else {
      domainEl.style.display = 'none';
    }
  }

  const catEl = document?.getElementById('studyQCategory');
  if (catEl) catEl.textContent = q.category || 'כללי';

  const srcEl = document?.getElementById('studyQSource');
  if (srcEl) srcEl.textContent = q.source || 'שחזור';

  if (attemptsEl) {
    const badge = formatQuestionAttemptsBadge(getQuestionAttemptCount(q.id, questionAttempts));
    attemptsEl.style.display = 'inline-flex';
    attemptsEl.textContent = badge.text;
    attemptsEl.classList.toggle('is-unseen', badge.isUnseen);
    attemptsEl.classList.toggle('is-practiced', !badge.isUnseen);
  }

  if (diffEl) {
    diffEl.hidden = q.difficulty !== 'hard';
  }

  const unverifiedEl = document?.getElementById('studyQUnverified');
  if (unverifiedEl) {
    unverifiedEl.style.display = q.verified === false ? 'inline-flex' : 'none';
  }

  const qTextEl = document?.getElementById('studyQText');
  if (qTextEl) qTextEl.textContent = q.question;

  const shuffledData =
    study.shuffledOptionsCache?.[study.currentIndex] || getShuffledQuestionOptions(q);
  const container = document?.getElementById('studyOptionsContainer');
  const prevAnswer = study.userAnswers ? study.userAnswers[study.currentIndex] : undefined;
  const isAnswered = prevAnswer !== undefined;

  if (container) {
    container.innerHTML = '';
    const eliminatedSet =
      !isAnswered && study.eliminated?.[study.currentIndex] instanceof Set
        ? study.eliminated[study.currentIndex]
        : new Set();

    shuffledData.options.forEach((optText, optIdx) => {
      const item = document.createElement('div');
      item.className = 'option-item';
      item.id = `studyOpt_${optIdx}`;

      const letter = OPTION_LETTERS[optIdx] || String(optIdx + 1);
      if (isAnswered) {
        let badgeHtml;
        item.classList.add('disabled');
        if (optIdx === shuffledData.correctIndex) {
          item.classList.add('correct');
          badgeHtml = '<span class="option-status-badge badge-correct">✓ תשובה נכונה</span>';
        } else if (optIdx === prevAnswer) {
          item.classList.add('wrong');
          badgeHtml = '<span class="option-status-badge badge-wrong">✕ הבחירה שלך</span>';
        } else {
          badgeHtml = '<span class="option-status-badge badge-distractor">✕ מסיח שגוי</span>';
        }
        item.innerHTML = `
          <div class="option-letter">${escapeHTML(letter)}</div>
          <div class="option-content">${escapeHTML(optText)}</div>
          ${badgeHtml}
        `;
      } else {
        const isEliminated = eliminatedSet.has(optIdx);
        if (isEliminated) {
          item.classList.add('eliminated');
        }
        item.innerHTML = `
          <div
            class="option-select-area"
            role="button"
            tabindex="0"
            data-action="answer-study-option"
            data-index="${optIdx}"
            aria-disabled="${isEliminated ? 'true' : 'false'}"
          >
            <div class="option-letter">${escapeHTML(letter)}</div>
            <div class="option-content">${escapeHTML(optText)}</div>
          </div>
          <div class="option-eliminate-rail">
            <button
              type="button"
              class="btn-eliminate-option"
              data-action="toggle-eliminate-study-option"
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
      }
      container.appendChild(item);
    });
  }

  if (isAnswered && box) {
    const isCorrect = prevAnswer === shuffledData.correctIndex;
    const explHeader = document?.getElementById('studyExplanationHeader');
    const explText = document?.getElementById('studyExplanationText');

    if (explHeader) {
      if (isCorrect) {
        explHeader.innerHTML = '✅ נכון מאוד! כל הכבוד:';
        explHeader.style.color = '#166534';
      } else {
        explHeader.innerHTML = '❌ לא מדויק. להלן ההסבר המלא:';
        explHeader.style.color = '#991b1b';
      }
    }

    if (explText) {
      explText.innerHTML = renderExplanationHTML(q);
    }
    box.classList.add('visible');
  } else if (box) {
    box.classList.remove('visible');
  }
}
