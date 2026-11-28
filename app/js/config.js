/**
 * Application Configuration & Constants (`app/js/config.js`)
 */

export const SCHEMA_VERSION = 2;

export const CATEGORIES = Object.freeze([
  'תיאוריות למידה ולמידת מבוגרים',
  'מיומנויות פסיכומוטוריות וסימולציה',
  'משוב, הערכה ורפלקציה',
  'תפקיד המדריך ויחסי מדריך-סטודנט',
  'הסטודנט המתקשה ותוכניות התערבות',
  'אתיקה, חוק ובטיחות המטופל',
]);

export const DOMAIN_FILTER_PREFIX = 'domain:';

export const EXAM_DOMAINS = Object.freeze([
  Object.freeze({
    id: 'D1',
    order: 1,
    weight: 40,
    name: 'מודלים, גישות ושיטות הוראה והדרכה',
    shortName: 'מודלים ושיטות הדרכה',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D1_C1',
        color: 'yellow',
        emoji: '🟨',
        name: 'תיאוריות וגישות ללמידה',
      }),
      Object.freeze({
        id: 'D1_C2',
        color: 'green',
        emoji: '🟩',
        name: 'שיטות הוראה ולמידה',
      }),
      Object.freeze({
        id: 'D1_C3',
        color: 'pink',
        emoji: '🩷',
        name: 'כשירויות ומיומנויות',
      }),
      Object.freeze({
        id: 'D1_C4',
        color: 'blue',
        emoji: '🟦',
        name: 'למידה וחיבור תיאוריה–פרקטיקה',
      }),
    ]),
  }),
  Object.freeze({
    id: 'D2',
    order: 2,
    weight: 22,
    name: 'מנהיגות חינוכית',
    shortName: 'מנהיגות חינוכית',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D2_C1',
        color: 'yellow',
        emoji: '🟨',
        name: 'מנהיגות והובלה',
      }),
      Object.freeze({
        id: 'D2_C2',
        color: 'green',
        emoji: '🟩',
        name: 'תקשורת ויחסים בין־אישיים',
      }),
      Object.freeze({
        id: 'D2_C3',
        color: 'pink',
        emoji: '🩷',
        name: 'יכולות המדריך בקשר עם הלומד',
      }),
      Object.freeze({
        id: 'D2_C4',
        color: 'blue',
        emoji: '🟦',
        name: 'ליווי והתפתחות מקצועית',
      }),
    ]),
  }),
  Object.freeze({
    id: 'D3',
    order: 3,
    weight: 20,
    name: 'תיווך ערכי ליבת המקצוע, עקרונות, חוקים ונהלים רלוונטיים',
    shortName: 'ערכים, אתיקה וחוקים',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D3_C1',
        color: 'yellow',
        emoji: '🟨',
        name: 'ערכים והתנהגות מקצועית',
      }),
      Object.freeze({
        id: 'D3_C2',
        color: 'green',
        emoji: '🟩',
        name: 'התנהגויות לא תקינות ולא בטיחותיות',
      }),
      Object.freeze({
        id: 'D3_C3',
        color: 'pink',
        emoji: '🩷',
        name: 'כשירויות להתמודדות עם סוגיות מקצועיות ואתיות',
      }),
      Object.freeze({
        id: 'D3_C4',
        color: 'blue',
        emoji: '🟦',
        name: 'חוקים וקוד אתי',
      }),
    ]),
  }),
  Object.freeze({
    id: 'D4',
    order: 4,
    weight: 9,
    name: 'ניהול, תכנון ותיאום ההתנסות בשדה הקליני',
    shortName: 'ניהול ההתנסות הקלינית',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D4_C1',
        color: 'yellow',
        emoji: '🟨',
        name: 'מסגרת ההדרכה',
      }),
      Object.freeze({
        id: 'D4_C2',
        color: 'green',
        emoji: '🟩',
        name: 'סטודנטים בסיכון',
      }),
      Object.freeze({
        id: 'D4_C3',
        color: 'pink',
        emoji: '🩷',
        name: 'כשירות',
      }),
      Object.freeze({
        id: 'D4_C4',
        color: 'blue',
        emoji: '🟦',
        name: 'המדריך ותפקידו',
      }),
    ]),
  }),
  Object.freeze({
    id: 'D5',
    order: 5,
    weight: 9,
    name: 'משוב והערכה',
    shortName: 'משוב והערכה',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D5_C1',
        color: 'yellow',
        emoji: '🟨',
        name: 'הערכה קלינית',
      }),
      Object.freeze({
        id: 'D5_C2',
        color: 'green',
        emoji: '🟩',
        name: 'כישלון, קושי ובטיחות',
      }),
      Object.freeze({
        id: 'D5_C3',
        color: 'pink',
        emoji: '🩷',
        name: 'ציונים',
      }),
    ]),
  }),
]);

