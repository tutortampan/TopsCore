---
name: auto-sync-all
description: >-
  Full-cycle auto-sync, mismatch detection, recency resolution, Sheets/attendance guards, and backup workflow across TopsCore LMS (Supabase), Google Drive, Google Sheets, and Local Backup (`clean_migration_bundle`). Triggered by /auto-sync-all, /sync-all, or whenever synchronizing Drive, Sheets, System, students, grades, attendance, or Backup data. Always detects all differences first and asks for user confirmation before overwriting conflicts.
---

# Auto-Sync All & Google Sheets ↔ Supabase SSOT

Orchestrates a **safe, full-scope synchronization** across **Supabase (System)**, **Google Drive & Google Sheets**, and **Local Backup** (`supabase/clean_migration_bundle/`), including all attendance checkbox rules, score ceilings, `examiner_*` guards, and post-sync verification.

> **Execution Standard — "Leave no stone unturned":** Lakukan setiap discovery, pembacaan sheet, pemetaan varian siswa/batch/kelas (`NIS`/nama/repeat), validasi batas nilai/absensi, deteksi diff, sinkronisasi, dan pembersihan secara **teliti, presisi, hati-hati, cepat, cermat, tepat, dan akurat** — cek seluruh sheet, tab, range penuh, formula, cutoff tanggal, read-back SQL, serta parity backup sampai tuntas tanpa silent drop atau satu pun detail terlewat.

---

## 1. Source-of-Truth & Data Flow Matrix (Non-Negotiable)

| Domain / Layer | Authoritative Rule | Direction |
| :--- | :--- | :--- |
| **Strict Scope** | **Learning-only:** Attendance (`ABSEN`), English Area, Grades (`LEMBAR PENILAIAN`), and core Student/Alumni/Batch/Master mirrors. **Exclude** dorm cleanliness, religion logs, meeting minutes, Study Outside, Rujak Party, Funday. | Filter at discovery |
| **CBT Scores** (`Vocabulary`, `2nd Storytelling`, `Basic Exam`, CBT tasks/exams) | **Supabase (`attempts`) ALWAYS wins.** | **Auto-PUSH:** System → Google Sheets (`NILAI TUTOR MATERI`) |
| **Manual Scores** (`Speaking`, `Grammar`, `GFS`, `Pronunciation`, `PT`), **Attendance (`ABSEN`)**, **English Area** | **Recency wins as recommendation:** compare `Drive modifiedTime` / sheet values vs `Supabase updated_at`. **Always ask before overwriting conflicts.** | Bidirectional (confirmed winner only) |
| **Core Master Entities** (`students`, `batches`, `levels`, `tutor_profiles`, `tests`) | **Supabase** is canonical (flag sheet roster mismatches; never deactivate active students automatically). | System → Mirrors / Report diffs |
| **Backup** (`supabase/clean_migration_bundle/` — 18 tables + Drive archives) | **Strictly one-way follower (read-only sink).** NEVER overwrites System or Sheets (except during explicit disaster-recovery restore). | **System + Sheets → Backup** |

---

## 2. Mandatory 5-Phase Execution Workflow

### Phase 1 — Preflight & Full Discovery (Read-Only)
1. **Verify plugin connections:** run `list_plugin_accounts` (`gdrive`, `gsheets`, `supabase_mcp`).
2. **Load live registries from Supabase (explicit columns, zero `select('*')`):**
   - `site_settings.camp_batch_sheet_links` (per-batch grades + Step 1–3 attendance).
   - `site_settings.drive_operational_registry` (English Area, active attendance continuations, TOP master mirrors, and **any newly pasted links from `+ ADD LINKS` Bulk Analyzer**).
   - `site_settings` keys matching `english_area_batch_%`.
   - Confirm zero legacy plaintext secrets (`sheets_webapp_secret`, `sheets_webapp_url`) exist in `site_settings`.
