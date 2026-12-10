# Changelog

All notable changes to the **Clinical Preceptorship Nursing Exam Simulator** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.12.3] - 2026-12-10

### Improved

- **Pedagogical Explanation Upgrade on `q_161` (Avital Report `4aBGKqWM3wqwfyAvDNrw`)**:
  - Kept the authentic `4.6.18` stem (`"מה המכשול העיקרי בקרב סטודנטים מרקע אתני שונה?"`), all 4 options, and `correctIndex: 0` (`"קושי בתקשורת"`) verbatim while upgrading `shortExplanation` and `detailedExplanation`.
  - Clarified explicitly that intercultural communication barriers extend beyond language fluency (covering non-verbal codes, communication with clinical authority, feedback interpretation, and clinical terminology) and added per-distractor bullets with verbatim option prefixes explaining why social difficulty (`"קושי חברתי"`) is secondary.
  - Rebuilt & AES-256-GCM re-encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json) + [`app/data/questions-demo.json`](app/data/questions-demo.json) and bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.12.3`.

---

## [2.12.2] - 2026-12-10

### Improved & Fixed

- **Split Option Card Layout with Full-Height `פסול` Rail & Eliminated-Option Safety Lock (Mobile Galaxy S25 Mis-Tap Fix)**:
  - **Eliminated Accidental Answer Reveals in Exam & Study Modes ([`study-view.js`](app/js/features/study/study-view.js), [`exam-view.js`](app/js/features/exam/exam-view.js), [`events.js`](app/js/core/events.js), [`exam.css`](app/styles/features/exam.css), [`buttons.css`](app/styles/components/buttons.css))**: Refactored `.option-item` from a single clickable box containing a small nested corner circle into two physically separated zones: `.option-select-area` (the answer text & letter badge on the right) and a non-clickable `5–6px` vertical divider/buffer + flush full-height `.option-eliminate-rail` containing `.btn-eliminate-option` on the far left (with the `פסול`/`בטל` label kept visible even below `420px`). Zero answer-card padding exists above, below, or outside the eliminate rail on Samsung Galaxy S25 (`360px`–`412px`) and `320px` viewports.
  - **Study-Mode Eliminated-Option Lock ([`study-controller.js`](app/js/features/study/study-controller.js))**: Tapping the text of an already crossed-out (`eliminated`) option in Study Mode no longer immediately submits and reveals the answer; a friendly toast reminds the user to tap `↩` (`בטל`) first if they want to select it.
  - Bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.12.2` and added DOM + E2E tests in [`study-filters.test.js`](tests/dom/study-filters.test.js), [`accessibility.spec.js`](tests/e2e/accessibility.spec.js), [`characterization.spec.js`](tests/e2e/characterization.spec.js), and [`responsive-stress.spec.js`](tests/e2e/responsive-stress.spec.js).

---

## [2.12.1] - 2026-12-10

### Fixed

- **Distractor Clarity & Shuffled-Explanation Alignment (`q_935`, `q_759`, `q_811` & 56 Active Explanations)**:
  - Resolved Avital's report on `q_935` (`DK0ejnBbmRX388oHY8aC`): restored explicit exclusivity in Option 3 (`"להגביל את שיבוץ הסטודנטים... תוך הימנעות משיבוץ למטופלים מרקע דומה"`) and prefixed all 3 `• ניתוח המסיחים:` bullets with verbatim opening quotes of each distractor (`correctIndex: 1` unchanged).
  - Fixed two sibling `v2.10.0` over-softened distractors (`q_759` Options 2–3 and `q_811` Option 3) with verbatim quoted distractor explanations while keeping `correctIndex` unchanged.
  - Stripped stale hardcoded parenthesized option numbers (`(אפשרות 1)`–`(אפשרות 4)`) across all `56` affected active explanations so explanations never clash with shuffled `א/ב/ג/ד` order, and added a hardcoded-option-number regression guard in [`tests/data/questions.schema.test.js`](tests/data/questions.schema.test.js).
  - Rebuilt & AES-256-GCM re-encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json) + [`app/data/questions-demo.json`](app/data/questions-demo.json) and bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.12.1`.

---

## [2.12.0] - 2026-12-10

### Added

- **Save Last Completed Exam & Rewatch Anytime with Flagged Review Filters**:
  - **Cross-Device Snapshot Persistence ([`exam-session.js`](app/js/domain/exam-session.js), [`shuffle.js`](app/js/domain/shuffle.js), [`sync-merge.js`](app/js/domain/sync-merge.js), [`storage.js`](app/js/core/storage.js), [`cloud-sync.js`](app/js/services/cloud-sync.js), [`firestore.rules`](firestore.rules))**: Compactly persists each user's most recent completed exam (`lastCompletedExam`, schemaVersion 2 compatible) including `completedAt`, exam type (`isBlueprint`, `isSavedExam`, `savedExamId`, `savedExamTitle`), `scorePct`, `correctCount`, `totalCount`, `questionIds`, `userAnswers`, flagged indices (`flagged`), and shuffled option permutations (`optionOrders`) across both `localStorage` and Cloud Firestore with `lastResetAt`-aware latest-wins merge and zero breaking changes to existing stats/mistakes/saved-exam records.
  - **Exam Setup Rewatch Card & Results Review Filters ([`app/index.html`](app/index.html), [`exam-view.js`](app/js/features/exam/exam-view.js), [`exam-controller.js`](app/js/features/exam/exam-controller.js), [`exam.css`](app/styles/features/exam.css), [`badges.css`](app/styles/components/badges.css), [`main.js`](app/js/main.js))**: Added `#lastExamSummaryCard` on Exam Setup showing exam date, score, and flagged count with one-tap `#btnRewatchLastExam` ("צפה בתוצאות"), plus `#examReviewFilters` (`הכל` / `✖ שגיאות` / `★ מסומנות`) and `.badge-flagged` ("★ סומן לעיון") indicators in Exam Results Review.
- **Unseen Questions Transparency & Optional Unseen-Only Exam Mode**:
  - **Unseen-First / Unseen-Only Exam Selection ([`question-pool.js`](app/js/domain/question-pool.js), [`exam-session.js`](app/js/domain/exam-session.js), [`exam-controller.js`](app/js/features/exam/exam-controller.js), [`app/index.html`](app/index.html), [`main.js`](app/js/main.js))**: Displays live active non-quarantined unseen question counts in `#examUnseenCount` and `#examBlueprintNotice`, lets approved users filter strictly to `UNSEEN_ONLY` (`🆕 חדשות בלבד`) alongside default `PREFER_UNSEEN` (`עדיפות לחדשות`), and shows clear summary toasts whenever a Blueprint or Unseen-Only run mixes repeat items or adapts to available pool size.
  - Bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.12.0` and added Firestore rules, unit, integration, DOM, and E2E test coverage.

---

## [2.11.1] - 2026-12-08

### Fixed & Improved

- **Exam-Hard Distractor Explanation Alignment (`q_1123`–`q_1182`) & `q_1125` Clarification**:
  - Clarified `q_1125` Option 1 (`"לאשר לה לחקור את הפרוטוקול עצמאית ולהדריך את המטופל ללא בקרה צמודה..."`) so the absence of preceptor verification/supervision is explicit, and expanded its distractor rationale to explain directly why unsupervised protocol study + patient discharge teaching violates SDL safety when critical gaps were already identified (`correctIndex: 0` unchanged).
  - Updated all `180` distractor explanation bullets (`• ניתוח המסיחים:`) across all `60` Exam-Hard vignettes (`q_1123`–`q_1182`) to begin with a verbatim opening quote (`"..."`) of each corresponding wrong option, making it effortless to match explanations back to shuffled options.
  - Added an automated verbatim distractor-prefix integrity check in [`tests/data/questions.schema.test.js`](tests/data/questions.schema.test.js), rebuilt & AES-256-GCM re-encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json) + [`app/data/questions-demo.json`](app/data/questions-demo.json), and bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.11.1` with zero ID or answer-key changes.

