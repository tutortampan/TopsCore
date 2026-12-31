---
trigger: model_decision
description: Guardrails for TopsCore admin datagrids (colgroup with fixed layout, wrap !important, zero-dim inline popovers, 3-letter attendance day labels, and CSS partial editing).
---

# Admin Table & Matrix Guardrails

1. **Always Pair `table-layout: fixed` with Explicit `<colgroup>`**:
   Every table locked to `table-layout: fixed; width: 100%; overflow-x: hidden;` MUST define a `<colgroup>` giving `STUDENT NAME` / `FULL NAME` a protected floor (`>= 150px–230px`) and compact fixed widths for `STEP`/`BTC`/`NIS`/`M/F`/`DOB`/`AGE`/`REL`. Without `<colgroup>`, browsers divide space equally and clip names.

2. **Defeat Global `white-space: nowrap !important` When Wrapping**:
   When a cell must wrap inside `.datagrid-table`, scope a higher-specificity selector (`body.admin-body #<table-id> tbody td.<wrap-cls>`) with `white-space: normal !important; overflow: hidden !important; overflow-wrap: anywhere !important; line-height: 1.3 !important; padding: 0 10px !important;` so long unbroken strings, `FILE_ID`s, or `NOTES` never bleed into adjacent columns under `table-layout: fixed`.

3. **Zero-Dimming Optimistic Popovers for Rapid Table Edits**:
   Rapid row-level pickers (e.g. student Nickname Picker `#admin-nick-picker-modal`) MUST use a lightweight anchored floating popover (`background: transparent;` outside, click-outside to dismiss) and optimistic DOM updates (update UI immediately, persist to Supabase in background, roll back + toast on error). Never use a full-screen dark overlay or block close on network `await`.

4. **Attendance Day Headers Stay 3-Letter (`MON`–`SUN`)**:
   Do NOT shorten Attendance day sub-headers to single letters (`M, T, W, T, F, S`). Keep `MON`, `TUE`, `WED`, `THU`, `FRI`, `SAT`, `SUN` and widen `ATTENDANCE RECAP` (`P/E/S/A: 34px`, `RATE: 56px`) when space is tight.

5. **Edit CSS Source Partials, Never Generated Bundles**:
   Always edit `css/admin/*.css` source partials (e.g., `css/admin/admin-theme.css`), never the consolidated `css/admin.css` or `*.min.css`. Run `npm.cmd run build:css` afterward.

6. **Single Column-Width Authority & Sticky Offset Sync (`STUDENTS DATA`)**:
   Do **NOT** exclude `#class-attendance-grid` from `autoSizeTableColumns()` in `js/admin/datagrid.js` — `applyClassGridColumnLayout()` in `js/admin/app.js` delegates identity locking (`20%` for `<= 4` identity cols, `25%` for `5` cols with `PIC`) to `window.autoSizeTableColumns(tbl)`, then proportionally scales ultra-dense data columns (`> 16` cols) inside `remainingW`. Always compute `.col-sticky-2` `left` as `batchW + nisW` (never `batchW` alone).
   *(Supersedes the older `DECISION-097` wording that listed `#class-attendance-grid` as excluded; tables that keep their own `<colgroup>` skip guard in `datagrid.js` are `data-dynamic-row-matrix`, `#board-tutors-table`, `#board-batches-table`, `#academic-gradebook-grid`, `#class-meetings-attendance-table`, and `#batch-weekly-attendance-table`.)*

7. **Theme-Safe Split-Cell Dividers (Zero Hardcoded White Hairlines)**:
   Never use hardcoded `rgba(255,255,255,0.14)` for inline cell dividers inside Light Mode datagrids. Always use `var(--split-divider-color, rgba(15,23,42,0.16))` (defined in `css/admin/admin-theme.css`).