3. **Discover new links across all 3 intake channels (deduplicated by Google File ID):**
   - **Channel A — Chat Paste:** if the user pastes raw URLs or WhatsApp message snippets in chat, extract all unique Google Drive/Sheets/Docs IDs (strip `?usp=sharing`, `?usp=drivesdk`, `#gid=...`), cross-check against both Supabase registries, and flag duplicates/overlaps.
   - **Channel B — WhatsApp Group Scan (`LINK LPM CAMP`):** **only when explicitly permitted/requested by the user**, use `chrome_devtools` browser subagent to read newly posted links since the last sync date (never inspect unrelated personal chats, never bypass logins/CAPTCHAs).
   - **Channel C — Drive Search & Bulk Inbox:** search `tutortampan@gmail.com` Drive for renamed/newer `ABSEN`, `LEMBAR PENILAIAN`, `ENGLISH AREA`, and `TOP` sheets (`modifiedTime`), plus inspect any `source: "Bulk Paste Analyzer"` entries newly added in `D — Data → Drive & Sheets`.
   - Enforce **Strict Learning-Only Scope** across all channels (automatically flag/skip dorm cleanliness, religion logs, meeting minutes, Study Outside, Rujak Party, Funday).
4. **Rate-limit safety:** pace `gsheets` / `gdrive` calls by **`600–900 ms`** (`Start-Sleep -Milliseconds 800`) to avoid HTTP `429`. Always inspect **full populated ranges + `--value-render-option FORMULA`** before reporting any row as missing (never assume truncated ranges like `A1:H25` are complete).
5. **PowerShell JSON Encoding & Safe Secret Probe:**
   - PowerShell `>` redirection writes **UTF-16LE** JSON for `gsheets`/`gdrive` CLI output; decode UTF-16LE BOM safely in scratch Node parsers or capture stdout directly instead of redirecting.
   - Check legacy `site_settings` secret keys (`sheets_webapp_secret`, `sheets_webapp_url`) with `select=key,updated_at` ONLY (never fetch `value`). Before purging any legacy secret row, verify `Deno.env` secrets are live with a harmless invalid-action probe (`POST /functions/v1/sync-sheets` with `{"action":"__env_probe__"}` → expect `HTTP 400 Invalid or disallowed action`, not `500`).

### Phase 2 — Full Diff & Recency Detection (Read-Only)
Compare **System (Supabase)** ↔ **Drive & Sheets** ↔ **Local Backup (`manifest.json`)** across every active & relevant batch (`CEC` & `TOP`):
1. **Link & Sheet Drift:** renamed sheets, newer duplicate files, unlinked active batches, or superseded `attendance["1"|"2"|"3"]` links.
2. **Roster Diff:** active students present in System vs sheet (`DATABASE` / `REKAPAN ABSENSI` / `C. XXX`). Match by base `NIS` (strip `-R` repeat suffix), then normalized name. Check `session_attendance` before classifying any student as inactive.
3. **CBT Score Diff:** compare authoritative `attempts` against `NILAI TUTOR MATERI` (`System → Sheet` queue).
4. **Manual Scores, Attendance & English Area Diff:** compare values, row counts, and timestamps (`Drive modifiedTime` vs `Supabase updated_at` vs `manifest.exported_at`). Flag which side is **newer** and whether formulas would be affected.
   - If an English Area sheet lacks a `PAID` column, **do NOT guess `debt = 0`** — surface it in Phase 3 for explicit policy confirmation (established CEC rule: batches other than `135` and `136` are paid in full).
5. **Backup Freshness & Coverage:** compare `supabase/clean_migration_bundle/manifest.json` (`exported_at`, 18 tables, `0` legacy secret hits) against live Supabase counts.
   - Also check whether legacy `supabase/sheets_export_snapshot/` files are stale relative to `manifest.exported_at` and report drift explicitly.

### Phase 3 — Mandatory Confirmation Gate (STOP & ASK FIRST)
> **STRICT RULE:** **Do NOT write, overwrite, archive, or delete any conflicting data before user confirmation.**

Present ONE concise, scannable **Sync Diff & Proposal Table** grouped by decision type:

| # | Area / Batch | System (Supabase) | Google Sheet / Drive | Newer / Recommended Winner | Proposed Action |
| :--- | :--- | :--- | :--- | :--- | :--- |

Include clearly:
- **Exact mismatches & updates detected** (with counts, dates, and student/NIS samples).
- **CBT auto-push queue** (`System → Sheet`) listed explicitly for approval.
- **Any ambiguous policy choices** (e.g., missing `PAID` columns, repeat students, archive vs keep active).
- **Reminder:** once confirmed, **Backup will refresh last (`System + Sheets → Backup`)**.

Wait for explicit user confirmation (e.g., "apply all", or selective item numbers).