---

## [2.11.0] - 2026-12-08

### Added

- **Phase 2: 60 Exam-Hard Clinical Judgment Vignettes & Difficulty Filter (`ALL` / `HARD`)**:
  - **60 New High-Difficulty Vignettes (`q_1123`–`q_1182`, `510 -> 570` active questions)**: Authored `60` multi-step clinical judgment and prioritization scenarios in the exact `40/22/20/9/9` Israeli Ministry of Health blueprint domain split (`24` in Domain 1, `13` in Domain 2, `12` in Domain 3, `6` in Domain 4, `5` in Domain 5) covering Israeli clinical preceptorship standards (Smith et al. 2015, O'Connor 2015, 2018 Ethical Code, Sexual Harassment Prevention Law 1998, and Medical Institutions Violence Law 2011) with balanced option lengths and zero breaking changes to any existing `q_001`–`q_1122` record.
  - **Difficulty Filter in Exam & Study Modes ([`question-pool.js`](app/js/domain/question-pool.js), [`exam-session.js`](app/js/domain/exam-session.js), [`study-session.js`](app/js/domain/study-session.js), [`exam-controller.js`](app/js/features/exam/exam-controller.js), [`study-controller.js`](app/js/features/study/study-controller.js), [`study-view.js`](app/js/features/study/study-view.js), [`exam-view.js`](app/js/features/exam/exam-view.js), [`main.js`](app/js/main.js))**: Added `examDifficulty` (`כל הרמות` vs. `🔥 שאלות אתגר`) in Exam Setup, `#btnStudyHardOnly` toggle and `#studyQDifficulty` (`🔥 רמה מתקדמת`) badge in Study Mode + Exam Results Review, `sessionStorage` Study filter persistence, and Guest Demo Mode lock parity.
  - Updated `TOTAL_CATALOG_QUESTIONS` to `570`, bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.11.0`, rebuilt & AES-256-GCM re-encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json) + [`app/data/questions-demo.json`](app/data/questions-demo.json), and added unit, DOM, storage, schema, CI-fixture, and E2E test coverage.

---

## [2.10.0] - 2026-12-08

### Improved & Added

- **Phase 1: Psychometric Distractor Hardening & Authentic Exam Simulation (Zero Breaking Changes)**:
  - **219-Question Distractor Hardening Pass**: Rewrote stub, length-biased, and giveaway wrong options (plus synchronized `• ניתוח המסיחים:` explanation bullets) across `219` active questions in `data-pipeline/source/clean_questions.json` while preserving 100% of all `510` active question IDs, stems, categories, domains, clusters, and `correctIndex` keys cleanly. Cut strict "longest option = correct" rate from `54%` down to `15.3%`, extreme option-length gaps from `24%` down to `0.2%`, and distractor-only giveaway cues from `18%` down to `0.0%`, rebuilt & AES-256-GCM re-encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json) + [`app/data/questions-demo.json`](app/data/questions-demo.json), and locked in a `<= 34%` psychometric length-bias guard in [`tests/data/questions.schema.test.js`](tests/data/questions.schema.test.js).
  - **Optional Government-Exam Countdown Timer ([`exam-session.js`](app/js/domain/exam-session.js), [`exam-controller.js`](app/js/features/exam/exam-controller.js), [`exam-view.js`](app/js/features/exam/exam-view.js), [`app/index.html`](app/index.html), [`exam.css`](app/styles/features/exam.css), [`store.js`](app/js/core/store.js), [`storage.js`](app/js/core/storage.js))**: Added optional `examTimerMode` (`NONE` default vs. `MOH_PACE` at `90` seconds/question — e.g., `150` min for a 100-question Blueprint Simulation, `15` min for 10 questions) with `#examTimerBadge` (`is-warning` `<= 10 min`, `is-critical` `<= 5 min`), `sessionStorage` reload persistence, and automatic submission when time expires.
  - **Live-Exam Source Hiding ([`exam-view.js`](app/js/features/exam/exam-view.js))**: Hid `#examQSource` during active exams to prevent source-recognition bias while surfacing the source metadata on Exam Results Review (`renderExamReviewList()`).
  - Bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.10.0` and added unit, storage, DOM, schema, and E2E test coverage.

---

## [2.9.0] - 2026-12-02

### Added

- **Personal Distractor Elimination ("Rule Out Wrong Option") Across Study & Exam Modes**:
  - Added per-question distractor elimination (`eliminated: {}` in `store.js`, `toggleEliminateStudyOption()` in [`app/js/domain/study-session.js`](app/js/domain/study-session.js), and `sessionStorage` serialization/restoration in [`app/js/core/storage.js`](app/js/core/storage.js)) so students can strike through wrong options in **Study Mode** just like in **Exam Mode**.
  - Added accessible `.btn-eliminate-option` controls to unanswered options in [`app/js/features/study/study-view.js`](app/js/features/study/study-view.js) wired via [`study-controller.js`](app/js/features/study/study-controller.js) and [`main.js`](app/js/main.js); once a Study question is answered, the elimination button clears cleanly so revealed feedback and explanations stay unobstructed.
  - Upgraded `.btn-eliminate-option` in [`app/styles/components/buttons.css`](app/styles/components/buttons.css) and [`app/styles/features/exam.css`](app/styles/features/exam.css) across all viewports (`✕ פסול` / `↩ בטל` pill on desktop/tablet/landscape mobile with `>= 44x44px` hit areas, and a crisp `44x44px` circular icon button on ultra-narrow `<= 420px` screens with `overflow-wrap: anywhere` preventing overlap).
  - Added automated unit, storage, DOM, and cross-viewport E2E tests in [`tests/unit/study-session.test.js`](tests/unit/study-session.test.js), [`tests/integration/storage.test.js`](tests/integration/storage.test.js), [`tests/dom/study-filters.test.js`](tests/dom/study-filters.test.js), [`tests/e2e/responsive-stress.spec.js`](tests/e2e/responsive-stress.spec.js), and [`tests/e2e/characterization.spec.js`](tests/e2e/characterization.spec.js); bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.9.0`.

---

## [2.8.3] - 2026-12-02

### Improved

- **Active-Pool Consistent Section Counts, Coverage vs. Accuracy Clarity & Mobile UX Polish**:
  - **Unified Active-Pool Counts ([`app/js/domain/stats.js`](app/js/domain/stats.js), [`learning-map-view.js`](app/js/features/study/learning-map-view.js), [`stats-view.js`](app/js/features/stats/stats-view.js))**: Scoped domain & cluster section counts on both the Guided Learning Map and Statistics dashboard strictly to the active practice pool (excluding questions quarantined inside Saved Exams) so every cluster card matches Study Mode's question count 1-to-1, while displaying `(+N שמורות במבחן)` whenever saved exams lock additional items.
  - **Plain-Language Separation of Coverage vs. Cumulative Accuracy**: Separated unique question coverage (`N שאלות לתרגול` / `כוסו X/N שאלות שונות`) onto its own clear row above cumulative accuracy (`דיוק מצטבר: C/T תשובות`), and added an automatic info note (`ℹ️ מעקב "שאלות שונות" החל מהעדכון האחרון; תשובות עבר נכללות בדיוק המצטבר.`) only when historical `total` answers exceed post-`v2.8.0` per-question attempts.
  - **Study Filter Counts, Full-Width Mobile Select & Live Status Pill ([`study-view.js`](app/js/features/study/study-view.js), [`study.css`](app/styles/features/study.css), [`router.js`](app/js/core/router.js), [`study-controller.js`](app/js/features/study/study-controller.js))**: Added active question counts to every domain, cluster, and category option in `#studyCategoryFilter`, stacked `.study-filters` vertically on viewports `<= 640px` so cluster names never truncate, synced `#mobileSectionText` immediately on Learning Map and cluster switches, and bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.8.3`.

---

## [2.8.2] - 2026-12-02

### Fixed

- **Mobile Catalog Unlock Race, Actionable Recovery Banner & Service Worker Timeout**:
  - **Eliminated Boot-vs-Auth Unlock Race ([`app/js/main.js`](app/js/main.js))**: Preserved `approved` status during the `CHECKING` phase whenever an in-session catalog is unlocked or matching cached approval exists (`cachedApproval`), preventing `resolveCloudAuthorization` from aborting in-flight optimistic decryption mid-boot and leaving `#totalQuestionsHeader` / Study Mode frozen at `טוען מאגר שאלות...` (`0/0`). Deduplicated concurrent `unlockFullCatalogWithKey()` calls, added automatic 1-retry on transient failure, auto-retry on `online` / remote merge, and guaranteed `bootstrapDemoFallbackIfEmpty()` recovery if unlock fails while `allQuestions` is empty.
  - **Approved-User Unlock Recovery Banner ([`app/js/features/auth/demo-banner-view.js`](app/js/features/auth/demo-banner-view.js), [`app/styles/features/report-issue.css`](app/styles/features/report-issue.css))**: Instead of silently hiding `#demoModeBanner` when an approved non-admin student's full catalog download/decryption fails (locking Learning Map buttons without explanation), now displays `.is-unlock-error` with a 1-tap `🔄 טען את המאגר המלא מחדש` button (`#btnRetryCatalogUnlock`) while keeping the banner hidden during normal background decryption.
  - **4-Second Service Worker Network Timeout & Parallel Access Lookup ([`app/sw.js`](app/sw.js), [`app/js/services/access-control-service.js`](app/js/services/access-control-service.js))**: Added a 4-second timeout in `networkFirstWithCache()` so stalled mobile cellular requests immediately fall back to Cache Storage while updating cache in the background, parallelized `/app_config/contact` and `/allowed_users` reads in `checkUserAccess()`, and bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.8.2`.
  - **Automated Regression Coverage**: Added DOM and E2E tests in [`tests/dom/auth-view.test.js`](tests/dom/auth-view.test.js) and [`tests/e2e/access-control.spec.js`](tests/e2e/access-control.spec.js).

---

## [2.8.1] - 2026-12-02

### Security & Reliability

- **4-Layer Anti-Data-Loss Hardening**:
  - **Firestore Server-Side Monotonicity Guard ([`firestore.rules`](firestore.rules))**: Added `isExplicitStatsReset()` and `isMonotonicUserStatsUpdate()` on `/users/{userId}` `update` rules to block non-reset writes that shrink `totalAnswered`, `totalCorrect`, `examsCompleted`, or `questionAttempts.size()`, unless `lastResetAt` strictly increases via an explicit Stats Reset.
  - **Cloud-Sync Hydration Latch ([`app/js/services/cloud-sync.js`](app/js/services/cloud-sync.js))**: Added per-UID `hasHydratedFromCloud` / `hydrateUserDoc()` gating so `pushNow()` and `schedulePush()` defer cloud writes until initial Firestore hydration (`getDoc` or `onSnapshot`) completes, preventing a fresh device or transient read failure from overwriting cloud stats; removed `{ merge: true }` on explicit `resetCloudData()` so nested stat maps clear cleanly.
  - **Automatic Safe Backfill ([`app/js/domain/sync-merge.js`](app/js/domain/sync-merge.js), [`app/js/core/storage.js`](app/js/core/storage.js))**: Added `backfillQuestionAttemptsFromMistakes()` to safely infer minimum per-question attempt floors (`1` for active mistakes, `2` for previously mastered `removed: true` entries, strictly excluding entries at/before `lastResetAt`) when upgrading pre-`v2.8.0` payloads.
  - **Anti-Data-Loss Automated Tests**: Added regression coverage across [`tests/unit/sync-merge.test.js`](tests/unit/sync-merge.test.js), [`tests/integration/storage.test.js`](tests/integration/storage.test.js), [`tests/integration/cloud-sync-resilience.test.js`](tests/integration/cloud-sync-resilience.test.js), and [`tests/integration/firestore-rules.test.js`](tests/integration/firestore-rules.test.js); bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.8.1`.

---

## [2.8.0] - 2026-12-02

### Added

- **Per-Question Practice Counter, Unanswered-First Smart Ordering & True Unique Coverage**:
  - Added optional `userStats.questionAttempts` counter map (`{ [questionId]: count }`) across `store.js`, `storage.js`, `sync-merge.js`, `stats.js`, `cloud-sync.js`, and [`firestore.rules`](firestore.rules) (`isValidUserStats`), synced with monotonic `Math.max` per question and cleared cleanly on `lastResetAt` resets.
  - Counted attempts from both **Study Mode** (live on answer) and **Exam Mode** (on submit for answered questions only).
  - Implemented `orderQuestionsByAttempts()` in [`app/js/domain/shuffle.js`](app/js/domain/shuffle.js) so Study Mode decks (across all domains, clusters, categories, mistakes, and wrap-around) and Exam Mode / `BLUEPRINT_100` selection prioritize unanswered (`0`) and least-practiced questions first while shuffling within each tier.
  - Displayed practice count badges (`🆕 טרם תורגלה` / `🔁 תורגלה פעם 1` / `🔁 תורגלה N פעמים`) in Study Mode and Exam Results Review (kept hidden during live active exams), added Study Mode header unseen pill (`🆕 X חדשות` / `✅ כולן תורגלו`), and surfaced true unique question coverage (`כוסו X/Y`) on the Guided Learning Map and Statistics domain breakdown.
  - Bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.8.0`.

---

## [2.7.1] - 2026-11-29

### Fixed

- **Clarified `q_065` Stem & Syllabus Citations (`8TqL8G6gCYxeXtpkPLut`)**:
  - Updated `q_065` stem to explicitly define the role as `מפקח/משגיח בשדה הקליני (Supervisor)` and added O'Connor (2015, Ch. 3) alongside Smith et al. (2015, pp. 57–58, 252, 385–387) plus structured bulleted distractor explanations.
  - Rebuilt and re-encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json) and bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.7.1`.

---

## [2.7.0] - 2026-11-29

### Added

- **Priority 3 Syllabus Gap Closure — 43 New Smith (2015)-Grounded MCQs (`467 -> 510` Active, `1,079 -> 1,122` Master)**:
  - Authored and validated 43 new clinical-vignette and concept-level Hebrew questions (`q_1080`–`q_1122`) grounded strictly in Smith, Carpenter & Fitzpatrick (2015), _Encyclopedia of Nursing Education_, filling all previously zero-coverage and thin syllabus topics (`Academic Leadership`, `Academic Partnerships / DEU`, `Art and Reflection`, `Art of Nursing`, `Clinical Remediation`, `Concept Maps`, `Decision Case Method`, `Engagement`, `Interprofessional Communication / TeamSTEPPS / IPE`, `Mentoring / Protégé / Transition`, `Moral Integrity`, `Risk Assessment / RAPSS / Risk for Failure`, `Self-Directed Learning`, `Self-Evaluation & Measurement`, `Student Cheating`, and `Transformative Learning`).
  - Lifted every thin cluster across all 5 domains to **`>= 10` active questions** (`D4_C3` 3→10, `D2_C4` 4→10, `D4_C2` 10→13, `D4_C1` 12→15, `D2_C1` 14→19), boosting Domain 2 from 51→65 and Domain 4 from 45→58, while tagging all 4 new focused-practice sets (`< 20` items each) cleanly outside Saved Exams' full-exam reconstruction filter.
  - Updated `TOTAL_CATALOG_QUESTIONS = 510` in [`app/js/config.js`](app/js/config.js), [`app/index.html`](app/index.html), rebuilt & AES-256-GCM encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json) + [`app/data/questions-demo.json`](app/data/questions-demo.json), added a `>= 10` per-cluster depth regression guard across all 19 clusters in [`tests/data/questions.schema.test.js`](tests/data/questions.schema.test.js), and bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.7.0`.

---

## [2.6.0] - 2026-11-28

### Added

- **Guided Learning Map ("מפת למידה"), Cluster Filtering, Concept Cards & Syllabus Reading References**:
  - Enriched `EXAM_DOMAINS` in [`app/js/config.js`](app/js/config.js) with the teacher's exact topic-to-page reading references (Smith et al. 2015 page ranges, O'Connor 2015 chapters, 1998/2011 laws, 2018 Code of Ethics), cross-concept connection summaries, and 5-question study guides across all 19 color-prioritized clusters (`🟨→🟩→🩷→🟦`).
  - Added sub-cluster filtering (`cluster:D1_C1`..`cluster:D5_C3`) across Exam Setup, Study Mode, `question-pool.js`, `exam-session.js`, `study-session.js`, and `userStats.clusterStats` tracking + Cloud Sync (`sync-merge.js`, `firestore.rules` optional `clusterStats`).
  - Built [`app/js/features/study/learning-map-view.js`](app/js/features/study/learning-map-view.js) inside Study Mode (`🗺️ מפת למידה`) displaying all 5 official domains in study order `1–5`, color-coded cluster mastery bars, 5-question concept cards, and direct `💡 תרגל מקבץ זה` / `📝 בחן אותי על המקבץ` triggers (Demo-locked cleanly for guests).
  - Updated [`app/js/ui/explanation-card.js`](app/js/ui/explanation-card.js) to surface the cluster's official syllabus reading pages inside the explanation details accordion, and upgraded [`app/js/domain/ai-prompt.js`](app/js/domain/ai-prompt.js) to include exact cluster reading references and the teacher's 5-Question Framework.
  - Bumped [`app/sw.js`](app/sw.js) `CORE_ASSETS` & cache to `nursing-exam-sim-v2.6.0`.

---

## [2.5.0] - 2026-11-28

### Added

- **Official 5-Domain / 19-Cluster Taxonomy & Real Exam Blueprint Simulation (`40 / 22 / 20 / 9 / 9`)**:
  - Added canonical `EXAM_DOMAINS` (5 Ministry of Health domains with official weights `40% / 22% / 20% / 9% / 9%` and 19 color-prioritized learning clusters) in [`app/js/config.js`](app/js/config.js), and tagged all 467 active questions with `domain` & `cluster` while keeping legacy `category` compatibility intact.
  - Added proportional exam blueprint sampling (`allocateBlueprintCounts`, `sampleBlueprintQuestions`) and per-domain exam breakdown (`computeExamDomainBreakdown`) in [`app/js/domain/exam-session.js`](app/js/domain/exam-session.js), plus a prominent `סימולציית מבחן ממשלתי (100 שאלות • 40/22/20/9/9)` mode and official domain filter in Exam Setup and Study Mode.
  - Added `domainStats` tracking across exams, study mode, `v2` persistence, and Cloud Sync (`sync-merge.js`, `firestore.rules` optional `userStats.domainStats`).
  - Upgraded the Statistics Dashboard (`stats.js`, `stats-view.js`, `stats-controller.js`) with weighted **Predicted Exam Score**, primary 5-domain progress bars in official study order `1–5`, per-domain quick practice buttons, and points-lost weighted weakest-domain recommendations (`findPriorityWeakestDomain`).
  - Bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.5.0`.

