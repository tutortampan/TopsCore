# CURRENT STATE — TOPSCORE LMS

> **Purpose:** Single authoritative restart point across sessions and restarts.
> **Last Updated:** 2026-12-30
> **Current Milestone:** Phase 689 [COMPLETE] — `D — Data → Drive & Sheets` Registry, WA CEC Link Audit, English Area Sync (`C.132–C.135`), Legacy Secret Purge & 18-Table Backup
> **Status:** READY FOR USER REVIEW

---

## 1. System Architecture & Core Invariants

- **ABCD System Navigation & 4-Pillar Quadrant Colors (`AGENTS.md` §2.1 & `DECISION-094`)**:
  - `A — ADMIN`: Grade E Red (`var(--quad-a)` / `var(--grade-e)` — Red Wine `#B91C2E` light · `#EF4444` dark)
  - `B — BATCH`: Grade C Yellow (`var(--quad-b)` / `var(--grade-c)` — Honey `#B58900` light · `#FACC15` dark)
  - `C — CLASS`: Grade A Green (`var(--quad-c)` / `var(--grade-a)` — TOP Jade Tea `#15803D`/`#22C55E` · CEC Butterfly Pea `#0369A1`/`#38BDF8`)
  - `D — DATA`: Purple Ube Latte (`var(--quad-d)` — `#6B21A8` light · `#C084FC` dark)

- **Authoritative Grading Scale (Dynamic 9-Color Beverage Palette — `DECISION-094`)**:
  - Single Hybrid Light Theme (`CEC Theme` & `TOP Theme`, zero Dark Mode, shared brand accent **Honey Grade C** with pure white `#FFFFFF` text everywhere).
  - `★` (`100%`) / `A` Excellent (`87%–99%` default): **TOP Jade Tea** (`#15803D` / `#22C55E`) · **CEC Butterfly Pea** (`#0369A1` / `#38BDF8`). Student Result Page `100% ★` gimmick uses **Ube Latte Purple** (`#6B21A8` / `#C084FC`, predicate **`PERFECT`**).
  - `B` Very Good (`74%–86%`): **TOP Matcha** (`#65A30D` / `#6CE615`) · **CEC Mint Tea** (`#0D9488` / `#2DD4BF`).
  - `C` Good (`60%–73%`, **Passing Standard**): **Honey** (`#B58900` / `#FACC15`).
  - `D` Enough (`30%–59%`): **Thai Tea** (`#EA580C` / `#F47C2D`).
  - `E` Less (`0%–29%`): **Red Wine** (`#B91C2E` / `#EF4444`).
  - *Dynamic Anchoring*: Non-percentage/custom thresholds pass `(passMin, maxScore)` to `resolveDynamicTier(score, passMin, maxScore)` in `js/grading.js`. Pre-Tests (`passMin = null`) render neutral text.

- **Test & Curriculum Identification SSOT (`DECISION-077` & `DECISION-104`)**:
  - Program Code: Strictly 4 letters (`CAMP`, `EVNK`, `SHRT`, `TPTC`).
  - Class Code: `PROGRAM-LEVELCLASS` — Universal **5-letter** (`VOCAB`, `SPEAK`, `STORY`, `CONVR`, `GRMMR`, `BASIC`, `GFORS`, `PRONC`; Non-Level omit level: `EVNK-VOCAB`, `EVNK-CONVR`, `EVNK-SPEAK`, `SHRT-VOCAB`, `SHRT-SPEAK`, `TPTC-VOCAB`).
  - Test Code: `PROGRAM-LEVEL_CLASS-CODE-TYPE` — unified **5-letter** matching `classes.code` (e.g. `CAMP-3VOCAB-A1-TASK`, `CAMP-3VOCAB-D-EXAM`, `CAMP-1BASIC-A-EXAM`, `CAMP-2STORY-A1-TASK`, `EVNK-VOCAB-0G1-TASK`, `EVNK-CONVR-A1-TASK`, `SHRT-VOCAB-0A-EXAM`).
  - Room Code: Strictly hyphenated uppercase zero-space (`R-101`, `R-102`, `R-103`, `LAB-01`, `HAL-0A`, `HAL-0B`, `HAL-0C`).
  - Official Logos: `icons/cec-logo.svg` (3-block `C–E–C`) & `icons/top-logo.svg` (pure white lowercase `top`).