### Phase 4 — Execute Confirmed Sync (`System ↔ Sheets → Backup`)
1. **Apply ONLY confirmed items:**
   - **CBT push:** push verified Supabase `attempts` scores to target Google Sheets (`NILAI TUTOR MATERI`).
   - **Confirmed manual/attendance/English Area sync:** write using the narrowest range (`gsheets mutate write`) on Sheets or explicit JSON upserts on Supabase, preserving all `VLOOKUP`/`SUM` formulas.
   - **Registry update:** update `camp_batch_sheet_links` / `drive_operational_registry` (`updatedAt` + factual `notes`).
2. **Refresh Backup LAST (one-way sink):**
   - Run `node scripts/export_clean_migration_bundle.mjs` (18 authoritative tables incl. `tutor_profiles`, `student_academic_assessments`, `student_final_examinations`, `class_sessions`, `session_attendance`, best `attempts`, `site_settings`, `audit_logs`).
   - Confirm `legacy_secret_hits === 0` inside `supabase/clean_migration_bundle/site_settings.json`.

### Phase 5 — Post-Sync Verification & Report
Execute **§5 Post-Sync Verification & Completion Protocol** below (6-step close-out checklist).

---

## 3. Guardrails & Prohibitions
- **Never** skip Phase 3 (Ask First) when conflicts, replacements, or ambiguous data exist.
- **Never** restore or copy data from **Backup → System/Sheets** during normal sync (Backup is a strict one-way sink).
- **Never** import non-learning docs (cleanliness, religion reports, meeting minutes, outings/parties).
- **Never** run destructive `delete-sheet`, `delete-rows`, `clear`, or DB `DELETE` without explicit approval.
- **Never** write plaintext secrets (`sheets_webapp_secret`) into `site_settings` or exported JSON.

---

## 4. Google Sheets & Attendance Rules (SSOT)

### 4.1 Link Structure (`site_settings.camp_batch_sheet_links`)
- **Single-Door UI Entry (Zero Scattered Sync Buttons):** All Admin Google Sheets Pull/Push triggers live exclusively in **`D — Data → Drive & Sheets → Batch Sheets`** (`js/admin/drive-sheets.js`: **`Grades`** → `openCampSheetTranslatorModal()`, **`Att.`** → `openAttendanceSheetsSyncModal()`). Do **NOT** re-add redundant sync buttons inside `B — Batch` Roster/Attendance or `C — Class` Attendance sub-panels (`#btn-camp-sheet-sync-link`, `#batch-att-sheets-sync-btn`).
- **Sync Safety Guards (Code):** Use nullish coalescing (`url ?? existing.url ?? ''`) so clearing a stored URL actually persists; always select mutable columns (e.g., `phone`) in student fetch/diff queries before upserting so blank defaults never trigger false diffs or overwrites; guard read-metadata failures (`secretMetaRes?.error`) as `UNKNOWN` (`var(--grade-c)`), never false `CLEAN`.
- **1 Grades link** per batch (`url`) + **3 Attendance links** per batch (`links.attendance["1"|"2"|"3"]`).
- **Strict Learning-Only Scope:** Only track/sync **Attendance (`ABSEN`)**, **English Area**, and **Grades (`LEMBAR PENILAIAN`)** (plus core Student/Alumni/Master mirrors). Do **NOT** import non-learning docs or sheets (e.g., dormitory cleanliness/religion reports, meeting minutes, Study Outside, Rujak Party, Funday).
- Do NOT download 40–100 MB Attendance `.xlsx` files in browser; read specific tabs via `gsheets readonly read`.
- Note: `DATABASE` (`gid=1430231804`) is NOT attendance; real attendance lives in `REKAPAN ABSENSI ` and per-class tabs.

### 4.2 Attendance Checkbox Rule (INVERTED — CRITICAL)
- **`TRUE` (checked) = ABSENT (`ALPHA`)**
- **`FALSE` (unchecked) = PRESENT (`PRESENT_PROXIMITY`)**
- **Blank cell / missing checkbox OR blank `NIS`/`NAMA` row** = **SKIP** (never overwrite real Supabase rows with blank templates like `TS MR. AMRUL` or `TS MS. ELYSA`).

