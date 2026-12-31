---
trigger: model_decision
description: Vocabulary Vault curation, structure, homophone/STT safety, cross-level deduplication, and safe Supabase sync standards for CEC (CAMP-3VOCAB) and TOP (EVNK, SHRT, TPTC).
---

# Vocabulary Vault Curation & Sync SSOT

## 1. Locked Composition & Ordering by Institution
- **CEC Level 3 (`CAMP-3VOCAB`, `target_level = 3`)**: `50 items/topic`, strictly ordered:
  `Verb (15) → Noun (15) → Adjective (10) → Expressions (10)`.
  - Themes A, B, C (`World of Work`, `Tourism`, `Culture`): **`5 Idiom + 5 Proverb`**.
  - Theme D (`Academic English`): **`10 TOEFL Phrases / Connectors`** (no idioms/proverbs), benchmarked against **Longman Preparation Course for the TOEFL Test** (*Deborah Phillips*).
- **TOP Evnikom (`EVNK`, `target_level = 0`)**: `50 items/topic`, **`100% words` (`0` phrases/idioms/proverbs)**, strictly **`20 Noun + 20 Verb + 10 Adjective`** (`EVNK-A1` Time Name excepted as foundational calendar/time nouns).
- **Theme Sharing**: Use `theme_program_assignments` to share identical same-level themes within TOP; **never** mutate CEC (`CAMP`) when editing TOP (`EVNK`/`SHRT`/`TPTC`), and vice versa.

## 2. Curriculum Alignment & Difficulty Rules
- **No Rare/Literary Words**: Reject GRE/literary vocabulary (e.g., use `polite`, never `courteous`).
- **No Trivial Words in Level 3**: Exclude overly basic words (`email`, `hobby`, `address`, `language`, `start`) from `CAMP-3VOCAB`.
- **No Specific Job Titles in `World of Work`**: Focus on general career, CV, cover letter, recruitment, and interview terms (`applicant`, `vacancy`, `recruiter`, `resume`), aligned with `CAMP-3SPEAK` (`js/project.js`: `passion_5w1h`, `cv_maker`, `cover_letter`, `interview_prep`).
- **Homophone & STT Trap Guard**: Exclude words likely to mis-transcribe in Speech-to-Text (`interviewer` → `recruiter`, `witch`, `loose`, `pull`, `fill`, `sit`, `full`, `steak`, `pour`, `sore`, `patience`, `fork`, `affect`/`effect`, `suite`/`sweet`, `dessert`/`desert`, `route`/`root`). Keep user-approved everyday exceptions (e.g., `quiet`, `sauce`).
- **EVNK 5-Week Flow**: Keep `EVNK-A` (`Time Name` + `Daily Words A/B/C`) as Week 1 general foundation, followed by `B` (Daily Life & Lifestyle), `C` (Relationships & Celebration), `D` (Tourism, Culture & Beliefs incl. `Black Magic`), and `E` (Job & Career, incl. Kemnaker/Disnaker *Daily Conversation at Work* in `E4`).

## 3. Deduplication & Safe Supabase Mutation Protocol
1. **Audit Before Writing**: Check candidate lists for exact duplicates, singular/plural collisions, US/UK spelling variants (e.g., `appetizing` vs. `appetising`), and word-family near-matches against **live** lower-level vaults (e.g., `CAMP-3VOCAB` vs. `CAMP-2VOCAB`) and internally across all topics of the same program.
2. **Backup & In-Place Update**: Dump existing `vocabulary_vault` (and affected `tests`) rows to scratch JSON before mutating. Update existing rows **in-place by UUID** to preserve references.
3. **Explicit Metadata**: Always populate `institution_id`, `program_id`, and `theme_program_assignments` (never leave them `NULL`).
4. **Test & Setting Sync**: Keep `tests.title`, `tests.payload.topic`, `tests.display_order`, `prerequisite_test_id`, and `site_settings` (`class_test_settings_<classId>`) synchronized with `vocabulary_vault`. Clear stale `payload.test_session` and old `availability_start`/`end` dates when readying a class.
5. **Post-Mutation Leak Audit**: Verify exact total counts, `words`/`phrases` ratio, zero duplicates, intact sequential prerequisite chain, and unchanged counts in untouched programs (`CEC`, `SHRT`, `TPTC`, `EVNK`).