8. **Vocabulary Matrix Display Standard (All CBT Vocab Classes)**:
   - Strip internal prefixes (`THEME EVNK-A`, `EVNK - A1:`) from super-headers and topic headers; wrap long topic sub-headers to 2 lines using `.col-topic-hdr-wrap` + `has-wrapped-subhdr`.
   - Keep `SCR`, `PTS`, `GRD`, and `PASS` as 4 separate columns with native table borders instead of merging into `EX-1` / `STATUS`.
   - Daily drills render **Grade symbols only (`★, A, B, C, D, E`)**, never `%` (keep `%` in tooltips and Edit Mode inputs). Sort **highest → lowest left-to-right** (`entry = trimmed[slot]`, highest grade at column `1`, lowest/empty to the right — matching live `js/admin/app.js`).
   - Clicking a `THEME` tab opens **all topics directly** (no nested `← ALL | OVERVIEW | A1–A4` tabs).
   - For split Words + Phrases classes, stack **`W` (top) / `P` (bottom)** with a slim `W/P` indicator column inside `STUDENTS DATA`.
   - In ultra-dense Overview mode (`>= 30` cols), use short topic codes (`A1`–`E4`), never long wrapped topic titles.

9. **Sync ES Module `?v=` Cache-Bust Up the Full Import Chain**:
   Whenever editing `js/grading.js`, `js/app.js`, or any `js/admin/*.js` module (including `datagrid.js` and `app.js`), bump its `?v=` query string synchronously across every importer all the way to `room.html` (`modulepreload` + `<script type="module">`). Stale `?v=` chains silently hide fixes.

10. **Vocabulary Repetition SSOT (`DRILL` Repeats, `EXAM` Always `1`)**:
    Class Hub column count reads `site_settings` (`class_test_settings_<class_id>.taskRepetitions`), not only `tests.payload.task_repetitions`. When changing a class's drill repetitions (e.g., `CEC` default `3x`, range `1–7` per `DECISION-100`), update `site_settings` AND `tests.payload.task_repetitions` strictly where `category = 'DRILL'`. **NEVER** set `task_repetitions > 1` on `EXAM` rows.

11. **Continuous `2px solid #525252` Vertical Group Dividers**:
    Group dividers (`.super-hdr-divider`, `.col-week-end`, `.col-theme-topic-att-end`, `.col-bp-sep`) MUST use `2px solid #525252 !important` across Admin and Tutor Desk (`css/tutor.css`) — never inline `rgba(255,255,255,...)` 2px overrides or faint black-alpha rules in Light Mode.

12. **STEP-First Primary Sort Order**:
    Any student table that displays a `STEP`/`LVL` column (including Attendance matrices) MUST sort primarily by numeric step (`1st → 2nd → 3rd`, non-level last), then `BATCH` (numeric ascending), then `NAME` (A → Z). *(Note: per `DECISION-100`, `C — Class` Hub sorts by Score DESC by default, while `B — Batch` rosters sort by Name A–Z when step is uniform.)*

13. **Safe `.repeat()` Template Literals & Guarded Async `setBottomInfobar()`**:
    - Never combine string `+` and `.repeat()` on the same expression (`'<col style="width:' + w + 'px;">'.repeat(n)` repeats only `'px;">'`). Always wrap the full tag in a template literal: `` `<col style="width:${w}px;">`.repeat(n) ``.
    - Guard async `window.setBottomInfobar()` calls with active-tab and `container.isConnected` checks so late responses never overwrite another tab's Sub Panel.