---

## [2.4.5] - 2026-11-28

### Changed

- **Option B Question Bank Repair & Validation (467 Current-Syllabus Questions)**:
  - Archived 612 pre-2022 / obsolete-syllabus items (`syllabusStatus: "legacy"`) in the master source bank while preserving all 1,079 questions with zero deletions, and curated 467 verified current-syllabus active questions aligned to Smith, Carpenter & Fitzpatrick (2015), O'Connor (2015), Israeli Nursing laws, and the 2018 Code of Ethics.
  - Updated [`tools/build-questions.js`](tools/build-questions.js), [`tools/encrypt-questions.js`](tools/encrypt-questions.js), [`app/js/config.js`](app/js/config.js) (`TOTAL_CATALOG_QUESTIONS = 467`), [`app/index.html`](app/index.html), and [`app/js/domain/question-pool.js`](app/js/domain/question-pool.js) (`getAvailableFullExams` excluding legacy-rescued fragments, plus `reconcileUserProgressWithCatalog` wired in [`app/js/main.js`](app/js/main.js)).
  - Rebuilt [`app/data/questions-demo.json`](app/data/questions-demo.json) (10 modern sample questions) and AES-256-GCM encrypted [`app/data/questions.enc.json`](app/data/questions.enc.json).
  - Bumped [`app/sw.js`](app/sw.js) cache to `nursing-exam-sim-v2.4.5`.

