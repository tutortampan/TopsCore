---
name: sheets-attendance-sync
description: >-
  Authoritative workflow for synchronizing TopsCore LMS students, grades (CBT push vs manual pull), and attendance between live Supabase and CEC Google Sheets via gsheets CLI.
---

# Google Sheets ↔ Supabase Sync SSOT

## 1. Source of Truth Matrix
| Data | Authoritative Source | Direction |
| :--- | :--- | :--- |
| Students, Batches, Levels, Tutors, Schedules | Supabase (`students`, `batches`, `levels`, `tutor_profiles`, `site_settings.deck_*`) | Supabase → Room / Desk / Lobby (zero hardcoded fallbacks) |
| CBT Scores (`Vocabulary`, `2nd Storytelling`, `Basic Exam`) | Supabase (`attempts`) | **PUSH:** Supabase → Google Sheet (`NILAI TUTOR MATERI`) |
| Manual Scores (`Speaking`, `Grammar`, `GFS`, `Pronunciation`, `PT`) | Google Sheet (`LEMBAR PENILAIAN CAMP XXX`) | **PULL:** Sheet → Supabase (`student_academic_assessments`) |
| Attendance | Tutor Desk (real-time) / CEC Attendance Sheet (`ABSEN C. ...`) | Sheet → Supabase (`class_sessions` + `session_attendance`) |

## 2. Link Structure (`site_settings.camp_batch_sheet_links`)
- **1 Grades link** per batch (`url`) + **3 Attendance links** per batch (`links.attendance["1"|"2"|"3"]`).
- Do NOT download 40–100 MB Attendance `.xlsx` files in browser; read specific tabs via `gsheets readonly read`.
- Note: `DATABASE` (`gid=1430231804`) is NOT attendance; real attendance lives in `REKAPAN ABSENSI ` and per-class tabs.

## 3. Attendance Checkbox Rule (INVERTED — CRITICAL)
- **`TRUE` (checked) = ABSENT (`ALPHA`)**
- **`FALSE` (unchecked) = PRESENT (`PRESENT_PROXIMITY`)**
- **Blank cell / missing checkbox OR blank `NIS`/`NAMA` row** = **SKIP** (never overwrite real Supabase rows with blank templates like `TS MR. AMRUL` or `TS MS. ELYSA`).

## 4. Safety Guards Before Writing Data
1. **Enrollment-Date Cutoff:** Derive max meeting number from `batches.enrollment_date` vs today (`Mon–Fri` = 5/wk, `Mon–Sat` Vocab = 6/wk). Never import future-week template checkboxes.
2. **Score Bounds Check:** Validate raw scores against sheet column headers before upserting (e.g., `GFS ≤ 20`, `Speaking ≤ 25`, `Vocab PT ≤ 30`).
3. **Deduplication & Pagination:** Keep 1 `class_sessions` row per `(batch_id, class_id, session_number)`. Always scope `class_sessions` by `batch_id` and paginate `session_attendance` by `student_id` in `1,000`-row chunks.
4. **Former Students Who Became Tutors:** Copy demographics + `photo_url` directly from their `students` alumni row into `tutor_profiles` and `site_settings.deck_faculty_registry`.
5. **Display Conventions:**
   - Present mark in Admin Attendance tables = **`✓`** (`#111111` CEC, `#011724` TOP, `#FFFFFF` in dark footer legend).
   - All `Muhammad` variants display strictly as **`M.`** in UI (legal DB value untouched).

## 5. Final Exam & `STEP UP` Audit Notes
1. **Cross-Check `LEMBAR NILAI EXAM` for Step 3 Blockers:** If a CEC Step 3 student is missing `STEP UP`, check `student_final_examinations.examiner_*` against the batch sheet tab **`LEMBAR NILAI EXAM`** (not only `KALKULASI NILAI AKHIR`). `NULL` examiner scores block `STEP UP` even when `tutor_*` scores are populated.
2. **Generated Column Guard:** `student_final_examinations.examiner_total` is a Postgres generated column — omit it from `UPDATE ... SET` (update only `examiner_fluency`, `examiner_pronunciation`, `examiner_idea`, `examiner_grammar`).
3. **Enum Cast Guard:** `tests.test_type` is a Postgres enum — cast `test_type::text` before calling `COALESCE(..., '')` or `LOWER(...)` in SQL queries.
