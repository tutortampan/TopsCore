# PRODUCT SPECIFICATION — TOPSCORE LMS

## 1. Overview
TopsCore is an institutional, data-efficient, low-egress English Learning Management System (LMS) powered by an AI Test Evaluation Engine. It manages Institutions, Programs, Classes, Levels, Modules, Tests (Tasks & Exams), Student Submissions, Progression, and Admin Operations. All user interfaces, prompts, and system messages are in Direct English Only.

## 2. Core Hierarchy
```text
INSTITUTION
  └── PROGRAM
        ├── BATCHES
        │     └── STUDENTS (Grouped by Batch)
        │
        └── CLASSES (Formerly 'Subjects')
              └── TESTS (Tasks & Exams)
                    └── MODULES (AI Evaluation Engines)

STUDENT + TEST
  └── ATTEMPT
        └── ATTEMPT ANSWER

STUDENT + CLASS
  └── PROGRESS
```

## 3. Key Non-Negotiable Requirements
- **Standing Operational Discipline (`AGENTS.md` §0.2)**: Execute directly, accurately, and strictly within explicit user instructions with verified results.
- **Admin Primary Navigation (ABCD System)**:
  1. `A — ADMIN` (Allocation, Board, Curriculum, Desk, English Area)
  2. `B — BATCH` (Batches, Rosters, Progress, Student Attendance, Alumni)
  3. `C — CLASS` (Active Classes, Learning Sessions, Rosters, Class Tests)
  4. `D — DATA` (Vocabulary Vault, Item Banks, Modules, System Settings, Audit Logs)
- **Student Business ID**: No business-facing Student ID anywhere. UUID internal PK only (maps to `auth.users`).
- **Student Login (`AGENTS.md` §2.3)**: `INSTITUTION -> PROGRAM -> BATCH -> STUDENT NAME -> PERSONAL PIN`. Server validates that the student belongs to the program, batch, and institution, is active, and the PIN matches the hashed record.
- **Class & Test Naming Formulas (`DECISION-077`)**: Universal **5-letter** standard for both class and test codes. Class code = `PROGRAM-LEVELCLASS` (omit level ordinal on Level 0 programs, e.g. `EVNK-VOCAB`, `EVNK-CONVR`, `EVNK-SPEAK`). Test code = `PROGRAM-LEVEL_CLASS-CODE-TYPE` (e.g. `CAMP-3VOCAB-A1-TASK`, `EVNK-CONVR-A1-TASK`). Test types are strictly `TASK` or `EXAM` (legacy `QUIZ` eradicated).
- **Scoring & Retakes**: Unlimited retakes bounded by availability windows. The main report card stores the **HIGHEST** score. Global average counts unopened/unattempted available modules as `0`. Tutors have manual override privileges via official Sub Panel actions.
- **Prerequisites & Passing Threshold (`DECISION-094` & `DECISION-100`)**: Dynamic multi-level prerequisites supporting 0 to N parent tests and dynamic `passMin` (default **`60%` — Grade C Good**; overridable per class/test, e.g., Camp 2nd Step Storytelling = `40%`).
- **Stateless AI Media Pipeline**: Supabase stores ONLY structured text/JSON. Media (audio/photos) is processed transiently in the browser, sent directly to the AI API for evaluation via Edge Functions, and immediately discarded.
- **Official Dynamic 5-Color Pass-Anchored Grading Scale (`DECISION-094`, Beverage Palette SSOT)**:
  - `★` (`100%`): **Excellent** *(Student View / Result: **Perfect**)* — `var(--grade-a)` (Result gimmick: `var(--grade-star)` `#C084FC` / `#6B21A8`)
  - `A` (`87% – 99%` / top 1/3 above `passMin`): **Excellent** — `var(--grade-a)` (**TOP** Jade Tea `#22C55E`/`#15803D` · **CEC** Butterfly Pea `#38BDF8`/`#0369A1`)
  - `B` (`74% – 86%` / middle 1/3 above `passMin`): **Very Good** — `var(--grade-b)` (**TOP** Matcha `#6CE615`/`#65A30D` · **CEC** Mint Tea `#2DD4BF`/`#0D9488`)
  - `C` (`60% – 73%` / lower 1/3 from `passMin`): **Good** *(Official Passing Standard)* — `var(--grade-c)` (**Honey** `#FACC15`/`#B58900`, pure white `#FFFFFF` text everywhere)
  - `D` (`30% – 59%` / upper 1/2 below `passMin`): **Enough** *(Below Pass)* — `var(--grade-d)` (**Thai Tea** `#F47C2D`/`#EA580C`)
  - `E` (`0% – 29%` / lower 1/2 below `passMin`): **Less** *(Below Pass)* — `var(--grade-e)` (**Red Wine** `#EF4444`/`#B91C2E`)
  - **Special System Tokens**:
    - `Grade R (Remedial)`: Honey (`var(--grade-c)`), score capped at `60%`.
    - `Grade F (Forgiven / Waiver)`: Red Wine (`var(--grade-e)`), administrative progression waiver.
    - `Grade X (Alumni)`: Ube Latte Purple (`var(--quad-d)` `#C084FC`/`#6B21A8`), `level_number = 99`.
- **The 8 Test Evaluation Modules (`AGENTS.md` §2.11 SSOT)**:
  1. **Recognition Module** (Vocabulary exclusive — 4/5-choice dynamic Vault distractors)
  2. **Spoken Module** (Vocabulary exclusive — phonetic speech analysis)
  3. **Written Module** (Vocabulary exclusive — typing, spelling & lexical precision)
  4. **Description Module** (Basic English exclusive — visual context & pronouns)
  5. **Speech Module** (Public Speaking exclusive — 4-Pillar rubric `F&C`/`GRM`/`VCB`/`PRN` @ 25%)
  6. **Monologue Module** (Storytelling exclusive — independent narrative speech)
  7. **Dialogue Module** (Turn-based roleplay & live conversation room)
  8. **Interview Module** (Guided sequential Q&A)
- **Server Authoritative Timer**: Server sets `started_at` & `expected_end_at`. UI visual timer countdown only.
- **Historical Snapshot**: Attempt answer records retain question and correct answer snapshot. Historical results are never recalculated by rereading current test records.
- **Soft Delete**: `deleted_at` on historical business entities.
- **Audit Log**: Log admin mutations, security events, and attempt updates. Plaintext PINs must never be logged.
- **State Persistence**: Preserves active screen, sub-tabs, filters, and modal routes across page reloads and dynamic updates.
