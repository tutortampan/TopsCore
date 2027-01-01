# TopsCore LMS — AGENTS.md

> **Execution contract** for AI coding agents maintaining **TopsCore LMS** (Static HTML + CSS + ES6 modules, Supabase Postgres/Storage/Auth/Edge Functions, Netlify/Vercel). Keep the project restartable and changes minimal.
>
> **Modular Business Rules (§2.3–§2.19 full verbatim spec):** [`.agents/rules/business-rules-ssot.md`](file:///.agents/rules/business-rules-ssot.md)

---

# 0. EXECUTION AUTHORITY

Authority order: (1) Direct user task, (2) This `AGENTS.md`, (3) `docs/PRODUCT_SPEC.md`, (4) `docs/DECISIONS.md`, (5) Existing DB migrations & tested behavior, (6) Implementation code.
On conflict: do NOT silently choose or make destructive changes — record in `docs/BLOCKERS.md` and propose the smallest safe fix.

## 0.1 Command & Execution Constraints
- **PowerShell Authority**: Standing permission to run `powershell` for diagnostics, queries, and tests.
- **Git Commit & Push Gate (STRICT)**: NEVER execute `git commit` or `git push` autonomously ("no commit until I say so!").
- **SW Version Bump on Commit (STRICT)**: When committing/deploying frontend changes (`*.html`, `css/*`, `js/*`, `manifest.json`), synchronously bump `BUILD_DATE` in `sw.js`, `SW_VERSION` in `js/pwa.js`, and all `?v=` CSS query strings in `sw.js` (`YYYYMMDD_vNNN`).
- **Strict UTF-8**: All file edits MUST use native tools (`edit_file`, `write_file`) or Node.js (`fs.*FileSync`). Forbidden: PowerShell `Set-Content`, `Get-Content`, `-replace`.
- **Windows CLI Standard**: Use `npm.cmd run <script>` or direct `node scripts/<script>` with `WaitMsBeforeAsync: 8000–10000`.

### 0.1.1 Strict Zero-Egress & Supabase Quota Protection Protocol (CRITICAL)
1. **Zero Auto-Refetch & Zero Idle Realtime (`tutor.js`)**: No `window.focus`, `visibilitychange`, or `.channel(...).subscribe()` triggering `loadMasterData()`. Use manual Sync or local `BroadcastChannel`.
2. **Zero Mid-Exam Heartbeat Polling (`test.js`)**: No `setInterval` polling `attempts` during active exams; record start and submit only.
3. **Zero Audio/Binary Blobs in Supabase**: No Base64 audio (`anti_cheat_custom_sound_b64`) in Supabase; anti-cheat audio is 100% Web Audio API.
4. **Zero Uncached `forceRefresh = true` on Heavy Payloads (`admin/app.js`)**: Use TTL cache; call `clearAdminCache` only on writes.
5. **No `select('*')` on `site_settings` & Heavy Tables**: Select explicit columns; omit `photo_url` in list queries when unrendered.
6. **Mandatory Egress Self-Audit**: Verify zero violating `setInterval`, `focus`/`visibilitychange`, `.channel().subscribe()`, or `select('*')` before reporting done.

### 0.1.2 Strict Frontend Performance & Anti-Bloat Invariants (`DECISION-098`)
1. **Zero Forced Synchronous Layout Reflows**: No layout reads (`scrollWidth`, `clientWidth`, `getBoundingClientRect`, `getComputedStyle`) inside DOM-write loops. Batch reads first or use offscreen `<canvas>` (`autoFitStudentNames`).
2. **Supabase-First Non-Blocking Rendering**: Render immediately from Supabase; sync Google Sheets in background (never `await` `/functions/v1/sync-sheets` before first paint).
3. **Tab-Switch Snapshot & Scoped Query Caching**: Cache Class Hub snapshots in `window._classHubCache`; scope `tests` by `class_id`, skip `vocabulary_vault` for non-Vocab classes, cache `fetchClassTestSettings(classId)`.
4. **Mandatory `.min.css`, Preload & Lazy Heavy Vendors**: Load `.min.css` bundles, preload `./js/vendor/supabase.js`, lazy-load >500 KB vendors (`html2pdf.bundle.min.js`) only on click.
5. **Service Worker `Stale-While-Revalidate` & Precache Sync**: Serve `.js`/`.css` via `Stale-While-Revalidate`; list only used `.min.css` in `ASSETS_TO_CACHE`.
6. **Filtered `MutationObserver` & Throttled Canvas Loops**: Filter mutations to relevant table/name nodes; honor `prefers-reduced-motion` and pause on `document.hidden`.

## 0.2 Standing Operational Discipline
- **Core Execution Standard — *"Leave No Stone Unturned"* (SSOT)**: Dalam setiap tugas — **membangun, mengubah, mengaudit, memverifikasi, menyinkronkan, maupun membersihkan** — bekerja secara **teliti, cermat, presisi, tepat, akurat, hati-hati, dan cepat**. Periksa seluruh permukaan, file, cabang logika, varian (`CEC`/`TOP`, role, layar, state), dan kasus tepi yang relevan sampai tuntas **tanpa melewatkan satu pun detail kecil**, serta pastikan hasil terverifikasi sebelum menyatakan selesai.
- **Precision & Zero Unsolicited Action**: Execute directly and accurately. NEVER create, edit, or delete files, features, UI, configs, or data outside explicit user instructions.

### 0.2.1 Visual Screenshot Audit Protocol & Fast Shortcuts
On uploaded screenshots or `/check-ui`, audit the 7 pillars in [`.agents/rules/ui-invariants.md` §1.7](file:///.agents/rules/ui-invariants.md#17-protokol-audit-tangkapan-layar--visual-invariant-audit-7-pillars-ssot) via `ui-spatial-checker` and auto-fix UI violations immediately (unless audit-only requested).
Shortcuts: `/check-ui` (`npm.cmd run check:ui`) · `/verify` (`npm.cmd run test:fast`) · `/check-table` (`npm.cmd run test:table`) · `/check-color` (`npm.cmd run test:color-ssot`) · `/clean` (`npm.cmd run check:hygiene`).

### 0.2.3 Strict Top Element & Single Perimeter Ownership (`#admin-content-area`)
1. **Single Perimeter Ownership**: Only `#admin-content-area` owns `padding: 10px !important;`. Child views MUST NOT add outer `10px` wrapper padding.
2. **Direct Ceiling Docking**: First workspace element is strictly a Table Header (`thead`) or Active Interactive Card — no floating title banners/info strips/legends above tables.
3. **Sub Panel Monopoly**: Legends, triage pills, summaries, and actions dock exclusively in the `40px` Lower Panel (`window.setBottomInfobar`).
4. **100% English SSOT**: Zero Indonesian UI text.

### 0.2.4 Zero Name Clash & Deprecated Term Ban
- Metric domains: **`SCR`** (Score `%`), **`AVG`** (Composite Step Avg), **`PTS`** (Points int), **`GRD`** (Grade symbol `★, A–E`), **`EX-1`–`EX-4`** (Periodic Exams).
- Official replacements: **`Classes`** (not *Subjects*), **`Tests` (`Tasks` & `Exams`) / `Grades` / `Scores`** (not *Assessments*), **`PT` / `EX-1`–`EX-4`** (not *`W1`–`W4`* / *`U1`–`U2`*).
- Never invent unverified abbreviations without checking existing codes (`FLNCY`, `GRMMR`, `VOCAB`, `PRONC`, `F&C`, `GRM`, `VCB`, `PRN`, `SCR`, `AVG`, `PTS`, `GRD`) and getting user approval.

### 0.2.5 Mandatory Round-Ten Element Height & Spacing Invariant (`10px` Multiples SSOT)
All element heights (`height`, `min-height`, `max-height`) and spacing (`padding`, `gap`, `margin`) `>= 10px` MUST be multiples of `10` (`10px`, `20px`, `30px`, `40px`, `50px`, `60px`, ...). Forbidden: `32px`, `36px`, `44px`, `54px`, etc. Spec: [`.agents/rules/ui-invariants.md` §1.2.1](file:///.agents/rules/ui-invariants.md#121-mandatory-round-ten-element-height--spacing-invariant-10px-multiples-ssot).

### 0.2.6 Admin-Only Internal Code Visibility
Internal codes (`shell_code`, `CAMP-1VOCAB`, tutor codes, room codes `R-101`/`HAL-0A`, NIS) appear **ONLY** in Admin Workstation (`room.html`). Tutor Desk (`cec-desk.html`, `top-desk.html`) and Student Portal (`cec-gate.html`, `top-gate.html`, `lobby.html`, `test.html`, `speaking_project.html`, `result.html`) show human-readable names only.

### 0.2.7 Row-Numbering Column (`#` / `NO`)
Required on ranking/leaderboard tables; optional where helpful without crowding; avoid on ultra-dense Admin matrices.

### 0.2.8 Locked `STUDENTS DATA` 2-Tier Width (`20%` / `25%`)
`autoSizeTableColumns` (`js/admin/datagrid.js`) locks `STUDENTS DATA` to **`20%`** (`≤ 4` identity cols) or **`25%`** (`5` cols with `PIC`), canvas-measured floors (`LEVEL` `60px`, `STEP`/`LVL` `52px`, `BTC`/`BATCH` `60px`, `NIS` `88px`, `PIC` `44px`), remainder to `NAME` (`>= 100px`, zero ellipsis). Repeat tags render as **`- 123`**. Spec: [`.agents/rules/ui-invariants.md` §2.8.2](file:///.agents/rules/ui-invariants.md#282-locked-students-data-2-tier-20--25-width--clean-name-display-invariant-ssot).

### 0.2.9 Admin Table Cell Wrap Rule (Max 2 Lines / 1–2 Words)
Non-numeric Admin cells wrap to max 2 lines (1–2 words/line ideal). Exempt (1 line): `NAME`, numeric/date/security cols (`DOB`, `NIS`, `PIN`, `AGE`, `BTC`, `STEP`, `M/F`, `STATUS`, `PTS`, `SCR`, `AVG`, `GRD`), and values containing digits (`/\d/`).

---

# 1. PRODUCT

- **Name & Type**: **TopsCore** — online English learning and testing platform.
- **Core Hierarchy**: `INSTITUTION -> PROGRAM -> BATCHES -> STUDENTS` and `PROGRAM -> CLASSES -> TESTS (Tasks & Exams) -> MODULES -> ATTEMPT -> ATTEMPT ANSWER`.
- **Roles**: **ADMIN** (manages all entities, tests, results, settings, audit logs) and **STUDENT** (logs in via Institution → Program → Batch → Name → PIN; server-authoritative scoring/timer).
- **Institutions (Default Shortcodes)**: **`CEC`** (*Cake English Course* — Camp Level 1–3) and **`TOP`** (*Top English Class* — Evnikom, Sheraton, Tamata, Level 0). Use full names only when explicitly requested.
- **Official Brand Logos (`DECISION-104`)**: **`icons/cec-logo.svg`** (`viewBox="0 0 292 152"`, 3-block `C–E–C` bound to `--grade-e/c/a`) and **`icons/top-logo.svg`** (`viewBox="0 0 1200 702"`, pure white lowercase `top`). Do NOT use legacy PNG/JPG logo variants.

---

# 2. NON-NEGOTIABLE BUSINESS RULES (SUMMARY HUB)

> Full verbatim details for `§2.3–§2.19` live in [`.agents/rules/business-rules-ssot.md`](file:///.agents/rules/business-rules-ssot.md).

- **2.1 ABCD Navigation & Pillar Colors**: `A — ADMIN` (`--quad-a` / `--grade-e` Red Wine), `B — BATCH` (`--quad-b` / `--grade-c` Honey), `C — CLASS` (`--quad-c` / `--grade-a` Jade/Butterfly Pea), `D — DATA` (`--quad-d` Ube Latte Purple `#6B21A8`/`#C084FC`).
- **2.2 No Business Student ID**: Internal UUID only; never invent business Student IDs.
- **2.3 Student Login, Inactive Exclusion & Repeat/Alumni**: `INSTITUTION -> PROGRAM -> BATCH -> STUDENT NAME -> PIN`. Inactive students (`is_active = false` OR `program_status = 'INACTIVE'`) are excluded system-wide. Disambiguate `batches!batch_id(...)` and `original_batches:batches!original_batch_id(...)`. See [`business-rules-ssot.md`](file:///.agents/rules/business-rules-ssot.md#23-student-login--student-gate-hierarchy) & [`student-lifecycle-ssot.md`](file:///.agents/rules/student-lifecycle-ssot.md).
- **2.4.1 Level Promotion & Passing Threshold Invariant**: Default passing threshold is **`>= 60%`** (**Grade C — Good**), Grade F (forgiven), or Grade R (remedial). Basic English (`CAMP-1BASIC`) & GFS (`CAMP-2GFORS`) are non-gating (`DECISION-092`). Manual-only promotion/Alumni (`DECISION-100`); CEC default Vocab reps = **`3x`** (dynamic `1–7`).
- **2.4.2–2.4.3 Level 0, Alumni `X` & Step vs Level**: TOP Level 0 displays `'0'` (`DECISION-066`) and omits ordinal in class codes (`EVNK-VOCAB`). CEC uses **`STEP`** (`1st`, `2nd`, `3rd`, `STEP UP`); TOP uses **`LEVEL`** (`0`). Alumni = Level `X` (`level_number = 99`).
- **2.5–2.6 Class/Test Codes & 2-Line Titles**: Universal **5-letter** standard for both class and test codes (`VOCAB`, `SPEAK`, `STORY`, `CONVR`, `GRMMR`, `BASIC`, `GFORS`, `PRONC`). Class code = `PROGRAM-LEVELCLASS` (e.g. `CAMP-3VOCAB`, `CAMP-2STORY`, `EVNK-VOCAB`, `EVNK-CONVR`, `EVNK-SPEAK`). Test code = `PROGRAM-LEVEL_CLASS-CODE-TYPE` (`CAMP-3VOCAB-A1-TASK`, `CAMP-2STORY-A1-TASK`, `EVNK-CONVR-A1-TASK`, `EVNK-VOCAB-0G1-TASK`). Rooms = `R-101`, `LAB-01`, `HAL-0A`. Tutors = `T-TOP`, etc. Speaking rubric = **4-Pillar** (`F&C`, `GRM`, `VCB`, `PRN` @ 25%, `DECISION-101`).
- **2.7–2.9 Mastery, Headers & Points Rounding**: Vocab matrix uses numeric headers **`1..N`** sorted DESC left-to-right (see [`table-matrix-guards.md`](file:///.agents/rules/table-matrix-guards.md)). Exam headers: **`TASK | SCR | PTS | GRD | STS`**; overall: **`DONE | PTS | GRD`**. Points round half-up via `Math.round()` with ceiling-cap protection (`maxPoints - 0.5` → `Math.floor()`).
- **2.10 Grade & Dynamic 5-Color Pass-Anchored SSOT** (`resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js` — full spec in [`.agents/rules/dynamic-grading-ssot.md`](file:///.agents/rules/dynamic-grading-ssot.md)):

| Symbol | Predicate | Default `%` (`passMin = 60`) | TOP Dark / Light | CEC Dark / Light |
|:---:|:---:|:---:|:---:|:---:|
| ★ | Excellent *(Result: Perfect)* | `100%` | `#22C55E` / `#15803D` *(Result: `#C084FC`)* | `#38BDF8` / `#0369A1` *(Result: `#C084FC`)* |
| A | Excellent | `87% – 99%` | `#22C55E` / `#15803D` | `#38BDF8` / `#0369A1` |
| B | Very Good | `74% – 86%` | `#6CE615` / `#65A30D` | `#2DD4BF` / `#0D9488` |
| C | **Good (Passing Standard)** | `60% – 73%` | `#FACC15` / `#B58900` *(white text)* | `#FACC15` / `#B58900` *(white text)* |
| D | Enough *(Below Pass)* | `30% – 59%` | `#F47C2D` / `#EA580C` | `#F47C2D` / `#EA580C` |
| E | Less *(Below Pass)* | `0% – 29%` | `#EF4444` / `#B91C2E` | `#EF4444` / `#B91C2E` |

  - **One-Touch Global Propagation Protocol ("Rubah Satu Maka Rubah Semua")**: **Semua Merah Ikut Grade E** (`--grade-e`), **Semua Kuning Ikut Grade C** (`--grade-c`), **Semua Hijau Ikut Grade A** (`--grade-a`). Zero raw hexes outside tokens. Text on Grade C Honey (`#B58900` / `#FACC15`) is **pure white `#FFFFFF`** everywhere.
- **2.11–2.19 Modules, Lifecycle, Timer, Snapshots, Soft Delete & Audit**: 8 domain modules (Recognition/Spoken/Written for Vocab; Description, Speech, Monologue, Dialogue, Interview); stateless AI scoring; Damerau-Levenshtein partial credit; statuses strictly `PUBLISHED`/`DRAFT` and `TASK`/`EXAM`; server-authoritative timer with modality pacing (`business-rules-ssot.md`); immutable attempt snapshots; soft delete (`deleted_at IS NULL`); structured audit logs (never log plaintext PINs).
- **2.20 Declarative UI & Spatial Invariants**: Full spec in [`.agents/rules/ui-invariants.md`](file:///.agents/rules/ui-invariants.md) and [`.agents/rules/mobile-clay-ssot.md`](file:///.agents/rules/mobile-clay-ssot.md).
- **2.21 Universal Zero-Truncation Invariant & 3-Tier Header Standards**: All table headers, cells, and labels display in full without ellipsis (`ui-invariants.md §4.2`).
- **2.22 Universal Master Edit Mode White Excel Gridlines Invariant**: Every table view has a Sub Panel **Edit Mode** / `Done Editing` toggle; no row-level Edit buttons; active mode (`body.global-edit-mode-on`) renders crisp white Excel gridlines (`ui-invariants.md §4.3`).
- **2.23 Standard Student Name (`studentName`) & Identity Titles**: Standard Title Case name everywhere; `Mr.`/`Miss` (and `King`/`Queen`) exclusively on `.person-bento-card` (Gate, Desk, Lobby, Result) and Lobby Leaderboard. Adaptive abbreviation via `renderSmartStudentName()` (`js/api.js`) with `>= 1` full word preserved.
- **2.24–2.25 Dummy Account & Student Photos**: Canonical dummy name strictly **`"Top"`** (SVG placeholder ~500 B only). All real student photos are **strictly uploaded to Google Drive** (`syncToSheets('uploadPhoto', ...)`) in crisp `3:4` portrait resolution; Supabase `students.photo_url` stores **ONLY** the Google Drive URL (`https://lh3.googleusercontent.com/d/<FILE_ID>`). **Zero raster/base64 (`data:image/*`) and zero Supabase Storage uploads** are allowed in Supabase.
- **2.26 Client-Side Buffering & Lean Live Monitor**: Buffer answers in `localStorage`/`sessionStorage`; zero mid-exam polling (`§0.1.1`).
- **2.27 Canonical Statuses**: Student `ACTIVE`/`HOLD`/`ALUMNI`/`INACTIVE`; Class & Batch `ACTIVE`/`INACTIVE`; Test `PUBLISHED`/`DRAFT`; Type `TASK`/`EXAM`.
- **2.28 Dual-Viewport Lock**: Student mobile-locked (`max-width: 430px`); Admin/Tutor desktop-locked `100vh` with zero outer page scroll (`ui-invariants.md §1.0–§1.1`).
- **2.29 Room-Exclusive Print Protocol**: Zero print controls on `result.html`; official prints live in Room only.
- **2.30–2.31 Table Typography & Zero Capsule/Glow**: `--fw-body: 500`, `--fw-strong: 600`, `--fw-title: 800`, zero sub-12px, zero italic; zero capsules/pills/glow in table cells (`ui-invariants.md §4.9`).
- **2.32 Standardized `40px` Bottom Banner**: `#bottom-app-banner` locked `40px`, solid `#000000`, centered `topscore` `#EEEEEE`.
- **2.33 Single-Font Architecture**: 100% **`Inter`**; zero `Outfit`.
- **2.34 Two-Tier Themed Headers**: Dark solid `30px + 30px = 60px` headers with colored category text. **Aturan Keselarasan Warna Super Header dan Sub Header (100% Exact Group Color Match Invariant)**: super-header and all sub-headers in a group share identical font color (`ui-invariants.md §4.11`).
- **2.35–2.37 Dual-Zone, A–Z Ordering & `10px` Perimeter**: Horizontal split (`<= 7` cols) or Vertical split (`>= 8` cols); alphabetical A–Z default for non-numeric lists; strict `10px` perimeter/gaps via `.admin-content`.
- **2.38–2.39 ID Cards & TopsCore Theme**: Single Hybrid Light Theme (`CEC Charcoal` `D1–D4 #000000..#333333` / `L1–L4 #FFFFFF..#ECECEC`; `TOP Deep Petrol Navy / Ice` `D1–D4 #000000..#032F49` / `L1–L4 #FFFFFF..#E6EDF1`), shared Honey Grade C accent, zero Dark Mode toggle, zero TOP Rose (`ui-invariants.md §3.5`).
- **2.40–2.43 Tutor Desk, Result Page, Question Order & Regions**: Tutor dock `40px`, bottom level bar `30px`, borderless spreadsheet inputs; unified student-only `result.html` with `#result-identity-card` above test title card; `tests.question_order` defaults to `'random'`; Indonesian regions (`js/indonesia-regions.js`) ordered `VILLAGE -> DISTRICT -> REGENCY -> PROVINCE`.

---

# 3. TARGET ARCHITECTURE

- **Frontend**: Static HTML5 + vanilla CSS3 + modular ES6 JavaScript (`js/`). Deployable on Netlify/Vercel.
- **Backend**: Supabase PostgreSQL, Auth, Storage, and Edge Functions (`supabase/functions/`).
- **Out of Scope**: Do NOT introduce Django, Docker, Celery, Redis, or separate Node/Python servers.

---

# 4. MODULAR SPECIFICATION MAP

| Topic | SSOT File |
| :--- | :--- |
| **Detailed Business Rules (§2.3–§2.19)** | [`.agents/rules/business-rules-ssot.md`](file:///.agents/rules/business-rules-ssot.md) |
| **Dynamic 5-Color Grading (Beverage)** | [`.agents/rules/dynamic-grading-ssot.md`](file:///.agents/rules/dynamic-grading-ssot.md) |
| **UI, Spatial, Typography & Tables** | [`.agents/rules/ui-invariants.md`](file:///.agents/rules/ui-invariants.md) |
| **Admin Table & Matrix Guardrails** | [`.agents/rules/table-matrix-guards.md`](file:///.agents/rules/table-matrix-guards.md) |
| **Mobile Claymorphism & Popups** | [`.agents/rules/mobile-clay-ssot.md`](file:///.agents/rules/mobile-clay-ssot.md) |
| **Project Workspace (`speaking_project.html`)** | [`.agents/rules/project-workspace-ssot.md`](file:///.agents/rules/project-workspace-ssot.md) |
| **Vocabulary Vault Curation** | [`.agents/rules/vocab-vault-ssot.md`](file:///.agents/rules/vocab-vault-ssot.md) |
| **Student Lifecycle & Alumni** | [`.agents/rules/student-lifecycle-ssot.md`](file:///.agents/rules/student-lifecycle-ssot.md) |
| **Agent Workflow & CLI** | [`.agents/rules/agent-workflow.md`](file:///.agents/rules/agent-workflow.md) |
| **Master Index** | [`.antigravityrules`](file:///.antigravityrules) |
| **Live State / Decisions / Changelog** | [`docs/CURRENT_STATE.md`](file:///docs/CURRENT_STATE.md) · [`docs/DECISIONS.md`](file:///docs/DECISIONS.md) · [`docs/CHANGELOG.md`](file:///docs/CHANGELOG.md) |
| **DB Schema / Edge Functions / Formats** | [`docs/DATABASE_SCHEMA.md`](file:///docs/DATABASE_SCHEMA.md) · [`docs/EDGE_FUNCTIONS.md`](file:///docs/EDGE_FUNCTIONS.md) · [`docs/EXCEL_FORMATS.md`](file:///docs/EXCEL_FORMATS.md) |

---

# 5. ATOMIC WORK RULE & DO NOT DO LIST

## 5.1 Atomic Work Rule
1. Identify smallest safe change. 2. Edit cleanly without regressions. 3. Run automated verification (`npm.cmd run test:fast` / `check:ui`). 4. Update `docs/CURRENT_STATE.md` and `docs/CHANGELOG.md` on milestones.

## 5.2 Do Not Do These Things
- DO NOT make unsolicited edits outside explicit user instructions (`§0.2`).
- DO NOT commit/push Git until explicitly asked.
- DO NOT bypass RLS, log plaintext PINs, invent business Student IDs, or create Test Version entities.
- DO NOT hardcode colors outside CSS tokens / `TOPSCORE_COLORS`.
- DO NOT prepend `Mr.`/`Miss` outside `.person-bento-card` (Gate/Desk/Lobby/Result) and Lobby Leaderboard (`§2.23`).
- DO NOT use `"Test"`/`"Test Student"` dummy names (use `"Top"`), or store any raster/base64 photo (`data:image/*`) or upload photos to Supabase Storage — always upload real student photos to **Google Drive** and save only the Drive URL in `students.photo_url`.
- DO NOT keep oversized/stale screenshots (rolling single screenshot, max 600–800px / <30 KB).
- DO NOT truncate table text/headers, add capsules/glow inside table cells, use unicode emojis in UI (use SVG via `getClassSvgIcon()`), or omit white Excel gridlines in Master Edit Mode.
- DO NOT create ceremonial `/plan` docs for simple UI tweaks, spawn headless browsers for routine click debugging, run unbounded grep sprees, or mutate DOM recursively inside `MutationObserver`.
- DO NOT invoke bare `npm` or PowerShell file cmdlets (`Set-Content`/`Get-Content`); use `npm.cmd` and native/Node tools.
- DO NOT leave one-off scripts in `scripts/`, completed plans in `docs/plans/` (max 3 active), or bloat `CURRENT_STATE.md` (>120 lines) / `CHANGELOG.md` (>25 phases).
- DO NOT duplicate SSOT rules across files — link via `file:///...`.

## 5.3 Documentation Hygiene & Rolling Window Protocol
- **`docs/CHANGELOG.md`**: Latest **25 phases**; archive older phases to `docs/archive/`.
- **`docs/CURRENT_STATE.md`**: `<= 120` lines authoritative restart point.
- **`docs/plans/`**: Max **3 active plans**; purge/archive on completion.
- **`scripts/`**: Only permanent suites registered in `package.json`.

## 5.4 Hub & Spoke SSOT
Every rule lives in exactly ONE authoritative home linked in `# 4. MODULAR SPECIFICATION MAP` above.
