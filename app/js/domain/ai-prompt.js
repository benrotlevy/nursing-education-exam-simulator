/**
 * Study Mode AI Prompt Formatter (`app/js/domain/ai-prompt.js`)
 * Generates the structured Hebrew consultation prompt for external LLMs (STUDY-05).
 */

import { getClusterMeta } from './question-pool.js';

const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה'];

/**
 * Formats a question and its currently displayed (shuffled) options into a structured
 * Hebrew prompt grounded in the Israeli Ministry of Health Nursing Administration syllabus
 * and the 5-Question Learning Map Framework.
 * @param {{ domain?: string, cluster?: string, category?: string, source?: string, question: string }} question
 * @param {string[]} displayedOptions
 * @returns {string}
 */
export function formatQuestionForAI(question, displayedOptions = []) {
  const formattedOptions = displayedOptions
    .map((opt, idx) => `  ${LETTERS[idx] || idx + 1}. ${opt}`)
    .join('\n');
  const clusterMeta = getClusterMeta(question.domain, question.cluster);
  const domainLine = question.domain
    ? `• תחום במבחן הממשלתי: ${question.domain}${question.cluster ? ` (${question.cluster})` : ''}\n`
    : '';
  const clusterReadingLine = clusterMeta?.sourcesSummary
    ? `• מראי מקום רשמיים במקבץ: ${clusterMeta.sourcesSummary}\n`
    : '';
  const relatedConceptsLine =
    clusterMeta?.topics?.length > 0
      ? `• מושגים קשורים באותו מקבץ: ${clusterMeta.topics.map((t) => t.title).join(', ')}\n`
      : '';

  return `שלום! אני לומד/ת למבחן ההסמכה הממשלתי בהדרכה קלינית בסיעוד של משרד הבריאות (מנהל הסיעוד בישראל).
אשמח לעזרתך כמומחה בכיר בהדרכה קלינית בסיעוד בניתוח השאלה הבאה מתוך מבחני ההסמכה.

═══════════════════════════════════════════════════════════════
📌 פרטי השאלה:
${domainLine}${clusterReadingLine}${relatedConceptsLine}• תחום / קטגוריה: ${question.category || 'הדרכה קלינית בסיעוד'}
• מקור: ${question.source || 'שחזור מבחן ממשלתי'}
═══════════════════════════════════════════════════════════════

❓ גוף השאלה:
${question.question}

📋 אפשרויות התשובה:
${formattedOptions}

═══════════════════════════════════════════════════════════════
🎯 הנחיות למענה:
אנא בסס את תשובתך על סילבוס מנהל הסיעוד וספרות החובה הרשמית (Smith, Carpenter & Fitzpatrick — Encyclopedia of Nursing Education (2015), O'Connor (2015), חוזרי מנהל הסיעוד, חוק למניעת הטרדה מינית (1998), חוק למניעת אלימות במוסדות רפואיים (2011) וקוד האתיקה לאחיות בישראל (2018)).

אנא הצג את תשובתך במבנה הברור הבא:
1. ✅ התשובה הנכונה ביותר: (ציין את אות התשובה ואת ניסוחה המדויק).
2. 🎯 הרציונל הפדגוגי/קליני המעמיק: (הסבר מעמיק של העיקרון הפדגוגי המנחה, מדוע פעולה זו נדרשת מהמדריך הקליני, וכיצד היא מקדמת את למידת הסטודנט ובטיחות המטופל).
3. 🔍 ניתוח ביקורתי של כל אחד מהמסיחים השגויים: (הסבר מפורט לכל מסיח בנפרד – מדוע אינו נכון, מה הפגם בגישה זו או מדוע הוא פחות מתאים).
4. 📚 עיגון בספרות ובסילבוס: (קישור לתיאוריה, לפרק/עמוד בספרות המקצועית או להנחיית משרד הבריאות הרלוונטית).
5. 🗺️ מסגרת 5 השאלות של מפת הלמידה: סכם בקצרה לגבי המושג המרכזי בשאלה: (א) מה זה? (ב) מה המטרה? (ג) איך זה נראה בשטח? (ד) מה תפקיד המדריך? (ה) למה הוא קשור באותו מקבץ?
═══════════════════════════════════════════════════════════════`;
}