---

## [2.4.4] - 2026-11-19

### Fixed

- **Complete Network Error User Feedback**:
  - Updated [`app/js/main.js`](app/js/main.js) to surface clear error banners/toasts on initial or fallback Demo catalog fetch failure (`#totalQuestionsHeader` + toast), encrypted catalog decryption failure, and online access-control lookup failures.
  - Updated [`app/js/services/cloud-sync.js`](app/js/services/cloud-sync.js) to notify users on `getRedirectResult()`, `signOut()`, and `resetCloudData()` failures (updating `syncStatus` cleanly on reset failures).
  - Updated [`app/js/services/report-service.js`](app/js/services/report-service.js), [`app/js/services/access-control-service.js`](app/js/services/access-control-service.js), and [`app/js/features/report-issue/report-controller.js`](app/js/features/report-issue/report-controller.js) so Admin dashboard fetch failures and cloud key decryption failures stop loading spinners cleanly and display toast error messages.
- **Dependency Security**: Resolved all 3 moderate `minimatch` devDependency advisories via `npm audit fix` (`0 vulnerabilities`).
- **Service Worker Cache**: Bumped `app/sw.js` cache to `nursing-exam-sim-v2.4.4`.

---

## [2.4.3] - 2026-11-19

### Fixed

- **Consistent Admin Display Name Tag**: Added `DEFAULT_ADMIN_DISPLAY_NAME` (`Benjamin Rotlevy`) in `app/js/config.js` and updated `fetchAllowedUsers()` in `app/js/services/access-control-service.js` so both Admin cards in `👥 משתמשים מורשים` display the owner name tag consistently rather than showing a generic fallback for the second Admin email.
- **Disabled Save Exam Button Styling in Demo Mode**: Added explicit `.btn:disabled, .btn[disabled]` styling (`#e2e8f0` background, muted text, `opacity: 0.65`, `cursor: not-allowed`, `pointer-events: none`) in `app/styles/components/buttons.css` and reinforced `#savedAddSection button[data-action="add-saved-exam"]` locking in `syncDemoModeLocks()` (`app/js/main.js`).
- **Service Worker Cache**: Bumped `app/sw.js` cache to `nursing-exam-sim-v2.4.3`.

