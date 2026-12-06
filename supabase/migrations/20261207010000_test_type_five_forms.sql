-- ============================================================================
-- TOPSCORE LMS — 5 OFFICIAL TEST FORMS MIGRATION
-- Migration: 20261207010000_test_type_five_forms.sql
-- Priority Hierarchy (Lowest -> Highest):
--   1. pretest  (PRETEST — 1x Diagnostic, excluded from SCORE)
--   2. drill    (DRILL   — Repetitive Mastery, e.g. Vocabulary 1x1..7x7)
--   3. task     (TASK    — Non-Repetition 1x Task, e.g. Storytelling)
--   4. quiz     (QUIZ    — Standalone Evaluative Quiz)
--   5. exam     (EXAM    — Formal Milestone Exam, SCORE/GRADE/Remedial)
-- Note: ALTER TYPE ADD VALUE cannot run inside a multi-statement transaction
-- alongside UPDATEs referencing the new enum values in PostgreSQL.
-- ============================================================================

ALTER TYPE public.test_type ADD VALUE IF NOT EXISTS 'pretest';
ALTER TYPE public.test_type ADD VALUE IF NOT EXISTS 'drill';
ALTER TYPE public.test_type ADD VALUE IF NOT EXISTS 'task';

ALTER TABLE public.tests ALTER COLUMN test_type SET DEFAULT 'task';

-- 1. Migrate all Vocabulary repetitive drills ('quiz'/'TASK') -> 'drill' / 'DRILL'
UPDATE public.tests
SET test_type = 'drill',
    category = 'DRILL',
    title = REGEXP_REPLACE(COALESCE(title, ''), '\yTask\y', 'Drill', 'gi'),
    shell_code = CASE
      WHEN shell_code IS NOT NULL THEN REPLACE(REPLACE(shell_code, '-TASK', '-DRILL'), '-task', '-DRILL')
      ELSE shell_code
    END
WHERE test_type = 'quiz'
  AND (
    test_subtype IN ('VOCAB_TASK', 'UNIFIED_TASK', 'PHRASE_TASK')
    OR UPPER(COALESCE(shell_code, '')) LIKE '%-VCB-%'
    OR UPPER(COALESCE(shell_code, '')) LIKE '%-VOCAB-%'
    OR LOWER(COALESCE(title, '')) LIKE '%vocab%'
  );

-- 2. Migrate all Storytelling & remaining non-exam non-vocab 'quiz'/'TASK' -> 'task' / 'TASK'
UPDATE public.tests
SET test_type = 'task',
    category = 'TASK'
WHERE test_type = 'quiz'
  AND UPPER(COALESCE(category, 'TASK')) = 'TASK';

-- 3. Normalize Pre-Tests -> 'pretest' / 'PRETEST'
UPDATE public.tests
SET test_type = 'pretest',
    category = 'PRETEST'
WHERE UPPER(COALESCE(category, '')) = 'PRETEST'
   OR UPPER(COALESCE(test_subtype, '')) IN ('VOCAB_PRETEST', 'PHRASE_PRETEST')
   OR UPPER(COALESCE(shell_code, '')) LIKE 'PRETEST-%';