### 4.3 Safety Guards Before Writing Data
1. **Enrollment-Date Cutoff:** Derive max meeting number from `batches.enrollment_date` vs today (`Mon–Fri` = 5/wk, `Mon–Sat` Vocab = 6/wk). Never import future-week template checkboxes.
2. **Score Bounds Check:** Validate raw scores against sheet column headers before upserting (e.g., `GFS ≤ 20`, `Speaking ≤ 25`, `Vocab PT ≤ 30`).
3. **Deduplication & Pagination:** Keep 1 `class_sessions` row per `(batch_id, class_id, session_number)`. Always scope `class_sessions` by `batch_id` and paginate `session_attendance` by `student_id` in `1,000`-row chunks.
4. **Former Students Who Became Tutors:** Copy demographics + `photo_url` directly from their `students` alumni row into `tutor_profiles` and `site_settings.deck_faculty_registry`.
5. **Display Conventions:**
   - Present mark in Admin Attendance tables = **`✓`** (`#111111` CEC, `#011724` TOP, `#FFFFFF` in dark footer legend).
   - All `Muhammad` variants display strictly as **`M.`** in UI (legal DB value untouched).

### 4.4 Final Exam & `STEP UP` Audit Notes
1. **Cross-Check `LEMBAR NILAI EXAM` for Step 3 Blockers:** If a CEC Step 3 student is missing `STEP UP`, check `student_final_examinations.examiner_*` against the batch sheet tab **`LEMBAR NILAI EXAM`** (not only `KALKULASI NILAI AKHIR`). `NULL` examiner scores block `STEP UP` even when `tutor_*` scores are populated.
2. **Generated Column Guard:** `student_final_examinations.examiner_total` is a Postgres generated column — omit it from `UPDATE ... SET` (update only `examiner_fluency`, `examiner_pronunciation`, `examiner_idea`, `examiner_grammar`).
3. **Enum Cast Guard:** `tests.test_type` is a Postgres enum — cast `test_type::text` before calling `COALESCE(..., '')` or `LOWER(...)` in SQL queries.

---

## 5. Post-Sync Verification & Completion Protocol (Mandatory After Every Sync)
Whenever a sync (`PULL` Sheet → Supabase, `PUSH` Supabase → Sheet, batch link update, or backup export) completes, ALWAYS execute this 6-step close-out checklist before declaring the sync done:

1. **Row-Count & Diff Verification (Zero Silent Drop):**
   - Compare before/after counts for every touched table (`student_academic_assessments`, `class_sessions`, `session_attendance`, `attempts`, `site_settings`).
   - Flag any student count mismatch between Supabase active roster and the sheet tab (e.g., dropped, repeat, or late-enrolled students) and never delete/overwrite populated rows with blank templates.
2. **Boundary & Invariant Spot-Check:**
   - Verify attendance checkboxes respected the inverted rule (`TRUE = ALPHA`, `FALSE = PRESENT`, blank = skip) and stayed within the `enrollment_date` meeting cutoff.
   - Verify no score exceeded its sheet header ceiling (`GFS ≤ 20`, `Speaking ≤ 25`, `Vocab PT ≤ 30`) and no `NULL` `examiner_*` score silently blocks Step 3 `STEP UP`.
3. **Update Registry Metadata & Clear Caches:**
   - Keep `site_settings.camp_batch_sheet_links` (per-batch grades + Step 1–3 attendance) and `site_settings.drive_operational_registry` (`ATTENDANCE`, `ENGLISH AREA`, `OPERATIONS`, `DOCS`) updated with `updatedAt` and clear factual `notes`.
   - Call `clearAdminCache()` / refresh **`D — Data → Drive & Sheets`** so Admin sees accurate links and counts immediately (zero auto-polling).
4. **Refresh Backup Snapshot & Secret Hygiene Check:**
   - After significant data or registry updates, refresh local backup (`node scripts/export_clean_migration_bundle.mjs`) and confirm zero client-readable legacy secrets (`sheets_webapp_secret`, `sheets_webapp_url`) exist in `site_settings` or exported JSON.
   - Confirm `supabase/clean_migration_bundle/manifest.json` covers all **18 authoritative tables** (incl. `student_academic_assessments`, `class_sessions`, `session_attendance`, `student_final_examinations`, and `tutor_profiles`). *(Supersedes older note listing those 5 tables as excluded.)*
5. **UI & Verifier Gate (When Code/UI Changed):**
   - If sync UI or scripts were modified, run `npm.cmd run test:fast`, `npm.cmd run check:ui`, and `npm.cmd run check:hygiene`, plus confirm live browser rendering has zero console errors and zero clipping.
6. **Structured Sync Audit Summary (Report to User):**
   - Always close with a concise summary containing: **Source & Target IDs**, **Rows Added / Updated / Skipped**, **Mismatches / Outliers Requiring Review**, **Backup Freshness Timestamp**, and **Pending Manual Decisions** (never `git commit` / `git push` unless explicitly instructed).
