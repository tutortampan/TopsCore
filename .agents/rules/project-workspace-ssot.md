---
trigger: model_decision
description: Architecture, naming, zero-egress anti-cheat, CV Maker, and true-A4 PDF export invariants for TopsCore speaking_project.html workspaces (Interview Project, Tour Guide Project, Culture Project) across CEC and TOP.
---

# Project Workspace SSOT (`speaking_project.html`)

1. **Split-by-Engine HTML Standard (`test.html` / `storytelling_test.html` / `speaking_project.html`)**:
   - Keep each test family isolated so changes to one engine never regress another:
     - **`test.html`** (`js/test.js`) — baseline for Vocabulary, Grammar, and Basic English CBT tests.
     - **`storytelling_test.html`** (`js/storytelling-test.js` + `js/dialogue-room.js`) — **Monologue & Dialogue only** (no Virtual Keyboard / Words–Phrases modal).
     - **`speaking_project.html`** (`js/project.js`) — **Interview Project, Tour Guide Project, Culture Project** (single reusable shell routed via `?project=<code>&inst=<CEC|TOP>` so CEC and TOP can reorder projects freely, e.g. CEC: `Interview → Tour Guide → Culture`; TOP: `Culture → Tour Guide → Interview`).
   - Do NOT duplicate `speaking_project.html` per project.

2. **Unnumbered Human-Readable Project Names**:
   - Display clean project names in UI: **`Interview Project`**, **`Tour Guide Project`**, **`Culture Project`**.
   - Never label them `"Project 1"`, `"Project 2"`, or `"Project 3"` in student/admin UI (internal `project_code` keys stay unchanged in DB).

3. **Universal Zero-Egress Anti-Cheat Suite (`js/anti-cheat.js` — MANDATORY FOR ALL TESTS & PROJECTS)**:
   - **Every** current and future test or project page (`test.html`, `storytelling_test.html`, `speaking_project.html`, and any new engine HTML) MUST import and activate **`createAntiCheatController()`** from `js/anti-cheat.js` — do NOT duplicate anti-cheat logic inline per page.
   - Single SSOT rule set (`STANDARD_ANTI_CHEAT_RULES`): flashing-red `WARNING!` modal, `maxStrikes = 10`, `STRIKE X / 10`, `10s` countdown dial, `SECONDS TO AUTO-SUBMIT`, `RETURN TO TEST` / `RETURN TO TASK`, auto-save/submit on timeout or limit exceeded.
   - Footer CTA is **`60px`** tall (`#111111`) with a **`40px`** button (`css/project.css` & `css/test.css`).
   - Block `paste`, `copy`, `cut`, `drop`, and `contextmenu` on protected writing fields, block DevTools shortcuts (`F12`, `Ctrl/Cmd+Shift+I/J/C`), and detect split-screen/resize ≥ 25% (ignoring soft keyboards on focused inputs).
   - Use **Web Audio API** only for warning tones (`0` Supabase egress). Guard `visibilitychange` & `blur` against false alarms during active mic recording (`isMicActive() === true`) and native mobile `<select>` / file pickers (`600ms` coalescing, `2000ms` cooldown).

4. **CV Maker & Result Standards**:
   - Auto-use `session.photo_url` with `referrerpolicy="no-referrer"` (never `crossorigin="anonymous"` on display `<img>`, no photo upload input).
   - Clean step title headers only (`PERSONAL INFORMATION`, `EDUCATION BACKGROUND`, etc.) — no `1/9` fraction counters, no header `SUBMITTED` badges, and no `Save` button clutter (`← Back | Next →` only).
   - Fit `Personal Information` inside one `400×800` screen without scrolling.
   - Strict curated/official dropdowns for Education (live school API + cached universities), Experience (company/position catalogs + month/year anti-overlap check), and Skills (`Soft Skills` / `Hard Skills` / `Digital & Languages`).
   - Bottom-anchored `"I am a Fresh Graduate"` / `"I don't have any..."` toggles above navigation.
   - `References` before `About Me / Objective`; `About Me` supports pulling/synthesizing summary from Task 1 (`Passion & Ambition`) + CV.
   - Never show inline AI review cards or `"with AI"` button labels; route full review to `result.html`.

