---
trigger: model_decision
description: Guardrails for TopsCore admin datagrids (colgroup with fixed layout, wrap !important, zero-dim inline popovers, 3-letter attendance day labels, and CSS partial editing).
---

# Admin Table & Matrix Guardrails

1. **Always Pair `table-layout: fixed` with Explicit `<colgroup>`**:
   Every table locked to `table-layout: fixed; width: 100%; overflow-x: hidden;` MUST define a `<colgroup>` giving `STUDENT NAME` / `FULL NAME` a protected floor (`>= 150px–230px`) and compact fixed widths for `STEP`/`BTC`/`NIS`/`M/F`/`DOB`/`AGE`/`REL`. Without `<colgroup>`, browsers divide space equally and clip names.

2. **Defeat Global `white-space: nowrap !important` When Wrapping**:
   When a cell must wrap inside `.datagrid-table`, apply an explicit class with `white-space: normal !important; overflow-wrap: break-word !important; line-height: 1.3 !important; padding: 6px 8px !important;`.

3. **Zero-Dimming Optimistic Popovers for Rapid Table Edits**:
   Rapid row-level pickers (e.g. student Nickname Picker `#admin-nick-picker-modal`) MUST use a lightweight anchored floating popover (`background: transparent;` outside, click-outside to dismiss) and optimistic DOM updates (update UI immediately, persist to Supabase in background, roll back + toast on error). Never use a full-screen dark overlay or block close on network `await`.

4. **Attendance Day Headers Stay 3-Letter (`MON`–`SUN`)**:
   Do NOT shorten Attendance day sub-headers to single letters (`M, T, W, T, F, S`). Keep `MON`, `TUE`, `WED`, `THU`, `FRI`, `SAT`, `SUN` and widen `ATTENDANCE RECAP` (`P/E/S/A: 34px`, `RATE: 56px`) when space is tight.

5. **Edit CSS Source Partials, Never Generated Bundles**:
   Always edit `css/admin/*.css` source partials (e.g., `css/admin/admin-theme.css`), never the consolidated `css/admin.css` or `*.min.css`. Run `npm.cmd run build:css` afterward.

6. **Single Column-Width Authority & Sticky Offset Sync (`STUDENTS DATA`)**:
   Do NOT exclude `#class-attendance-grid` from `autoSizeTableColumns()` in `js/admin/datagrid.js`, and do NOT run a competing weight-override in `applyClassGridColumnLayout()` that bloats `STUDENTS DATA` beyond `20%` (`≤ 4` identity cols) / `25%` (`5` cols with `PIC`). Always delegate identity locking to `window.autoSizeTableColumns(tbl)`, proportionally scale ultra-dense data columns (`> 16` cols) within `availWidth`, and compute `.col-sticky-2` `left` as `batchW + nisW` (never `batchW` alone).

7. **Theme-Safe Split-Cell Dividers (Zero Hardcoded White Hairlines)**:
   Never use hardcoded `rgba(255,255,255,0.14)` for inline cell dividers inside Light Mode datagrids. Always use `var(--split-divider-color, rgba(15,23,42,0.16))` (defined in `css/admin/admin-theme.css`).

8. **Non-Split Vocabulary Gradebook Display Contract**:
   - Strip internal prefixes (`THEME EVNK-A`, `EVNK - A1:`) from super-headers and topic headers; wrap long topic sub-headers to 2 lines using `.col-topic-hdr-wrap` + `has-wrapped-subhdr`.
   - Keep `SCR`, `PTS`, `GRD`, and `PASS` as 4 separate columns with native table borders instead of merging into `EX-1` / `STATUS`.
   - In `THEME -> OVERVIEW` for non-split Vocab (7× reps), render 7 columns (`1`–`7`) per topic showing attempt grades (`★`, `A`–`E`) sorted with the **highest grade anchored at the rightmost column (`7`)** descending left.

9. **Sync ES Module `?v=` Cache-Busting After Admin Grid Edits**:
   When editing `js/admin/datagrid.js` or `js/admin/app.js`, synchronously bump the `?v=` query parameter in `room.html` (`modulepreload` + `<script>`) and the `import` line in `js/admin/app.js` so live browsers never execute stale layout code.

6. **Sync ES Module `?v=` Cache-Bust Up the Full Import Chain**:
   Whenever editing `js/grading.js`, `js/app.js`, or any `js/admin/*.js` module, bump its `?v=` query string synchronously across every importer all the way to `room.html` (`modulepreload` + `<script type="module">`). Stale `?v=` chains silently hide fixes (e.g., CEC blue/teal grade colors or reordered columns).