---

## [2.4.2] - 2026-11-19

### Fixed

- **10-Minute Cooldown Against Telegram Access Request Spam**:
  - Added `ACCESS_LIMITS.REQUEST_COOLDOWN_MS` (10 minutes) in `app/js/config.js` and `evaluateAccessRequestCooldown()` in `app/js/domain/access-control.js` checking both server `allowed_users/{email}.updatedAt` (after initial creation) and local `SIGNIN_NOTIFIED` request timestamps.
  - Updated `checkUserAccess()` and `submitAccessRequest()` in `app/js/services/access-control-service.js` so existing server records do not re-send `NEW_USER_SIGN_IN` alerts on repeated sign-ins, and explicit access requests are blocked for 10 minutes with a remaining-minutes countdown.
  - Updated `app/js/features/auth/demo-banner-view.js` and `app/js/main.js` so `#btnSendAccessRequest` stays disabled with `✓ הבקשה נשלחה (המתן X דק׳)` during the cooldown window.
- **Cleaner Fallback Telegram Text**: Replaced the confusing `'לחיצה ארוכה/קצרה על האימייל בדפדפן הניהול תאפשר אישור בלחיצה אחת.'` fallback string in `buildNewUserTelegramPayloads()` with `'לאישור בלחיצה אחת: פתח את לוח הניהול (🛡️ ניהול -> משתמשים מורשים).'`.
- **Service Worker Cache**: Bumped `app/sw.js` cache to `nursing-exam-sim-v2.4.2`.

---

## [2.4.1] - 2026-11-19

### Fixed

- **Eliminated False Pending Banner/Toast Flash for Admins & Approved Users**: Added an intermediate `'checking'` sync/access state across `app/js/services/cloud-sync.js`, `app/js/features/auth/auth-view.js`, `app/js/features/auth/demo-banner-view.js`, and `app/js/main.js`, and awaited in-flight authorization/decryption inside `signIn()` and `getRedirectResult()` before displaying sign-in toast feedback.
- **Complete Admin List in Users Tab**: Updated `fetchAllowedUsers()` in `app/js/services/access-control-service.js` to include all configured `ADMIN_EMAILS` accounts (`benjaminrotlevy@gmail.com` and `benjamin@rotlevy.com`), regardless of which admin is signed in.
- **Real-Time Auto-Unlock Upon Admin Approval**: Added `subscribeUserAccess()` / `unsubscribeUserAccess()` Firestore single-document `onSnapshot` listeners in `app/js/services/access-control-service.js` wired in `app/js/main.js` so pending users unlock all 1,079 questions immediately after Admin approval without clicking recheck.
- **Saved Exams Demo Mode Lock**: Locked `#savedExamSourceSelect` and the Save button (`#savedAddSection button[data-action="add-saved-exam"]`) in Demo Mode and when zero exams are available in `app/js/features/saved-exams/saved-exams-view.js` and `saved-exams-controller.js`.
- **Full Sign-Out Local Wipe & Unsynced Data Warning**: Added `clearAllLocalData()` in `app/js/core/storage.js`, `hasPendingPush()` in `app/js/services/cloud-sync.js`, and `handleUserSignOut()` in `app/js/main.js` to flush online pending pushes, warn with a confirmation dialog when local progress or an active unfinished exam is not synced to the cloud, and wipe all `localStorage` and `sessionStorage` app data plus in-memory state on sign-out.
- **Admin Header Button Label**: Renamed `#btnAdminReports` in `app/index.html` from `דיווחים` to `ניהול`.
- **Service Worker Cache**: Bumped `app/sw.js` cache to `nursing-exam-sim-v2.4.1`.

---

## [2.4.0] - 2026-11-17

### Added