5. **True-A4 PDF Export Standards (`js/project-cv-pdf.js` — English Only)**:
   - **Modern CV Export Format (`SIWENTIKA` Reference — 1-page A4)**:
     - Always render an isolated offscreen **`794×1120px` (96 DPI)** clone at origin `(0,0)` with `.is-a4-export` before invoking `html2pdf` so mobile viewports never shrink or offset the PDF, and verify `page_count === 1` visually.
     - **38/62 Split Layout**: Left charcoal sidebar (`#2c2c2c`) with sweeping **bottom-left curved photo** → **`CONTACT`** (`Phone`, `Email`, `Address`) → thin white divider → **`EDUCATION`** (bold Institution, degree/program, years) → thin white divider → **`SKILLS`** (bullet list) (+ optional `TRAINING`).
     - **Right White Main Column**: Oversized bold uppercase **`NAME`** + regular target role subtitle, continuous thin vertical timeline rail with solid **diamond markers (`◆`)** beside **`ABOUT ME`** and **`EXPERIENCE`** (entry order: `Role | Duration` → bold `Company` → bullets; plus optional `ACHIEVEMENTS`), and bottom **`REFERENCES`** in a **2-column grid** (`Name` bold, role/company, `Phone:`, `Email:`).
   - **English Cover Letter Export Format (`Step 3` Anatomy — Clean 1-Column A4)**:
     - Single-column clean white A4 layout (no sidebar, no table label boxes).
     - Strict section order: **`Headings`** (Name bold, Address, Phone, Email) → **`Date`** → **`Recipients`** (Name bold, Title, Company, Location) → **`Salutation`** (`Dear ...`) → **`Opening`** → **`Promoting Yourself`** (1–2 paragraphs) → **`Call to Action`** → **`Sincerely,`** + signature space + Name bold.
   - **Scope Guard**: Do **NOT** use the Vocabulary Vault PDF layout for CVs or Cover Letters, and do **NOT** use legacy Indonesian *Daftar Riwayat Hidup* or *Surat Lamaran Kerja* formats.

6. **Sequential Task Unlock & Lobby Entry (`js/dashboard.js` + `js/project.js`)**:
   - Keep Speaking Project classes (`CAMP-3SPEAK`) in `window._activeClasses` via `isSpeakingProjectClass(cls)` so selecting Speaking never falls back to Vocabulary.
   - Enforce strict sequential order (`TASK 1 → 2 → 3 → 4 → EXAM`) in **both** Lobby cards and `speaking_project.html` tabs; a step counts as done when `status` is `SUBMITTED`/`APPROVED` or `ai_score >= 60`.
   - Bottom `#up-next-container` bar MUST display and launch **only the current active next task** (`?step=<active>&single=1`).
   - Default `<nav id="project-tabs">` to `style="display:none;"` in `speaking_project.html` so multi-tab chrome never flashes before JS boots.
   - In Lobby async renders, deduplicate the in-flight `student_projects` promise and remove existing `#project-entry-banner` plus `.topscore-loading-center` / `.empty-state` **after `await`** before prepending. Scope `#completed-Tests-container` circular `30px` play-button CSS to `button:not([data-project-step])`.
   - Style the 5 cards with Hybrid Light Claymorphism (`border: none`, `4px` left accent border), `flex: 1 1 0; min-height: 60px; max-height: 200px; gap: 10px;` inside an `overflow-y: hidden` container (no scrolling).