## 4. Printable Vocabulary PDF Export Standard (A4 SSOT — Vocabulary Handouts ONLY)
> **Scope Guard:** This standard applies **strictly to printable Vocabulary Vault PDF handouts** (`EVNK`, `SHRT`, `TPTC`, `CAMP`). Do **NOT** apply this template to **CVs** or **Cover Letters** (CV Maker uses the 40/60 template in `js/project-cv-pdf.js` & `.agents/rules/project-workspace-ssot.md` §4–5; Cover Letters use their own separate format).

- **Page Geometry**: Strictly **A4 portrait** (`210mm × 297mm` / `MediaBox [0 0 594.95996 841.91998]`), `@page { size: A4 portrait; margin: 0; }`, `.page { width: 210mm; height: 297mm; padding: 10mm 11mm; display: flex; flex-direction: column; }`.
- **Separated Brand Header & Theme Bar** (never fused together):
  - **Top Brand Bar** (`.banner-top`, `#0d2b45`, `border-bottom: 2px solid #0a2033`, `padding: 9px 14px`, flex `space-between`, `align-items: center`):
    - **All TOP programs (`EVNK`, `SHRT`, `TPTC`)**: Left-aligned **`TOP ENGLISH CLASS`** (`13pt` bold white) / **`with Mr. Top`** (`9.2pt` regular `#e2e8f0`); right-aligned official inline SVG **`icons/top-logo.svg`** (`height: 32px; width: auto;`).
    - **CEC (`CAMP`)**: Left-aligned **`CEC`** / **`Cake English Course`** (or CEC program title when explicitly requested); right-aligned official inline SVG **`icons/cec-logo.svg`** (`height: 32px; width: auto;`). Never use legacy logo assets.
  - **Theme Bar** (`.banner-sub`, `#173f5f`, `margin-top: 8px;`, `padding: 6px 14px;`, **`text-align: left;`**): `THEME <LETTER>: <THEME> — PART <CODE>: <TOPIC>` (no internal codes like `EVNK-xx`). Left edge aligns straight beneath the brand title.
- **Locked Typography Scale (`Segoe UI`, fallback `Arial, sans-serif`)**:
  - Brand Title (`TOP ENGLISH CLASS`): `13pt` Bold
  - Brand Subtitle (`with Mr. Top`): `9.2pt` Regular
  - Theme Bar (`THEME ... — PART ...`): `9.4pt` Bold
  - Section Headings (`1. NOUNS (...)`, `2. VERBS (...)`, `3. ADJECTIVES (...)`, etc.): `9.2pt` Bold, underlined
  - Table Header & Body (`No`, `English`, `Indonesia`): `8.6pt` (`English` Bold; `No` & `Indonesia` Regular)
  - Footer (`TopsCore LMS · <Institution> <Program> Vocabulary (<Part>)` | `Page X of N`): `7.6pt` Regular (`#64748b`)
- **Table & Color Layout**:
  - Header fill `#173f5f` (white bold text), borders `1px solid #94a3b8`, even-row zebra `#f8fafc`, text `#0f172a` / `#1e293b`, alphabetical sort per category, sentence-cased display (uppercase first character only — never mutate Supabase rows).
  - Standard 20/20/10 topic (e.g., `EVNK`): side-by-side `1. NOUNS` | `2. VERBS` (`gap: 9px;`, cols `9% / 38% / 53%`) + full-width split `3. ADJECTIVES` (`1–5 | 6–10`, cols `4.5% / 19% / 26.5%` × 2).
  - CEC 15/15/10/10 topic: side-by-side `1. VERBS (1–15)` | `2. NOUNS (1–15)` + full-width split `3. ADJECTIVES (1–5 | 6–10)` + side-by-side `4. IDIOMS (1–5)` | `5. PROVERBS (1–5)` (or full-width split `10` TOEFL connectors for Theme D). Never stack equal odd-count categories (`15+15` or `5+5`) as separate full-width paired tables that leave empty right-hand cells.
  - Single-category 50-item sheet (e.g., `Time Name`): full-width split table (`1–25 | 26–50`).
  - Vertical spacing: `.content-standard` `gap: 15px;`, body cell padding `5.7px` (`6.7px` on 50-item sheet), `.page-content { padding-top: 12px; }`.
- **Output Path Safety**: Save exported handouts directly to the user's target folder (default `D:\Drives\Tutor Tampan\`); do **not** overwrite tracked `docs/*.pdf` files unless explicitly requested.