- **Invite-Only Access Control & Key-Gated Encrypted Question Catalog (`ACCESS-SEC`)**:
  - Added isomorphic Web Crypto AES-256-GCM encryption/decryption (`app/js/services/catalog-crypto.js`) and CLI tool `npm run encrypt:questions` (`tools/encrypt-questions.js`), encrypting all 1,079 questions into `app/data/questions.enc.json` while extracting 10 representative sample questions into `app/data/questions-demo.json`.
  - Excluded plaintext `app/data/questions.json`, `data-pipeline/source/clean_questions.json`, and local `.secrets/` from git tracking via `.gitignore` and added CI-safe test fixtures (`tests/helpers/load-test-questions.js`).
  - Updated `firestore.rules` with `/allowed_users/{email}`, `/app_config/catalog_key`, `/app_config/contact`, and `isAuthorizedUser()` enforcement on `/users/{userId}` and `/question_reports/{reportId}`, verified by Invariant H in `tests/integration/firestore-rules.test.js`.
  - Built `app/js/domain/access-control.js`, `app/js/services/access-control-service.js`, and `app/js/features/auth/demo-banner-view.js` with 10-question Guest/Pending Demo Mode (allowing Study Mode and 10-question mini-exam), automatic first-sign-in `PENDING` registration, 1-time Telegram push notification alerts (updating `tools/cloudflare-worker-telegram.js` with backward-compatible fallback), optional Admin Telegram chat link (`https://t.me/...`), and offline PWA key caching under `nursing_access_approval_v1`.
  - Upgraded Admin Dashboard (`app/js/features/report-issue/admin-reports-view.js` and `report-controller.js`) with a 2-tab switcher (`🚩 דיווחי שאלות` | `👥 משתמשים מורשים`), 1-tap `✅ אשר גישה` / `🚫 השהה גישה` / `🗑️ הסר` actions, manual add-user form, and Cloud Encryption Key + Telegram Contact URL configuration panel.
  - Bumped Service Worker cache (`app/sw.js`) to `nursing-exam-sim-v2.4.0` to precache `questions-demo.json`, `questions.enc.json`, and all new modules, and verified across unit (`tests/unit/access-control.test.js`, `tests/unit/catalog-crypto.test.js`), DOM (`tests/dom/report-issue.test.js`), and cross-viewport Playwright E2E (`tests/e2e/access-control.spec.js`) suites.

---

## [2.3.0] - 2026-11-15

### Added

- **Full Offline-Capable Progressive Web App (`PWA`)**:
  - Added RTL Hebrew Web App Manifest (`app/manifest.webmanifest`) configured for `display: "standalone"`, `start_url: "./"`, `dir: "rtl"`, `lang: "he"`, and generated standard (`192x192`, `512x512`, `icon.svg`), `maskable` (`512x512`), and iOS (`apple-touch-icon.png`) icons under `app/icons/`.
  - Implemented Network-First Service Worker (`app/sw.js`) pre-caching all app shell assets, stylesheets, ES modules, icons, and `app/data/questions.json` under versioned cache `nursing-exam-sim-v2.3.0`, evicting legacy caches on activation, and bypassing external Firebase Auth/Firestore, Google Fonts, and Cloudflare Worker origins.
  - Added `app/js/services/pwa.js` (`createPwaService`) wiring Service Worker registration, `beforeinstallprompt` dismissible split-pill install banner (`#pwaInstallBanner` / `#btnInstallPwa` / `#btnDismissInstallPwa` persisted via `nursing_pwa_install_dismissed_v1`), standalone detection, and `appinstalled` toast feedback in `app/js/main.js` and `app/index.html`.
  - Updated `app/index.html` Content-Security-Policy with `manifest-src 'self'; worker-src 'self';`, added standard `<meta name="mobile-web-app-capable" content="yes">` alongside `apple-mobile-web-app-capable` to eliminate browser deprecation warnings, added `.webmanifest` MIME type in `tools/serve.js`, configured `app/sw.js` linting in `eslint.config.js`, and added automated verification in `tests/unit/pwa.test.js` and `tests/e2e/pwa-offline.spec.js`.

### Fixed

- **Offline Question Reporting & Sync Status Indicator Safeguards (`PWA-OFFLINE`)**:
  - Updated `app/js/services/report-service.js` and `app/js/features/report-issue/report-dialog-view.js` so offline or hanging Firestore/webhook report submissions fail cleanly within `writeTimeoutMs` with a clear Hebrew offline message instead of freezing the UI, while keeping Cancel (`#reportCancelBtn`) and Close (`#reportDialogCloseBtn`) responsive at all times.
  - Updated `app/js/services/cloud-sync.js`, `app/js/features/auth/auth-view.js`, `app/js/features/auth/auth-controller.js`, `app/styles/components/badges.css`, and `app/styles/features/stats.css` to track browser `online`/`offline` transitions and Firestore error states so `#syncStatusIndicator` and Statistics sync sub-labels accurately show `'📴 מצב לא מקוון (נשמר מקומית)'` and `'⚠️ שגיאת סנכרון (נשמר מקומית)'` instead of staying green `'☁️ סנכרון ענן פעיל'`.

- **Cross-Device Saved Exam Release Synchronization (`SYNC-04`)**:
  - Replicated `releasedSavedExams` deletion tombstones to Firestore (`/users/{userId}`) in `app/js/services/cloud-sync.js` and `firestore.rules` (up to 200 keys), merged remote tombstones across devices using monotonic max timestamps in `app/js/domain/sync-merge.js`, added clock-skew-safe release/reserve timestamps in `app/js/features/saved-exams/saved-exams-controller.js`, and preserved `releasedSavedExams` across `storage.saveProgress()` callers.

---

## [2.2.0] - 2026-11-15

### Added

- **Question Issue Reporting (`RPT-01`, `RPT-02`)**:
  - Added **"🚩 דווח על טעות"** report triggers in Active Exam Mode (`#btnReportExamQuestion`), Study Mode (`#btnReportStudyQuestion`), and Exam Results review cards.
  - Built accessible `<dialog>` modal (`app/js/features/report-issue/report-dialog-view.js`) requiring Google Sign-In (`request.auth != null`) with issue categories (`KEY_ERROR`, `EXPLANATION_ERROR`, `TYPO_TEXT`, `OUTDATED`, `OTHER`), 3–1,000 character validation with live counter, and non-blocking toast feedback.
  - Added pure domain validation, payload builder, filtering, and admin formatting utilities in `app/js/domain/question-report.js` (`tests/unit/question-report.test.js`).

- **Firestore-Backed Admin Moderation Dashboard (`RPT-03`, `RPT-SEC`)**:
  - Enforced server-side Firestore security rules in `firestore.rules` allowing signed-in users to create schema-validated `/question_reports` documents while restricting `read`, `update`, and `delete` exclusively to verified administrators (`benjaminrotlevy@gmail.com`, `benjamin@rotlevy.com`), verified by Invariant G in `tests/integration/firestore-rules.test.js`.
  - Added header Admin trigger (`#btnAdminReports`) with live `onSnapshot` unresolved counter badge (`#adminReportsBadge`), status filter tabs (`OPEN`, `RESOLVED`, `DISMISSED`, `ALL`), expandable question preview, one-click clipboard copy (`📋 העתק לצורך תיקון`), resolve/dismiss/reopen/delete actions, and XSS-safe rendering (`tests/dom/report-issue.test.js`, `tests/e2e/report-issue.spec.js`).

