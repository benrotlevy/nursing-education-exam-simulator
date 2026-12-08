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
export const CLUSTER_FILTER_PREFIX = 'cluster:';

export const EXAM_DOMAINS = Object.freeze([
  Object.freeze({
    id: 'D1',
    order: 1,
    weight: 40,
    name: 'מודלים, גישות ושיטות הוראה והדרכה',
    shortName: 'מודלים ושיטות הדרכה',
    connectionSummary:
      'תיאוריות וגישות → שיטות הוראה → פיתוח כשירויות ומיומנויות → חיבור בין ידע, למידה וביצוע קליני',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D1_C1',
        priorityOrder: 1,
        color: 'yellow',
        emoji: '🟨',
        name: 'תיאוריות וגישות ללמידה',
        sourcesSummary:
          "Smith et al. (2015), pp. 25–28, 209–211, 315–317, 358–360, 378–380; O'Connor (2015), Ch. 4 pp. 103–106",
        topics: Object.freeze([
          Object.freeze({
            title: 'Active + Adult Learning',
            source: 'Smith et al. (2015), pp. 25–28',
          }),
          Object.freeze({ title: 'Learner Centered', source: 'Smith et al. (2015), pp. 209–211' }),
          Object.freeze({
            title: 'Transformative Learning',
            source: 'Smith et al. (2015), pp. 378–380',
          }),
          Object.freeze({
            title: 'Self-Directed Learning',
            source: 'Smith et al. (2015), pp. 315–317',
          }),
          Object.freeze({
            title: 'Student-Centered Learning',
            source: 'Smith et al. (2015), pp. 358–360',
          }),
          Object.freeze({
            title: "Benner's Framework for Clinical Expertise",
            source: "O'Connor (2015), Ch. 4 pp. 103–106",
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'מסגרות ההסבר כיצד סטודנטים מבוגרים לומדים, מפתחים עצמאות (SDL), חווים שינוי תפיסתי ומתקדמים מטירון למומחה (Benner).',
          goal: 'התאמת עומק ההדרכה לרמת המוכנות של הלומד והפיכת הסטודנט ממאזין פסיבי ללומד פעיל ואוטונומי.',
          field:
            'סטודנט המנווט יעדים עצמאיים, מחבר ניסיון חיים קודם לפרקטיקה, ודורש כללים מובנים בשלב הטירון לעומת ראייה הוליסטית בהמשך.',
          role: 'מנחה ומעודד למידה מכוונת-עצמית, מתאים פיגומים ודרגת עצמאות לשלב ההתפתחות הקליני ויוצר אקלים ממוקד-לומד.',
          connection:
            'מספקות את הבסיס הרעיוני שעליו נבנות שיטות ההוראה הפעילות והחיבור בין תיאוריה לפרקטיקה.',
        }),
      }),
      Object.freeze({
        id: 'D1_C2',
        priorityOrder: 2,
        color: 'green',
        emoji: '🟩',
        name: 'שיטות הוראה ולמידה',
        sourcesSummary:
          "Smith et al. (2015), pp. 46–48, 62–67, 78–79, 101–103, 185–187, 266–268, 324–349; O'Connor (2015), Ch. 10 pp. 217–260",
        topics: Object.freeze([
          Object.freeze({ title: 'Case Scenarios', source: 'Smith et al. (2015), pp. 46–48' }),
          Object.freeze({ title: 'Clinical Scenarios', source: 'Smith et al. (2015), pp. 62–65' }),
          Object.freeze({ title: 'Clinical Teaching', source: 'Smith et al. (2015), pp. 65–67' }),
          Object.freeze({ title: 'Concept Maps', source: 'Smith et al. (2015), pp. 78–79' }),
          Object.freeze({
            title: 'Decision Case Method',
            source: 'Smith et al. (2015), pp. 101–103',
          }),
          Object.freeze({ title: 'Humor', source: 'Smith et al. (2015), pp. 185–187' }),
          Object.freeze({
            title: 'Problem-Based Learning (PBL)',
            source: 'Smith et al. (2015), pp. 266–268',
          }),
          Object.freeze({
            title: 'Simulation & Debriefing',
            source: 'Smith et al. (2015), pp. 324–349',
          }),
          Object.freeze({
            title: 'Teaching & Learning Strategies',
            source: "O'Connor (2015), Ch. 10 pp. 217–260",
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'מגוון טכניקות הוראה אקטיביות (PBL, מפות מושגים, תרחישים, סימולציות, הומור, תשאול וחזרה מנטלית) המעוררות חשיבה קלינית.',
          goal: 'הפיכת אירועים בשדה ובמעבדה להתנסות מובנית שמחזקת הנמקה, בטיחות ושימור ידע.',
          field:
            'טרום-קונפרנס ופוסט-קונפרנס, בניית מפת מושגים למטופל, תחקור לאחר סימולציה או שימוש מושכל בהומור להורדת חרדה.',
          role: 'בחירת השיטה המתאימה למטרה, תשאול מדורג (Bloom/סוקרטי) והנחיית דבריפינג בטוח ובונה.',
          connection: 'מתרגמות את תיאוריות הלמידה לכלי עבודה יומיומיים שמפתחים כשירויות קליניות.',
        }),
      }),
      Object.freeze({
        id: 'D1_C3',
        priorityOrder: 3,
        color: 'pink',
        emoji: '🩷',
        name: 'כשירויות ומיומנויות',
        sourcesSummary: 'Smith et al. (2015), pp. 53–57, 85–89, 274–276',
        topics: Object.freeze([
          Object.freeze({ title: 'Clinical Competency', source: 'Smith et al. (2015), pp. 53–55' }),
          Object.freeze({
            title: 'Clinical Decision Making',
            source: 'Smith et al. (2015), pp. 55–57',
          }),
          Object.freeze({ title: 'Critical Thinking', source: 'Smith et al. (2015), pp. 85–87' }),
          Object.freeze({ title: 'Cultural Awareness', source: 'Smith et al. (2015), pp. 87–89' }),
          Object.freeze({
            title: 'Psychomotor Skills',
            source: 'Smith et al. (2015), pp. 274–276',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'שילוב הידע, השיפוט הקליני, החשיבה הביקורתית, המיומנויות הפסיכומוטוריות והמודעות התרבותית הנדרשים לטיפול שלם.',
          goal: 'פיתוח תפקוד קליני בטוח, מנומק ועצמאי מהידיעה הטכנית ועד להטמעה והסתגלות למצבים משתנים.',
          field:
            'סטודנט המתקדם משינון שלבי פרוצדורה להדגמה מיומנת, לניתוח חלופות טיפוליות ולזיהוי הידרדרות מוקדם.',
          role: 'מודלינג, חלוקת שלבים (Cluster the steps), מתן תרגול מונחה והימנעות מהעמסה קוגניטיבית מיותרת בזמן ביצוע.',
          connection: 'נבנות באמצעות שיטות ההוראה ומתחברות ישירות לעשייה מבוססת-ראיות ולרפלקציה.',
        }),
      }),
      Object.freeze({
        id: 'D1_C4',
        priorityOrder: 4,
        color: 'blue',
        emoji: '🟦',
        name: 'למידה וחיבור תיאוריה–פרקטיקה',
        sourcesSummary: 'Smith et al. (2015), pp. 28–29, 144–146, 238–240, 289–292, 376–378',
        topics: Object.freeze([
          Object.freeze({
            title: 'Evidence-Based Practice (EBP)',
            source: 'Smith et al. (2015), pp. 144–146',
          }),
          Object.freeze({
            title: 'Nursing Care Plans',
            source: 'Smith et al. (2015), pp. 238–240',
          }),
          Object.freeze({
            title: 'Theory–Practice Integration',
            source: 'Smith et al. (2015), pp. 376–378',
          }),
          Object.freeze({
            title: 'Reflective Writing',
            source: 'Smith et al. (2015), pp. 289–292',
          }),
          Object.freeze({ title: 'Art and Reflection', source: 'Smith et al. (2015), pp. 28–29' }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'תהליכים הגושרים את הפער בין הידע האקדמי למציאות הקלינית: EBP (PICO), תוכניות טיפול וכתיבה רפלקטיבית.',
          goal: 'ביסוס החלטות טיפוליות על ראיות מחקריות עדכניות והפקת תובנות משמעותיות מהתנסות מעשית.',
          field:
            'ניסוח שאלת PICO מתוך מקרה במחלקה, תיקוף תוכנית הטיפול וכתיבת יומן רפלקטיבי לאחר חוויה קלינית.',
          role: 'מנחה שאילת שאלות חקר ("רוח הסקרנות"), מדריך ניסוח תוכניות התערבות ומעודד רפלקציה מעמיקה ללא שיפוטיות.',
          connection:
            'סוגר את מעגל ההוראה בתחום 1 ומחבר תיאוריה, שיטה ומיומנות לעשייה מקצועית רפלקטיבית.',
        }),
      }),
    ]),
  }),
  Object.freeze({
    id: 'D2',
    order: 2,
    weight: 22,
    name: 'מנהיגות חינוכית',
    shortName: 'מנהיגות חינוכית',
    connectionSummary:
      'מנהיגות → תקשורת ויחסים → אינטליגנציה רגשית, העצמה ומעורבות → ליווי והתפתחות (Mentoring)',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D2_C1',
        priorityOrder: 1,
        color: 'yellow',
        emoji: '🟨',
        name: 'מנהיגות והובלה',
        sourcesSummary: 'Smith et al. (2015), pp. 8–9, 203–208',
        topics: Object.freeze([
          Object.freeze({ title: 'Academic Leadership', source: 'Smith et al. (2015), pp. 8–9' }),
          Object.freeze({
            title: 'Leadership / Development / Transformation',
            source: 'Smith et al. (2015), pp. 203–208',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'סגנונות הובלה בהדרכה קלינית ובאקדמיה (מנהיגות מעצבת/טרנספורמטיבית, עסקת חליפין ושירותית).',
          goal: 'השראת מוטיבציה פנימית, פיתוח חזון מקצועי והובלת שינויי איכות בהוראה ובמחלקה.',
          field:
            'מדריך המעורר השראה ומחויבות מעבר לציות פורמלי לעומת ניהול המבוסס על תגמול וענישה בלבד.',
          role: 'לשמש מודל לחיקוי מוביל, לטפח צמיחה של המודרכים וליזום שיתוף פעולה אקדמי–קליני.',
          connection:
            'מכתיבה את האקלים הערכי והמקצועי שממנו נגזרים סגנון התקשורת ויכולות הקשר של המדריך.',
        }),
      }),
      Object.freeze({
        id: 'D2_C2',
        priorityOrder: 2,
        color: 'green',
        emoji: '🟩',
        name: 'תקשורת ויחסים בין־אישיים',
        sourcesSummary: "Smith et al. (2015), pp. 69–71; O'Connor (2015), Ch. 15",
        topics: Object.freeze([
          Object.freeze({ title: 'Communication', source: 'Smith et al. (2015), pp. 69–71' }),
          Object.freeze({
            title: 'Interpersonal Issues in Clinical Nursing Education',
            source: "O'Connor (2015), Ch. 15",
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'מיומנויות הקשבה פעילה, בהירות, ניהול קונפליקטים ושמירה על יחסי אמון וגבולות במפגש מדריך–לומד.',
          goal: 'יצירת סביבת הדרכה בטוחה פסיכולוגית המאפשרת שיח פתוח, התמודדות עם חרדה ולמידה מיטבית.',
          field: 'טיפול רגיש בסטודנט מבוהל או מתוסכל, ניהול מתחים עם הצוות ותיווך ציפיות ברור.',
          role: 'לאזן תמיכה ואמפתיה עם גבולות מקצועיים, לנהל קונפליקטים ישירות ובכבוד ולמנוע איום פסיכולוגי.',
          connection:
            'מגשרת בין סגנון המנהיגות של המדריך לבין העצמת הלומד והאינטליגנציה הרגשית בקשר.',
        }),
      }),
      Object.freeze({
        id: 'D2_C3',
        priorityOrder: 3,
        color: 'pink',
        emoji: '🩷',
        name: 'יכולות המדריך בקשר עם הלומד',
        sourcesSummary: 'Smith et al. (2015), pp. 30–32, 121–126',
        topics: Object.freeze([
          Object.freeze({ title: 'Art of Nursing', source: 'Smith et al. (2015), pp. 30–32' }),
          Object.freeze({
            title: 'Emotional Intelligence',
            source: 'Smith et al. (2015), pp. 121–123',
          }),
          Object.freeze({ title: 'Empowerment', source: 'Smith et al. (2015), pp. 123–125' }),
          Object.freeze({ title: 'Engagement', source: 'Smith et al. (2015), pp. 125–126' }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'אינטליגנציה רגשית (EI), העצמה (Empowerment), מעורבות (Engagement) ואמנות הסיעוד כממדים אנושיים בהדרכה.',
          goal: 'חיזוק המסוגלות העצמית, הוויסות הרגשי והמעורבות הפעילה של הסטודנט והמדריך כאחד.',
          field:
            'זיהוי הצפה רגשית בקרב סטודנט, ויסות כעס עצמי של המדריך ומתן בחירה ואחריות מדורגת ללומד.',
          role: 'להעניק מרחב מוגן לביטוי, לחזק תחושת משמעות ומסוגלות ולתרגם רגשות לצמיחה מקצועית.',
          connection:
            'בונות את הקשר הבין-אישי המיטיב ומכשירות את הקרקע לחונכות והתפתחות מקצועית מתמשכת.',
        }),
      }),
      Object.freeze({
        id: 'D2_C4',
        priorityOrder: 4,
        color: 'blue',
        emoji: '🟦',
        name: 'ליווי והתפתחות מקצועית',
        sourcesSummary: 'Smith et al. (2015), pp. 215–220',
        topics: Object.freeze([
          Object.freeze({
            title: 'Mentoring & Protégé Relationship',
            source: 'Smith et al. (2015), pp. 215–220',
          }),
          Object.freeze({
            title: 'Transition to Advanced Practice Role',
            source: 'Smith et al. (2015), pp. 218–220',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'יחסי חונכות מתמשכים (Mentoring / Protégé) וסוציאליזציה מקצועית בתהליכי מעבר לתפקידים מתקדמים.',
          goal: 'טיפוח זהות מקצועית, צמיחה ארוכת-טווח והמשכיות מצוינות בסיעוד מעבר לרמת המשימה הבודדת.',
          field:
            'ליווי של מתלמד או אחות במעבר תפקיד באמצעות עצה, פתיחת דלתות, תמיכה רגשית והכוונה מקצועית.',
          role: 'מעבר מפיקוח משימתי קצר-טווח לשותפות ארוכת-טווח לקידום קריירה וזהות מקצועית.',
          connection: 'מסכם את תחום המנהיגות: ממנהיג מעצב ותקשורתי אל חונך המטפח את דור ההמשך.',
        }),
      }),
    ]),
  }),
  Object.freeze({
    id: 'D3',
    order: 3,
    weight: 20,
    name: 'תיווך ערכי ליבת המקצוע, עקרונות, חוקים ונהלים רלוונטיים',
    shortName: 'ערכים, אתיקה וחוקים',
    connectionSummary:
      'ערכי המקצוע והתנהגות מקצועית → התנהגות לא תקינה/בטיחותית → כשירות אתית ותרבותית → חוק וקוד אתי',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D3_C1',
        priorityOrder: 1,
        color: 'yellow',
        emoji: '🟨',
        name: 'ערכים והתנהגות מקצועית',
        sourcesSummary: 'Smith et al. (2015), pp. 2–12, 44–45, 48–51, 225–227',
        topics: Object.freeze([
          Object.freeze({
            title: 'Academic Dishonesty / Integrity / Misconduct',
            source: 'Smith et al. (2015), pp. 2–12',
          }),
          Object.freeze({ title: 'Caring', source: 'Smith et al. (2015), pp. 44–45' }),
          Object.freeze({ title: 'Civility', source: 'Smith et al. (2015), pp. 48–51' }),
          Object.freeze({ title: 'Moral Integrity', source: 'Smith et al. (2015), pp. 225–227' }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'ערכי היסוד של הסיעוד והחינוך הקליני: יושרה אקדמית ומוסרית, אכפתיות (Caring) ואדיבות הדדית (Civility).',
          goal: 'הבטחת אמינות התיעוד והעשייה, כבוד לאדם המטופל ולעמיתים ומניעת שחיקה מוסרית.',
          field:
            'סטודנט המפגין אמפתיה וכבוד כלפי מטופל ומלוויו, או לחלופין חשד להעתקה וזיוף רשומות.',
          role: 'להדגים אכפתיות ואדיבות בעקביות, לדרוש שקיפות ואמינות ולטפל בתקיפות ובכבוד בחוסר יושרה.',
          connection:
            'מגדירים את הנורמות שמהן ניתן לזהות ולהתמודד עם הפרות התנהגות ובטיחות במקבץ הבא.',
        }),
      }),
      Object.freeze({
        id: 'D3_C2',
        priorityOrder: 2,
        color: 'green',
        emoji: '🟩',
        name: 'התנהגויות לא תקינות ולא בטיחותיות',
        sourcesSummary: 'Smith et al. (2015), pp. 40–42, 61–62, 109–112, 251–253, 283–285, 360–361',
        topics: Object.freeze([
          Object.freeze({ title: 'Bullying', source: 'Smith et al. (2015), pp. 40–42' }),
          Object.freeze({
            title: 'Clinical Remediation',
            source: 'Smith et al. (2015), pp. 61–62',
          }),
          Object.freeze({
            title: 'Disruptive Behavior',
            source: 'Smith et al. (2015), pp. 109–112',
          }),
          Object.freeze({ title: 'Patient Safety', source: 'Smith et al. (2015), pp. 251–253' }),
          Object.freeze({
            title: 'Quality and Safety (QSEN)',
            source: 'Smith et al. (2015), pp. 283–285',
          }),
          Object.freeze({ title: 'Student Cheating', source: 'Smith et al. (2015), pp. 360–361' }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'זיהוי ומניעה של אלימות אופקית/בריונות, התנהגות משבשת, מרמה אקדמית וסיכוני בטיחות (QSEN / Just Culture).',
          goal: 'שמירה בלתי מתפשרת על בטיחות המטופל ויצירת תרבות של דיווח שקוף על שגיאות ו"כמעט ונפגע".',
          field:
            'עצירת סטודנט לפני מתן מינון שגוי או הפרת סטריליות, התערבות בהערות מקניטות מצוות או זיוף עבודה.',
          role: 'להתערב מיידית בעת סכנה, להנחות דיווח לאירוע חריג בצורה עניינית ולא ענישתית ולבלום התעמרות.',
          connection:
            'ממחיש מהי פגיעה בערכים ובבטיחות ומוביל לכשירויות האתיות והכלים החוקיים להתמודדות עמן.',
        }),
      }),
      Object.freeze({
        id: 'D3_C3',
        priorityOrder: 3,
        color: 'pink',
        emoji: '🩷',
        name: 'כשירויות להתמודדות עם סוגיות מקצועיות ואתיות',
        sourcesSummary: 'Smith et al. (2015), pp. 87–94, 131–135',
        topics: Object.freeze([
          Object.freeze({
            title: 'Cultural Awareness / Competency / Diversity / Safety',
            source: 'Smith et al. (2015), pp. 87–94',
          }),
          Object.freeze({
            title: 'Ethical Decision Making + Ethics',
            source: 'Smith et al. (2015), pp. 131–135',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'כשירות ובטיחות תרבותית (Cultural Safety/Competency) לצד מיומנות בקבלת החלטות בדילמות אתיות.',
          goal: 'הקניית טיפול שוויוני ומכבד שונות ללא אתנוצנטריות וניהול מובנה של קונפליקטים ערכיים.',
          field:
            'מטופל מתרבות זרה, קונפליקט בין אוטונומיית המטופל לחובת מניעת נזק או סירוב לטיפול מסיבות אישיות.',
          role: 'להוביל זיהוי העובדות והערכים המתנגשים, לשקף דעות קדומות ולתרגל קבלת החלטות אתיות.',
          connection: 'מעניק למדריך ולסטודנט את השפה המקצועית ליישום החוקים והקוד האתי במצבי אמת.',
        }),
      }),
      Object.freeze({
        id: 'D3_C4',
        priorityOrder: 4,
        color: 'blue',
        emoji: '🟦',
        name: 'חוקים וקוד אתי',
        sourcesSummary:
          'חוק למניעת הטרדה מינית (תשנ"ח–1998); חוק למניעת אלימות במוסדות רפואיים (תשע"א–2011); הקוד האתי לאחיות ואחים בישראל (2018)',
        topics: Object.freeze([
          Object.freeze({ title: 'חוק למניעת הטרדה מינית', source: 'תשנ"ח–1998' }),
          Object.freeze({ title: 'חוק למניעת אלימות במוסדות רפואיים', source: 'תשע"א–2011' }),
          Object.freeze({
            title: 'הקוד האתי של האחיות והאחים בישראל',
            source: 'לשכת הסתדרות האחיות והאחים (2018)',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'המסגרת החוקית והנורמטיבית המחייבת בישראל: איסור הטרדה מינית, סמכויות מניעת אלימות במוסד רפואי ושלושת פרקי הקוד האתי.',
          goal: 'הגנה משפטית ומקצועית על סטודנטים, מטופלים וצוותים והבהרת חובות חוקיות (סודיות, גילוי, סמכות מנהל המוסד).',
          field:
            'דיווח של סטודנטית על הצעות חוזרות מאח במחלקה, השחתת רכוש/אלימות מצד מלווה או בקשת מידע חסוי ממעסיק.',
          role: 'להכיר את המסלולים המחייבים בחוק (פנייה לממונה להטרדה מינית, תיעוד ומנהל המוסד) ולתווך את כללי הקוד האתי.',
          connection: 'מעגן בחקיקה ובאתיקה הלאומית את כל ערכי ההתנהגות והבטיחות של תחום 3.',
        }),
      }),
    ]),
  }),
  Object.freeze({
    id: 'D4',
    order: 4,
    weight: 9,
    name: 'ניהול, תכנון ותיאום ההתנסות בשדה הקליני',
    shortName: 'ניהול ההתנסות הקלינית',
    connectionSummary:
      'מסגרת ההתנסות ותיאום בשדה → סטודנטים בסיכון → כשירות בין-מקצועית → המדריך ותפקידו',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D4_C1',
        priorityOrder: 1,
        color: 'yellow',
        emoji: '🟨',
        name: 'מסגרת ההדרכה',
        sourcesSummary:
          "Smith et al. (2015), pp. 13–14; O'Connor (2015), Ch. 2 & Ch. 8 (Academic Partnership, Managing Clinical Setting)",
        topics: Object.freeze([
          Object.freeze({
            title: 'Academic Partnership',
            source: 'Smith et al. (2015), pp. 13–14',
          }),
          Object.freeze({
            title: 'The Changing Environment of Clinical Education',
            source: "O'Connor (2015), Ch. 2",
          }),
          Object.freeze({
            title: 'Organizing & Managing Instruction in Clinical Setting',
            source: "O'Connor (2015), Ch. 8",
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'ניהול הסביבה הקלינית, תיאום עם האקדמיה וצוות המחלקה, אוריינטציה, לוחות זמנים ובחירת מטופלים.',
          goal: 'יצירת רצף הדרכתי מאורגן, בטוח ומותאם לסילבוס ולשינויים במערכת הבריאות.',
          field:
            'מפגש הכנה לפני ההתנסות, חלוקת מטופלים התואמת לרמת השנה ותיאום צמידות מול האחות האחראית.',
          role: 'לדרוש מראש סילבוס ומטרות, להוביל אוריינטציה ברורה, ליישר קו עם צוות המחלקה ולוודא תנאי למידה.',
          connection: 'מכינה את התשתית השדה-קלינית המאפשרת לאתר לומדים בסיכון ולנהל עבודת צוות.',
        }),
      }),
      Object.freeze({
        id: 'D4_C2',
        priorityOrder: 2,
        color: 'green',
        emoji: '🟩',
        name: 'סטודנטים בסיכון',
        sourcesSummary: 'Smith et al. (2015), pp. 178–179, 306–307, 309–311',
        topics: Object.freeze([
          Object.freeze({
            title: 'High-Risk Students',
            source: 'Smith et al. (2015), pp. 178–179',
          }),
          Object.freeze({ title: 'Risk Assessment', source: 'Smith et al. (2015), pp. 306–307' }),
          Object.freeze({ title: 'Risk for Failure', source: 'Smith et al. (2015), pp. 309–311' }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'זיהוי מוקדם של סטודנטים בסיכון גבוה לכישלון או לנשירה (כולל לומדים לא-מסורתיים, קשיי קשב, חרדה כרונית ועומס).',
          goal: 'התערבות פדגוגית ותמיכתית מוקדמת המשמרת סטודנטים מוכשרים מבלי להתפשר על סטנדרט הבטיחות.',
          field: 'סטודנט המתקשה עקבית בהתארגנות או בחישוב מינונים תחת לחץ זמן ומציג דפוסי הימנעות.',
          role: 'לערוך הערכת סיכון מובנית, להתאים אסטרטגיות למידה ותמיכה ולתאם מראש מול רכזת הקורס.',
          connection:
            'מוביל מניהול כללי של הקבוצה לאיתור מוקדם ומעקב פרטני לפני מעבר לכישלון קליני בתחום 5.',
        }),
      }),
      Object.freeze({
        id: 'D4_C3',
        priorityOrder: 3,
        color: 'pink',
        emoji: '🩷',
        name: 'כשירות',
        sourcesSummary:
          'Smith et al. (2015), pp. 194–199 (Interprofessional Communication & Education)',
        topics: Object.freeze([
          Object.freeze({
            title: 'Interprofessional Communication',
            source: 'Smith et al. (2015), pp. 194–196',
          }),
          Object.freeze({
            title: 'Interprofessional Education (IPE)',
            source: 'Smith et al. (2015), pp. 197–199',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'תקשורת בין-מקצועית ולמידה משותפת עם מקצועות הבריאות השונים (CRM / תרבות עמיתנות).',
          goal: 'שיפור הבטיחות, תיאום הטיפול והבנה הדדית של תפקידי הצוות הרב-מקצועי.',
          field:
            'תיאום ביקור רופאים עם סטודנטים, דיווח מובנה בין סיעוד, רפואה, פיזיותרפיה ורוקחות.',
          role: 'להנחות דיווח ענייני ומכבד בצוות, לתרגל סימולציות צוותיות ולשמש גשר מול רופאים ואחיות.',
          connection: 'מרחיב את כשירות הלומד מעבר לטיפול הפיזי אל עבודה אינטגרטיבית במחלקה.',
        }),
      }),
      Object.freeze({
        id: 'D4_C4',
        priorityOrder: 4,
        color: 'blue',
        emoji: '🟦',
        name: 'המדריך ותפקידו',
        sourcesSummary: "Smith et al. (2015), pp. 59–60, 261–264; O'Connor (2015), Ch. 1 & Ch. 3",
        topics: Object.freeze([
          Object.freeze({ title: 'Clinical Preceptor', source: 'Smith et al. (2015), pp. 59–60' }),
          Object.freeze({ title: 'Precepting', source: 'Smith et al. (2015), pp. 261–264' }),
          Object.freeze({
            title: 'Goals of Clinical Nursing Education',
            source: "O'Connor (2015), Ch. 1",
          }),
          Object.freeze({
            title: 'Entering the Instructional Role',
            source: "O'Connor (2015), Ch. 3",
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'מהות תפקיד המדריך הקליני/הפריספטור, מטרות ההתנסות והמעבר מתפקיד קלינאי בלבד לתפקיד קלינאי-מחנך.',
          goal: 'איזון אחריות כפולה (בטיחות המטופל + למידת הסטודנט) והגשמת מטרות ההכשרה בשדה.',
          field:
            'שמירה על גבולות תפקיד, השגחה מותאמת (Supervisor), זמינות לשאלות ומודלינג של שיקול דעת מקצועי.',
          role: 'לתכנן, להנחות, להגן, לווסת עומסים ולעמוד כמגשר אמיץ בין צורכי הלמידה למציאות המחלקתית.',
          connection:
            'אורז את כל מרכיבי השדה לכדי תפקידו הכולל של המדריך כמנהל חוויית הלמידה הקלינית.',
        }),
      }),
    ]),
  }),
  Object.freeze({
    id: 'D5',
    order: 5,
    weight: 9,
    name: 'משוב והערכה',
    shortName: 'משוב והערכה',
    connectionSummary:
      'הערכה קלינית והערכה עצמית → מתן ציון אובייקטיבי → זיהוי קושי, Remediation / Unsafe Student',
    clusters: Object.freeze([
      Object.freeze({
        id: 'D5_C1',
        priorityOrder: 1,
        color: 'yellow',
        emoji: '🟨',
        name: 'הערכה קלינית',
        sourcesSummary: 'Smith et al. (2015), pp. 136–143, 317–320',
        topics: Object.freeze([
          Object.freeze({
            title: 'Evaluation (Clinical / Competencies / Student)',
            source: 'Smith et al. (2015), pp. 136–143',
          }),
          Object.freeze({
            title: 'Self-Evaluation & Measurement',
            source: 'Smith et al. (2015), pp. 317–320',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'הערכה מעצבת ומסכמת, תצפית ישירה, תיעוד אנקדוטלי, מדידה תקפה ומהימנה והערכה עצמית של הסטודנט.',
          goal: 'מתן תמונת מצב אובייקטיבית ומדויקת ביחס ליעדי הסילבוס והצגת פערים בזמן אמת לשיפור.',
          field:
            'הצגת טופס ההערכה ביום הראשון, משוב שוטף ספציפי ומבוסס-עובדות ושיתוף הלומד בהערכתו העצמית.',
          role: 'לאסוף נתונים ממקורות מגוונים, להימנע מהשוואה בין סטודנטים ולנסח משוב מתקן ממוקד-התנהגות.',
          connection: 'מציב את תשתית הראיות ההכרחית הן למתן ציון הוגן והן לטיפול אמין בכישלון.',
        }),
      }),
      Object.freeze({
        id: 'D5_C2',
        priorityOrder: 2,
        color: 'green',
        emoji: '🟩',
        name: 'כישלון, קושי ובטיחות',
        sourcesSummary: 'Smith et al. (2015), pp. 57–58, 292–294, 385–387',
        topics: Object.freeze([
          Object.freeze({ title: 'Clinical Failure', source: 'Smith et al. (2015), pp. 57–58' }),
          Object.freeze({ title: 'Remediation', source: 'Smith et al. (2015), pp. 292–294' }),
          Object.freeze({ title: 'Unsafe Student', source: 'Smith et al. (2015), pp. 385–387' }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'התמודדות מובנית והוגנת עם סטודנט מתקשה או לא-בטיחותי (Unsafe Student), תוכנית תיקון (Remediation) והכשלה קלינית.',
          goal: 'מתן הזדמנות הוגנת וברורה לתיקון כשלים תוך עצירה מיידית של סיכון למטופלים.',
          field:
            'תיעוד ענייני של אירועים, בניית חוזה למידה עם יעדי SMART, אזהרה בזמן והפסקת התנסות בעת סיכון.',
          role: 'לזהות פערים מוקדם, לתעד אובייקטיבית, לעמוד בפני הטיית רחמנות ולא להסס להכשיל כשנשקפת סכנה.',
          connection: 'מתרגם את ממצאי ההערכה הקלינית לתוכנית תיקון או החלטת כישלון מתועדת.',
        }),
      }),
      Object.freeze({
        id: 'D5_C3',
        priorityOrder: 3,
        color: 'pink',
        emoji: '🩷',
        name: 'ציונים',
        sourcesSummary: 'Smith et al. (2015), pp. 163–170',
        topics: Object.freeze([
          Object.freeze({ title: 'Grade Inflation', source: 'Smith et al. (2015), pp. 163–165' }),
          Object.freeze({ title: 'Grading', source: 'Smith et al. (2015), pp. 166–168' }),
          Object.freeze({
            title: 'Grading Clinical Practice',
            source: 'Smith et al. (2015), pp. 168–170',
          }),
        ]),
        fiveQuestions: Object.freeze({
          what: 'מנגנוני מתן ציון בשדה הקליני (כמותי מול עובר/לא עבר), מחוונים אובייקטיביים ותופעת אינפלציית הציונים.',
          goal: 'הבטחת תקפות והוגנות הציונים, צמצום הטיית הילה וסלחנות (Leniency) ושמירה על משמעות הערכת המעבר.',
          field:
            'הימנעות מהענקת ציונים מנופחים מתוך אי-נעימות ומענה מקצועי מבוסס-רובריקה לסטודנט שערער על ציונו.',
          role: 'להיצמד לקריטריונים אחידים וברורים מראש, להפריד בין חיבה אישית לביצוע מקצועי ולהגן על רמת המקצוע.',
          connection: 'מבטיח שהשלב המסכם של ההערכה משקף את הכשירות האמיתית של הבוגר.',
        }),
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

export const TOTAL_CATALOG_QUESTIONS = 570;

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