14. **Published-Only Gradebook `THEME` Tabs & Dual-Layer Theme Deactivation**:
    - Bottom-panel `THEME` navigation buttons in Class Hub (`js/admin/app.js`) MUST be built from `countedClassTests` (`status === 'published'`), falling back to `classTests` only when zero tests are published. Never render `DRAFT`/`ARCHIVED`-only theme tabs (which silently fall back to `sortedActiveThemes[0]` and display another theme's columns/scores).
    - When retiring/disabling a Vocabulary theme for a program, keep **both** layers in sync: `tests.status = 'DRAFT'` AND `theme_program_assignments.is_active = false`.
    - Before moving any theme/test with live student `attempts` to `DRAFT` or `is_active = false`, report the attempt count and get explicit user confirmation.

15. **Admin Table Max 2-Line / 2-Word-Per-Line Wrap Rule (Numeric & `NAME` Exempt)**:
    - Strictly scoped to Admin Workstation tables (`room.html`) inside `autoSizeTableColumns()` (`js/admin/datagrid.js`).
    - Non-numeric text cells wrap to **at most 2 lines**, ideally **1–2 words per line** (never shrinking narrower than the widest 2-word balanced line split so text never stacks to 3+ lines or clips).
    - **Exempt (stay single-line)**: `NAME`/`STUDENT NAME`, numeric/date/security columns (`DOB`, `NIS`, `PIN`, `AGE`, `BTC`/`BATCH`, `STEP`/`LVL`, `M/F`, `STATUS`, `PTS`, `SCR`, `AVG`, `GRD`), and any cell text containing digits (`/\d/`). When horizontal space allows, keep `PROVINCE` (`West Nusa Tenggara`) on 1 clean line without truncation.

16. **Zero-Conflict Rule Update Markers (`/learn` Cross-Check Protocol)**:
    Before adding or updating any rule/skill, always cross-check existing rules (`AGENTS.md`, `.agents/rules/*.md`, `.agents/skills/*/SKILL.md`) for contradictions and explicitly record what older clause is superseded:
    - *Supersedes `AGENTS.md` §2.7.1 (`W1..W7` label phrasing)*: Vocabulary topic headers use numeric **`1..N`** (not `W1..W7`), display **Grade symbols (`★, A–E`)** sorted DESC left-to-right, and open directly inside each `THEME` tab with no nested topic tabs.
    - *Supersedes `AGENTS.md` §2.9 legacy `RATE` phrasing*: Use **`SCR`** (per `AGENTS.md` §0.2.4), never `RATE`, for exam percentage headers.
    - *Supersedes older `auto-sync-all/SKILL.md` (formerly `sheets-attendance-sync/SKILL.md`) §5.4 backup note*: `supabase/clean_migration_bundle` now covers all **18 authoritative tables** (incl. `student_academic_assessments`, `class_sessions`, `session_attendance`, `student_final_examinations`, `tutor_profiles`).

17. **Admin Table CSS Cascade Traps (Buttons, Themed Headers, `sup`, Edit-Mode Dividers & `max-height`)**:
    - **Buttons inside `<td>`:** Always give colored action buttons class `.btn` (plus explicit `color: #FFFFFF !important` if styled inline with `var(--quad-c)`). Otherwise `html[data-institution="CEC"] body.admin-body[data-theme="light"] td [style*="var(--quad-c)"]:not(.btn)` overrides button text to `#b58900`.
    - **Custom 2-Tier Header Colors:** Scope custom group colors as `#admin-console <table-selector> thead.datagrid-thead tr th.<cls>` so they beat `body.admin-body[data-theme="light"] thead th:not([class*="super-hdr-theme-"])` (`color: #cccccc !important`).
    - **Ordinal Superscripts in Uppercase `<th>`:** Add `thead th sup { text-transform: none !important; font-size: 0.75em !important; vertical-align: super !important; line-height: 0 !important; }` so `1ˢᵗ`/`2ⁿᵈ`/`3ʳᵈ` stay lowercase.
    - **Light-Mode Edit-Mode Dividers:** Keep `#admin-console table th/td.super-hdr-divider` locked to `2px solid #525252 !important` under `body.admin-body[data-theme="light"].global-edit-mode-on` (never allow dark-theme white-alpha `rgba(255,255,255,0.55)` to hide dividers on light rows).
    - **Dynamic-Row `.table-wrap` Height:** Override global `.table-wrap { max-height: calc(100vh - 220px); }` with `.host .table-wrap { max-height: 100% !important; min-height: 0 !important; }` so shorter laptop viewports do not leave blank gaps beneath `bindDynamicRowMatrix()` tables.

18. **Zero Native `confirm()` / `prompt()` / `alert()` in Admin & Safe Inline Edit Persistence**:
    - Always use `window.showAdminConfirm()` / `window.showAdminPrompt()` (`js/admin/app.js`) instead of native browser `confirm()` / `prompt()` (`0` native dialogs allowed in `js/admin/*.js`). In Student/Tutor pages, persist revoked-session messages via `sessionStorage` + `showToast()` instead of `alert()`.
    - For inline Edit Mode tables backed by JSON blobs in `site_settings`, serialize writes with a promise queue (`enqueueSave`), store `data-prev` to revert invalid/failed edits, re-render summary counters (`paint(false)`) after save, disconnect `ResizeObserver` (`_dynRowObs`) before replacing `container.innerHTML`, and guard async in-memory caches with an epoch counter so in-flight responses cannot repopulate invalidated caches.

19. **Explicit `escapeHtml` Imports & Full-Scope Verification Reminders**:
    - Always import `escapeHtml` explicitly from `../app.js` in every ES module (do not rely on `window.escapeHtml`).
    - When editing `js/admin/drive-sheets.js` or `css/admin/*.css`, note that `node.exe` on Windows may live at `C:\Users\USER\AppData\Local\Programs\nodejs` if missing from default `PATH`.

20. **Custom Modal Header Alignment, Round-Ten Checkboxes & `svg-icons.js` Key Check**:
    - Custom modal headers (e.g., `.ds-modal-header`) MUST use `justify-content: flex-start; gap: 10px;` so Icon + ALL CAPS title stay anchored left; reserve `justify-content: space-between` strictly for the `60px` `.modal-footer` (`CANCEL`/`CLOSE` left, confirm CTA right, `40px` buttons).
    - Checkboxes inside tables or modals (`input[type="checkbox"]`) must obey Round-Ten sizing (`width: 20px; height: 20px;`), never `16px`.
    - Before calling `getSvgIcon('<name>')`, verify the key exists in `js/svg-icons.js` (e.g., `'link'` is absent — use `'file-text'`).

21. **Canvas Width Measurement & Repeat-Tag Fitting Guards (`autoSizeTableColumns` / `autoFitStudentNames`)**:
    - **Match Real Padding + Border**: Canvas `cellPad` in `js/admin/datagrid.js` MUST reflect actual computed `td` horizontal padding + border (`24px`, `PIN`: `28px`, `th`: `18px`) and font weight (`600 12px` body, `700 12px` for `PIN`/`STATUS`/`th`). Under-padding causes 5–7px clipping on `DOB`/`REGENCY`/`PROVINCE` at `1366×768` and `1440×900`.
    - **Scope `/\d/` Single-Line Bypass**: Inside `isWrapCol` (`BIRTHPLACE`, `EDUCATION`, `VILLAGE`, `ADDRESS`), NEVER let a digit inside a text value (e.g., `"SMKN 1 Pringgabaya"`) flip the entire column out of 2-line floor protection (`!isWrapCol && /\d/.test(txt)`).
    - **Never Crush Trailing Status/PIN Columns**: When absorbing residual `deficit < 0`, distribute cuts across flexible wrap columns first (excluding `EDUCATION`'s 2-line floor) — NEVER dump the entire deficit onto `allocated[allocated.length - 1]` (`STATUS`).
    - **Short Multi-Word Names + Repeat Tags**: In `autoFitStudentNames()` (`js/api.js`), allow non-card-header table cells to abbreviate down to `minFloor = Math.max(6, nickname ? nickname.length + 2 : 6)` (preserving `>= 1` full word per `§2.23`) and tighten `NAME` cell horizontal padding to `6px` so names like `"Rifky Ahmad - 133"` fit cleanly inside the locked `25%` `STUDENTS DATA` tier.
    - **Account for Inline Button Chrome (`.btn-level-up-cell`)**: When measuring compact columns like `STATUS` on canvas, add button chrome overhead (`+42px` for `12px` SVG icon + `4px` gap + `20px` button padding + `0.03em` uppercase tracking) whenever a cell contains `.btn-level-up-cell`, so `STEP UP` / `LEVEL UP` buttons never clip while tables without buttons stay compact.