- **Secret-Safe Instant Telegram Push Alerts (`RPT-04`)**:
  - Created Cloudflare Worker relay (`tools/cloudflare-worker-telegram.js`) keeping `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` strictly in encrypted edge environment secrets, with origin allowlist, `QUESTION_ISSUE_REPORT` payload contract (`questionPreview`), and HTML escaping.
  - Configured live Worker webhook endpoint (`TELEGRAM_WEBHOOK_URL`) in `app/js/config.js`, tightened `app/index.html` CSP `connect-src`, and documented setup in `docs/guides/TELEGRAM_NOTIFICATIONS_SETUP.md`.

### Fixed

- **Report Modal Category Selection & Admin Top-Layer Stacking**:
  - Added distinct active styling and `✓` selection indicator for `.pill-badge.active` / `[aria-pressed='true']` issue category buttons (`app/styles/components/forms.css`, `app/styles/features/report-issue.css`).
  - Promoted `#appToastContainer` using native Top Layer `popover="manual"` (`app/index.html`, `app/js/ui/toast.js`, `app/styles/components/toast.css`) so copy/resolve/dismiss toast notifications always render crisply above active `<dialog>` modals and their blurred `::backdrop`, and wired `danger: true` / `confirmText` for Admin report deletion (`app/js/features/report-issue/report-controller.js`).

---

## [2.1.5] - 2026-11-12

### Fixed

- **Offline Saved Exam Release Tombstone Tracking (`SYNC-01`, `SYNC-04`)**:
  - Implemented `releasedSavedExams` tombstone tracking in client state (`store.js`) and persistent browser storage (`storage.js`) to record release timestamps when exams are released from the saved quarantine pool.
  - Refactored `mergeCloudAndLocalProgress` in `app/js/domain/sync-merge.js` to cross-reference `remote.savedExams` against local release tombstones, discarding exams released offline after their `savedAt` timestamp instead of letting stale remote arrays unconditionally overwrite offline deletions.
  - Immediately pushes the reconciled, clean `savedExams` list to Firestore upon re-authentication, preventing resurrected exams from lingering across devices.
  - Maintained strict conformance with Firestore security rules (`hasOnlyAllowedFields`), keeping tombstones exclusively client-side.
  - Added automated integration test in `tests/integration/cloud-sync-resilience.test.js` verifying offline release reconciliation and cloud update.

---

## [2.1.4] - 2026-11-12

### Fixed

- **Immediate Cloud Push for Offline Progress on Re-Authentication (`SYNC-04`)**:
  - Removed the `isReceivingRemoteUpdate` lock in `app/js/services/cloud-sync.js` that was erroneously aborting `schedulePush()` calls executed immediately after `applyRemotePayload()` on user sign-in.
  - Guarantees that any mistakes or exam progress recorded while signed out or offline are merged with existing cloud data and promptly pushed to Firestore so other connected browsers update in real-time.
  - Added automated integration test in `tests/integration/cloud-sync-resilience.test.js` validating the full offline-to-sign-in merge and push lifecycle.

---

## [2.1.3] - 2026-11-12

### Added

- **Automatic Online Reconnection Sync Trigger (`SYNC-04`)**:
  - Registered native `window.addEventListener('online', ...)` in `app/js/services/cloud-sync.js` to immediately schedule a cloud push whenever network connectivity is restored, ensuring offline progress syncs to Firestore without waiting for user interaction or page reload.
  - Added unit test in `tests/integration/cloud-sync-resilience.test.js` validating automatic flush on `'online'` event.

---

## [2.1.2] - 2026-11-12

### Added

- **Interactive Auth Lifecycle Playwright E2E Suite (`tests/e2e/auth-flow.spec.js`)**:
  - Full automated end-to-end verification of Google Sign-in and Sign-out lifecycle across all 4 target devices: Laptop, Tablet, Pixel 10 Pro XL, and Galaxy S25.
  - Verifies `#btnGoogleSignIn` hiding, `#userPill` appearance with authenticated name and avatar, toast notifications, Statistics dashboard active badge sync, and clean sign-out reversion.
- **Mobile Redirect Fallback in Cloud Sync Service**:
  - Added modular support for `signInWithRedirect` and `getRedirectResult` in `app/js/services/cloud-sync.js` to automatically fall back when mobile browsers block popups (`auth/popup-blocked`).
  - Added unit test in `tests/integration/cloud-sync.test.js` validating redirect fallback.

---

## [2.1.1] - 2026-11-12

### Fixed

- **RTL Bidirectional Isolation for Statistics Cloud Sync Banner**:
  - Resolved BiDi algorithm inversion in `app/js/features/auth/auth-view.js` where adjacent LTR text runs (the English brand `Google:` and user Latin display names or email addresses) merged, pushing the word `Google:` to the opposite side of the user's name.
  - Wrapped `Google` and user `displayLabel` in `<bdi>` elements (`<bdi>Google</bdi>:` and `<bdi class="user-display-name">...`) ensuring strict directional boundary isolation and natural RTL progression: `☁️ מחובר לחשבון Google: <שם/אימייל> • סנכרון ענן פעיל`.
- **Saved Exams Quarantine Slot Metric Layout**:
  - Enforced `direction: ltr; unicode-bidi: isolate;` on `.saved-metric-num` in `app/styles/features/saved-exams.css` preventing slash fractions (e.g. `2 / 3`) from visually flipping to `3 / 2` in RTL layout.

### Added

- Added `tests/e2e/auth-stats-rtl.spec.js` automated Playwright E2E suite verifying bidirectional text layout and element ordering across all 4 target devices: Laptop (`1440×900`), Tablet (`768×1024`), Pixel 10 Pro XL (`448×998`), and Galaxy S25 (`360×780`).
- Added unit/DOM assertion in `tests/dom/auth-view.test.js` validating bidirectional `<bdi>` DOM tags and XSS safety in `#statsCloudSyncInfo`.

---

## [2.1.0] - 2026-11-12

### Added

- **Version 3.0 Automated Test Suite Expansion (16 Target Requirements)**:
  - Added 11 new automated test suites covering edge cases, network resilience, accessibility, and responsive stress:
    - `tests/integration/cloud-sync-resilience.test.js` (`SYNC-04`, `SYNC-05`, `SYNC-06`)
    - `tests/integration/firestore-rules.test.js` (`SEC-04`)
    - `tests/integration/storage-quota.test.js` (`STORE-01`)
    - `tests/integration/saved-exams-defense.test.js` (`SAVED-06`)
    - `tests/dom/exam-edge-cases.test.js` (`EXAM-11`, `EXAM-12`, `EXAM-13`, `PERF-01`)
    - `tests/dom/study-filters.test.js` (`STUDY-07`)
    - `tests/dom/aria-live.test.js` (`A11Y-03`)
    - `tests/unit/exam-retry.test.js` (`EXAM-12`)
    - `tests/unit/study-navigation.test.js` (`STUDY-06`)
    - `tests/e2e/accessibility.spec.js` (`A11Y-02`)
    - `tests/e2e/responsive-stress.spec.js` (`UX-01`)
  - Automated test coverage expanded to 124 Node.js tests across 47 suites, and 48 Playwright E2E matrix specs across 4 device profiles.

### Fixed