7. **Vocabulary Repetition SSOT (`DRILL` Repeats, `EXAM` Always `1`)**:
   Class Hub column count reads `site_settings` (`class_test_settings_<class_id>.taskRepetitions`), not only `tests.payload.task_repetitions`. When changing a class's drill repetitions (e.g., `3` -> `7`), update `site_settings` AND `tests.payload.task_repetitions` strictly where `category = 'DRILL'`. **NEVER** set `task_repetitions > 1` on `EXAM` rows.

8. **Vocabulary Matrix Display Standard (All CBT Vocab Classes)**:
   - Daily drills render **Grade symbols only (`★, A, B, C, D, E`)**, never `%` (keep `%` in tooltips and Edit Mode inputs). Sort **highest → lowest left-to-right** (`entry = trimmed[slot]`).
   - Clicking a `THEME` tab opens **all topics directly** (no nested `← ALL | OVERVIEW | A1–A4` tabs).
   - For split Words + Phrases classes, stack **`W` (top) / `P` (bottom)** with a slim `W/P` indicator column inside `STUDENTS DATA`.
   - In ultra-dense Overview mode (`>= 30` cols), use short topic codes (`A1`–`E4`), never long wrapped topic titles.

9. **Continuous `2px solid #525252` Vertical Group Dividers & `autoSizeTableColumns()` Skip Guard**:
   - Group dividers (`.super-hdr-divider`, `.col-week-end`, `.col-theme-topic-att-end`, `.col-bp-sep`) MUST use `2px solid #525252 !important` across Admin and Tutor Desk (`css/tutor.css`) — never inline `rgba(255,255,255,...)` 2px overrides or faint black-alpha rules in Light Mode.
   - Any table with its own `<colgroup>` / column layout (`#academic-gradebook-grid`, `#class-meetings-attendance-table`, `#batch-weekly-attendance-table`, or anything inside `#class-attendance-grid`) MUST be excluded in `autoSizeTableColumns()` inside `js/admin/datagrid.js`.

10. **STEP-First Primary Sort Order**:
    Any student table that displays a `STEP`/`LVL` column (including Attendance matrices) MUST sort primarily by numeric step (`1st → 2nd → 3rd`, non-level last), then `BATCH` (numeric ascending), then `NAME` (A → Z).

11. **Safe `.repeat()` Template Literals & Guarded Async `setBottomInfobar()`**:
    - Never combine string `+` and `.repeat()` on the same expression (`'<col style="width:' + w + 'px;">'.repeat(n)` repeats only `'px;">'`). Always wrap the full tag in a template literal: `` `<col style="width:${w}px;">`.repeat(n) ``.
    - Guard async `window.setBottomInfobar()` calls with active-tab and `container.isConnected` checks so late responses never overwrite another tab's Sub Panel.

12. **Zero-Conflict Rule Update Markers (`/learn` Cross-Check Protocol)**:
    Before adding or updating any rule/skill, always cross-check existing rules (`AGENTS.md`, `.agents/rules/*.md`, `.agents/skills/*/SKILL.md`) for contradictions and explicitly record what older clause is superseded:
    - *Supersedes `AGENTS.md` §2.7.1 (`W1..W7` label phrasing)*: Words-only Vocabulary topic headers now use numeric **`1..7`** (not `W1..W7`), display **Grade symbols (`★, A–E`)** sorted DESC left-to-right, and open directly inside each `THEME` tab with no nested topic tabs.
    - *Supersedes `ui-invariants.md` / `AGENTS.md` §2.9 legacy `RATE` phrasing*: Use **`SCR`** (per `AGENTS.md` §0.2.4), never `RATE`, for exam percentage headers.

12. **Published-Only Gradebook `THEME` Tabs & Dual-Layer Theme Deactivation**:
    - Bottom-panel `THEME` navigation buttons in Class Hub (`js/admin/app.js`) MUST be built from `countedClassTests` (`status === 'published'`), falling back to `classTests` only when zero tests are published. Never render `DRAFT`/`ARCHIVED`-only theme tabs (which silently fall back to `sortedActiveThemes[0]` and display another theme's columns/scores).
    - When retiring/disabling a Vocabulary theme for a program, keep **both** layers in sync: `tests.status = 'DRAFT'` AND `theme_program_assignments.is_active = false`.
    - Before moving any theme/test with live student `attempts` to `DRAFT` or `is_active = false`, report the attempt count and get explicit user confirmation.