7. **Hierarchical Back Navigation & Clean-URL State Safety**:
   - Back buttons (`← CLASS` on `speaking_project.html`, `Back to Class` on `result.html`) MUST return to the **parent classroom (`TESTS` tab)**, never dumping the student to the front Lobby (`Schedule Home`).
   - Always pair URL query params (`?step=...`, `?open_class=...`) with `sessionStorage` fallbacks (`topscore_project_step`, `topscore_project_single`, `topscore_return_to_classroom`, `topscore_return_open_class`, `topscore_return_class_id`) because static servers (`serve`) strip query strings on `.html` → clean-URL `301` redirects.
   - In `dashboard.js` dock initialization, guard `showScheduleHome(true)` against pending classroom-return flags (`window._pendingOpenClassroomId` / `sessionStorage.topscore_return_to_classroom`), and clear return flags only after `window.showLobbyScheduleHome(false)` runs.
   - **Mandatory Exit Confirmation (`#project-exit-confirm-modal`)**: Clicking **`← CLASS`** (`#btn-project-back`) while working on a project MUST open the SSOT confirmation modal (`40px` dark header **`BACK TO CLASS`**, white clay body warning `"All unsaved work will be cleared."` — **do NOT** auto-save project drafts to `localStorage` or Supabase on input/exit; unsaved work is intentionally cleared when students return to class, `60px` dark footer with `40px` red **`CANCEL`** left & green **`BACK TO CLASS`** right) via `openProjectExitConfirm()` in `js/project.js` — never navigate directly back to Lobby on a single tap.

8. **Interview Prep (`Task 4`) — Storytelling Monologue Parity**:
   - Do **NOT** use a single-question card with `1..10` dot buttons, draft `<textarea>`, `Save Draft`, or `Analyze Text`.
   - Render all `10` questions simultaneously in a **`NO | QUESTIONS | STATUS`** table matching `js/test.js` (`40px` dark header, `NO` `40px` | `QUESTIONS` flex | `STATUS` `60px`).
   - Enforce sequential unlock: active row (`var(--grade-a)` outline + pulsing red dot), answered rows (soft tint + `✔`, clickable to re-record), future locked rows (muted + padlock SVG, `cursor: not-allowed`).
   - Use a standalone bottom **`60px`** recording control panel (`50px` button) enforcing **`MIN_MONOLOGUE_SECONDS = 30`** with a live timer (`00:00 / 00:30`), blocking stops before `30s`, evaluating audio transiently in memory (`0` Supabase binary blobs), auto-advancing to the next unanswered question, and showing **`✔ Submit Interview`** (`var(--grade-a)`) once all `10` questions are complete.

9. **Project Result Page (`js/result.js` `renderProjectTaskResult()`) & Preview Parity**:
   - **Mandatory `activateTierGlow()` Sync**: Any alternate `result.html` renderer (including `renderProjectTaskResult()`) MUST resolve `gradeColor` and `rgbColor` and call `activateTierGlow(gradeColor, rgbColor, currentTier, isGradeSOr100)` (plus `!important` color on `#result-percentage`, `#result-predicate-text`, `#result-grade-val`). Setting `data-tier` alone leaves `--tier-color`/`--tier-rgb` unset and falls back to slate-blue `--tier-canvas` instead of the true grade color (e.g. Grade D Orange `--grade-d`).
   - **Locked `80px` Action Button Height (`10px` Gap Invariant)**: Links/buttons injected inside `#smart-next-action-container` (`EDIT & RETRY`, `NEXT TASK`) MUST use `height: 80px` (`box-sizing: border-box`) and match `body.result-page #smart-next-action-container > a.btn-smart-next-action` in `css/result.css`. Never inject inline `height: 50px` inside the locked `80px` slot.
   - **Rebuild Minified CSS**: `result.html` loads `css/result.min.css` — always run `npm.cmd run build:css` after editing `css/result.css`.
   - **Format-Based Phone Preview (`phone-preview.html`)**: For `?group=result-cec` and `?group=result-top`, deduplicate frames by **actual `result.html` format** (`detectResultFormat()`: `tell_me_description`, `rubric_4pillar`, `exam_100q`, `vocab_recognition`, `vocab_typing`, plus `student_projects` `speaking_project`), never by `class_name + test_type`.