- **Cloud Sync & Resilience**: Resolved offline network status degradation (`BUG-SYNC-01`), exposed debounced `syncPush` API (`BUG-SYNC-02`), and resolved Firestore listener & timer leaks on auth sign-out (`BUG-SYNC-03`).
- **Storage Graceful Degradation**: Added in-memory fallback and quota alert when localStorage throws `QuotaExceededError` (`BUG-STORE-01`).
- **Exam Edge Cases & Performance**: Added active exam abandon button ID (`BUG-EXAM-01`), aligned 100% score retry toast text (`BUG-EXAM-02`), and optimized 100-question batch review card rendering to `< 170ms` (`BUG-PERF-01`).
- **Accessibility & Mobile UX**: Added accessible radio inputs and keyboard event delegation (`BUG-A11Y-01`), added ARIA live status regions for toast alerts and study explanations (`BUG-A11Y-02`), and enlarged mobile touch targets to 46×46px (`BUG-UX-01`).
- **Toast Notification Mobile Responsiveness**: Fixed long toast messages (e.g., saving full exams with 70+ character titles) cutting off past screen edges on mobile viewports like Pixel 10 Pro XL. Enabled responsive text wrapping (`white-space: normal`, `word-break: break-word`), viewport container bounds, 18px rounded card styling, and elevated mobile bottom placement (`bottom: 84px`) to guarantee zero collision with the mobile bottom navigation bar; added `tests/e2e/saved-exam-toast.spec.js` running across all 4 supported device viewports.

### Changed

- **Dependencies Upgrade**:
  - Updated all devDependencies to their latest versions: `@eslint/js` (`^10.0.1`), `@playwright/test` (`^1.65.0`), `eslint` (`^10.14.0`), `globals` (`^17.14.0`), `happy-dom` (`^21.0.4`), and `prettier` (`^3.10.0`).

---

## [2.0.0] - 2026-11-11

### Added

- **Engineering Standards "Bible" & ADRs (`docs/standards/`, `docs/adr/`, `docs/STPR.md`)**:
  - Authored 12 numbered engineering standard documents (`01-ARCHITECTURE.md` through `12-DEFINITION-OF-DONE.md`), 4 Architecture Decision Records (`ADR-0001` through `ADR-0004`), and a complete Software Test Plan & Report (`docs/STPR.md`).
- **Modular Vanilla ES2022+ Application Architecture (`app/js/`)**:
  - `app/js/config.js` — Centralized schema version (`v2`), storage keys, syllabus categories, limits, and Firebase configuration.
  - `app/js/core/` — Observable state store (`store.js`), corrupt-JSON-resilient storage adapter (`storage.js`), responsive tab/screen router (`router.js`), and declarative `data-action` event delegation (`events.js`).
  - `app/js/domain/` — 9 pure, zero-DOM domain modules: `shuffle.js`, `question-pool.js`, `explanation-parser.js`, `ai-prompt.js`, `sync-merge.js`, `exam-session.js`, `study-session.js`, `saved-exams.js`, and `stats.js`.
  - `app/js/services/` — `question-repository.js`, `clipboard.js`, and dependency-injectable `cloud-sync.js`.
  - `app/js/ui/` — Auto-escaping `html` template tag (`dom.js`), non-blocking `toast.js`, accessible `<dialog>` controller (`dialog.js`), and shared `explanation-card.js`.
  - `app/js/features/` — Dedicated `<feature>-view.js` and `<feature>-controller.js` pairs for `exam`, `study`, `saved-exams`, `stats`, and `auth`.
- **Modular CSS Cascade Layer Architecture (`app/styles/`)**:
  - Extracted the 1,901-line inline `<style>` block into 16 modular CSS files governed by `@layer tokens, base, layout, components, features, utilities;`.
- **Security Hardening (`CSP` & `firestore.rules`)**:
  - Added strict `<meta http-equiv="Content-Security-Policy">` to `app/index.html` (`script-src` without `'unsafe-inline'`).
  - Added least-privilege Cloud Firestore security rules (`firestore.rules`) enforcing owner-only `/users/{userId}` access, `allow delete: if false;`, and strict field/type/size validation.
  - Added HTTPS protocol validation on user avatar URLs (`sanitizeAvatarUrl`) and full HTML escaping across all dynamic views.
- **Comprehensive 4-Layer Automated Test Pyramid (`tests/`)**:
  - **63 Unit, Data Schema, Integration, and DOM tests** (`node:test` + `happy-dom`).
  - **20 Playwright End-to-End (E2E) tests** across 4 device viewports: `laptop` (`1440×900`), `tablet` (`768×1024`), `pixel-10-pro-xl` (`448×998` @ 3x DPR), and `galaxy-s25` (`360×780` @ 3x DPR).
- **CI/CD & Artifact Isolation (`.github/workflows/`)**:
  - Updated `ci.yml` to run ESLint, Prettier, unit/integration/data/DOM tests, and Playwright E2E.
  - Added `deploy-pages.yml` to deploy exclusively the `app/` directory to GitHub Pages.

### Changed

- **Runtime Data Artifact Optimization (`tools/build-questions.js` -> `app/data/questions.json`)**:
  - Replaced synchronous `questions.js` (`4.31 MB`) with asynchronously fetched `app/data/questions.json` (`2.29 MB` — **46.7% smaller** via lossless removal of duplicate `explanation`/`aiExplanation` fields while preserving 100% of the 1,079 questions and explanations).
- **Repository Hygiene**:
  - Untracked copyrighted raw materials (`raw_materials/`) from Git history tracking while keeping local files intact, and archived ~110 historical one-off extraction scripts outside the web repository.

### Fixed

- **Latent Unvisited Question Shuffle Crash (`EXAM-07`)**:
  - Fixed a latent v1 bug where submitting an exam with unvisited questions caused a `TypeError` when reading `shuffledOptionsCache[idx].correctIndex`.
- **Cloud Sync Zombie Mistakes (`SYNC-02`)**:
  - Replaced naive set-union mistake merging with per-question monotonic timestamps and removal tombstones (`mistakeTimestamps`) so resolved mistakes are never resurrected by stale cloud documents.
- **Cloud Sync Stats Reset Propagation (`SYNC-03`)**:
  - Added `userStats.lastResetAt` timestamp tracking so resetting statistics propagates deterministically across synced devices instead of being overwritten by `Math.max`.
- **Non-Blocking Accessible Confirmation Modals (`EXAM-08`, `SAVED-05`, `STATS-04`)**:
  - Replaced blocking native `window.confirm()` and `window.alert()` calls with an accessible RTL `<dialog>` modal (`app/js/ui/dialog.js`).

---

## [1.0.0] - 2026-11-10

### Added

- Initial baseline release (`v1.0.0`, commit `8ea2295`) featuring 1,079 indexed multiple-choice questions across 6 clinical preceptorship syllabus categories, Exam Mode, Study Mode, Saved Exams Quarantine Zone (up to 3 slots), Statistics Dashboard, and Google Cloud Sync in a single-file `index.html` + `questions.js` architecture.
