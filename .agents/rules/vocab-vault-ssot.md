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