- **Repetitive Mastery, Passing Threshold & Speaking Rubric (`DECISION-099`, `100`, `101`)**:
  - Default Passing Threshold: **`60%`** (Grade C — Good), dynamically overridable per class/test (e.g., Camp 2nd Step Storytelling = `40%`).
  - Dynamic Task Repetitions: **`CEC` (and `Evnikom`) default `3x`** (range `1–7` per class/test in `site_settings` `class_test_settings_<classId>`); `Tamata`/`Sheraton` default `1x`. `EXAM` rows are always `1`.
  - Promotion & Alumni: **Manual-only** by Admin (`STEP UP` / `LEVEL UP`); Step 3 graduation gates on complete Final Exam scores + zero unpaid English Area fines.
  - Speaking Rubric: Universal **4-Pillar** (`F&C`, `GRM`, `VCB`, `PRN` @ 25% each).
  - Non-Gating Subjects (CEC): Basic English (1st Step) and GFS (2nd Step) are excluded from `AVG`, Certificates, and Step Promotion (`DECISION-092`).
  - Non-Level Programs: Level 0 renders as numeric `'0'` (`DECISION-066`). Alumni: Level X (`level_number = 99`, badge `X`).

- **Universal Spatial & UI Invariants (`DECISION-102` & `DECISION-103`)**:
  - Single-Screen 100vh lock with **`40px`** locked `#000000`/`#EEEEEE` bottom banner (`#bottom-app-banner` — `calc(100vh - 40px)`).
  - Spacing & Padding: Strict `10px` container gap & `10px` internal card padding (Round-Ten multiples).
  - Admin Sub Panel: `40px` height (`30px` in-panel buttons); Modal CTA Footer: **`60px`** (`10px + 40px + 10px`).
  - Two-Tier `60px` Solid Table Headers (Super-Header `30px` + Sub-Header `30px`); `STUDENTS DATA` locked `20%` (`<= 4` cols) / `25%` (`5` cols with `PIC`).
  - Single-Font Architecture: `100%` Inter, dual-scale (`20/16/14/12px`), zero sub-12px, tabular numbers.
  - Universal Borderless Person Bento Card (`.person-bento-card`): `border: none`, `10px` radius/gap, **`60px` 2-line dark header** (`.person-bento-head--2line`) with `50%` sharp logo, `3:4` auto-stretch avatar.
  - Language: `100%` English, zero subtitle clutter in headers, zero modal close `'X'`.

---

## 2. Active Verification Protocols

- **Master UI Audit**: `/check-ui` (`npm.cmd run check:ui` / `npm.cmd run check:spatial`)
- **Fast AST & Build Preflight**: `/verify` (`npm.cmd run test:fast`)
- **Universal Table Standardization**: `/check-table` (`npm.cmd run test:table`)
- **Color Governance & Contrast**: `/check-color` (`npm.cmd run test:color-ssot`)
- **Workspace & Script Hygiene**: `/clean` (`npm.cmd run check:hygiene`)

---

## 3. Key Files Map

- **Governance**: `AGENTS.md`, `.antigravityrules`, `.agents/rules/ui-invariants.md`, `.agents/rules/agent-workflow.md`, `.agents/rules/dynamic-grading-ssot.md`, `.agents/rules/table-matrix-guards.md`, `.agents/rules/mobile-clay-ssot.md`
- **Frontend App**: `room.html` (Admin), `cec-gate.html`, `top-gate.html`, `cec-desk.html`, `top-desk.html`, `lobby.html`, `test.html`, `speaking_project.html`, `result.html`
- **Core Engine JS**: `js/api.js`, `js/grading.js`, `js/test.js`, `js/project.js`, `js/dashboard.js`, `js/tutor.js`, `js/admin/app.js`, `js/admin/datagrid.js`, `js/admin/drive-sheets.js`
- **Drive & Sheets Sync Registry (`D — Data`)**: `site_settings.camp_batch_sheet_links` (CEC + TOP batch sheets), `site_settings.drive_operational_registry` (English Area, Operations, Docs, Master Data), `supabase/functions/sync-sheets` (server-side `Deno.env` secrets only — zero legacy client secrets in `site_settings`).
- **Backup & Post-Sync Protocol**: `scripts/export_clean_migration_bundle.mjs` (18 authoritative tables incl. `SAA`, `SFE`, `class_sessions`, `session_attendance`, `tutor_profiles`); `.agents/skills/auto-sync-all/SKILL.md` §5.
- **Master Stylesheets**: `css/style.css`, `css/admin/*.css` (bundled to `css/admin.css`), `css/auth.css`, `css/tutor.css`, `css/dashboard.css`, `css/test.css`, `css/project.css`, `css/result.css`
- **Edge Functions**: `supabase/functions/start-test`, `submit-test`, `speech-evaluation`, `evaluate-test`