export const DOMAIN_NAMES = Object.freeze(EXAM_DOMAINS.map((d) => d.name));

export const TABS = Object.freeze(['exam', 'study', 'saved-exams', 'stats']);

export const STORAGE_KEYS = Object.freeze({
  PROGRESS: 'nursing_progress_v2',
  EXAM_SESSION: 'nursing_exam_session_v2',
  STUDY_SESSION: 'nursing_study_session_v2',
  ACTIVE_TAB: 'nursing_active_tab_v2',
  ACCESS_APPROVAL: 'nursing_access_approval_v1',
  SIGNIN_NOTIFIED: 'nursing_signin_notified_v1',
});

export const TOTAL_CATALOG_QUESTIONS = 467;

export const ACCESS_STATUSES = Object.freeze({
  GUEST: 'GUEST',
  CHECKING: 'CHECKING',
  APPROVED: 'APPROVED',
  PENDING: 'PENDING',
  REVOKED: 'REVOKED',
});

export const ACCESS_LIMITS = Object.freeze({
  MAX_NOTE_LENGTH: 300,
  MAX_EMAIL_LENGTH: 320,
  REQUEST_COOLDOWN_MS: 10 * 60 * 1000,
});

export const DEFAULT_TELEGRAM_ADMIN_URL = '';

export const LIMITS = Object.freeze({
  MAX_SAVED_EXAMS: 3,
  MIN_FULL_EXAM_QUESTIONS: 20,
  DEFAULT_EXAM_COUNTS: Object.freeze([10, 25, 50, 100]),
  PASSING_SCORE_PERCENT: 60,
});

export const OPTION_LETTERS = Object.freeze(['א', 'ב', 'ג', 'ד']);

export const DEFAULT_AVATAR_URL = 'https://www.gravatar.com/avatar/?d=mp';

export const FIREBASE_CONFIG = Object.freeze({
  apiKey: 'AIzaSyAoy9RhCjtYn0xQ7tmmdqVdecsg8NWCtbM',
  authDomain: 'nursing-exam-simulator.firebaseapp.com',
  projectId: 'nursing-exam-simulator',
  storageBucket: 'nursing-exam-simulator.firebasestorage.app',
  messagingSenderId: '756220661476',
  appId: '1:756220661476:web:2598724629ebb0dbea26f1',
});

export const ADMIN_EMAILS = Object.freeze(['benjaminrotlevy@gmail.com', 'benjamin@rotlevy.com']);
export const DEFAULT_ADMIN_DISPLAY_NAME = 'Benjamin Rotlevy';

export const REPORT_ISSUE_TYPES = Object.freeze({
  KEY_ERROR: Object.freeze({
    id: 'KEY_ERROR',
    icon: '🎯',
    label: 'תשובה נכונה שגויה במפתח התשובות',
  }),
  EXPLANATION_ERROR: Object.freeze({
    id: 'EXPLANATION_ERROR',
    icon: '📖',
    label: 'טעות בהסבר הפדגוגי או בניתוח המסיחים',
  }),
  TYPO_TEXT: Object.freeze({
    id: 'TYPO_TEXT',
    icon: '✍️',
    label: 'שגיאת כתיב, ניסוח מקוטע או טקסט חסר',
  }),
  OUTDATED: Object.freeze({
    id: 'OUTDATED',
    icon: '❓',
    label: 'חומר / נוהל לא מעודכן',
  }),
  OTHER: Object.freeze({
    id: 'OTHER',
    icon: '💬',
    label: 'סיבה אחרת',
  }),
});

export const REPORT_STATUSES = Object.freeze({
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
});

export const REPORT_LIMITS = Object.freeze({
  MIN_COMMENT_LENGTH: 3,
  MAX_COMMENT_LENGTH: 1000,
  MAX_PREVIEW_LENGTH: 200,
  MAX_ADMIN_NOTE_LENGTH: 500,
});

export const TELEGRAM_WEBHOOK_URL =
  'https://nursing-exam-telegram-relay.benjaminrotlevy.workers.dev';