9. **Passion & Ambition (`Task 1` — `passion_5w1h`) Sequential Writing Gate & Unified Result**:
   - **500 Valid-Character Minimum & Zero-Egress Pre-Check (`js/project.js`)**: Exclude spaces, gibberish/mangled tokens, and informal slang/abbreviations (`u`, `r`, `ur`, `gonna`, `wanna`, `btw`, `cos`, `idk`, etc.) from `MIN_PASSION_CHARS = 500`. Show live `X / 500 valid chars (N ignored)` and block submission locally before calling AI if `< 500` valid chars or any `invalidWords > 0` remain.
   - **Strict Sequential 4-Stage Zero-Error Order (`1 → 2 → 3 → 4`)**: Evaluate, gate retries, and display scores in the exact order: **`1. VOCABULARY` → `2. GRAMMAR` → `3. TASK RESPONSE (5W1H)` → `4. COHERENCE & COHESION`** (each scored **`1–25`**, max **`100`**). Grammar checks MUST strictly enforce future/intention modals (`will`, `be going to`, `would like to`, `plan to`, `aim to`, `hope to`) for future ambitions and consistent past tense for past narratives.
   - **Zero-Tolerance Retry Gating (Server + Client)**: In `speech-evaluation` (`project_passion_5w1h`), return `vocabulary_errors`, `grammar_errors`, `coherence_errors`, `can_submit`, `failed_stage` (`'NONE' | 'VOCABULARY' | 'GRAMMAR' | 'TASK_RESPONSE' | 'COHERENCE'`), and `retry_reason`. Block submit immediately whenever **any** vocab error, grammar error, missing 5W1H element, coherence error, or score `< 22/25` exists. In `js/project.js`, do **NOT** save `status: 'SUBMITTED'` or redirect to `result.html` while `can_submit === false` or `failed_stage !== 'NONE'`; show inline `#passion-stage-alert` listing the exact errors to fix and retry.
   - **Unified `result.html` Contract & Completed Card Review (`js/result.js`, `js/dashboard.js`)**: Populate `result.html`'s native DOM (never replace `document.body.innerHTML`), dismiss `#result-loading` (not `#loading-overlay`), list pillars in exact stage order (`VOCABULARY` → `GRAMMAR` → `TASK RESPONSE (5W1H)` → `COHERENCE & COHESION` → `TOTAL POINTS`), display `Professional Summary` + `Your Submission` in `#answers-section`, and route clicks on `.sp-task-card.is-done` to `result.html?project=<code>&step=<step>`.
   - **Writing Anti-Cheat & Wake Lock**: In addition to `paste`/`copy`/`cut`, block `contextmenu` and `drop` on protected writing fields and arm `js/wake-lock.js` (`bindWakeLockGestures()`, `requestScreenWakeLock()`, release on `pagehide`).

10. **Locked Universal Virtual Keyboard SSOT (`js/virtual-keyboard.js` + `css/components/virtual-keyboard.min.css`)**:
   - Any test or project page requiring an on-screen virtual keyboard MUST import `createVirtualKeyboard()` or `buildVirtualKeyboardRowsHtml()` from `js/virtual-keyboard.js` paired with `css/components/virtual-keyboard.min.css` — never copy-paste keyboard HTML or CSS per page.
   - Locked iPhone portrait proportions (`220px` total height, `40px` keys, `10px` row gap, `6px` key gap, adaptive `--fw-body` / `--fw-strong` / `--fw-title` weights, zero raw numeric weights).
   - Supports `ABC` (`QWERTY`) / `?123` (`@ # $ % & - + ( )`) / `Shift` / `Backspace` / `Space` / `Enter` and coordinates safely with `js/anti-cheat.js` (prevents native keyboard resize false alarms).
