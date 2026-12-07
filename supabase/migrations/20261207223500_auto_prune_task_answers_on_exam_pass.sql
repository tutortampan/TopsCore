-- TopsCore LMS — Auto-prune Task/Drill attempt_answers when a student passes the matching Theme Exam
-- Preserves all `attempts` summary rows (scores, percentages, grades, unlock checks) and all `EXAM` attempt_answers.

CREATE OR REPLACE FUNCTION public.fn_prune_task_answers_on_exam_pass()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_is_exam boolean;
  v_is_submitted boolean;
  v_is_passed boolean;
BEGIN
  IF NEW.student_id IS NULL OR NEW.class_id IS NULL OR NEW.theme_code IS NULL THEN
    RETURN NEW;
  END IF;

  v_is_submitted := LOWER(COALESCE(NEW.status, '')) IN ('submitted', 'auto_submitted', 'evaluated', 'graded');
  v_is_passed := COALESCE(NEW.is_passed, false)
    OR COALESCE(NEW.effective_score, NEW.percentage, 0) >= COALESCE(NEW.pass_threshold_snapshot, 60);

  v_is_exam := UPPER(COALESCE(NEW.test_category, '')) = 'EXAM'
    OR LOWER(COALESCE(NEW.test_type, '')) = 'exam'
    OR UPPER(COALESCE(NEW.test_shell_code, '')) LIKE '%-EXAM';

  IF NOT (v_is_exam AND v_is_submitted AND v_is_passed) THEN
    RETURN NEW;
  END IF;

  -- Only run on initial pass transition to avoid redundant scans on unrelated updates
  IF TG_OP = 'UPDATE' AND COALESCE(OLD.is_passed, false) = true THEN
    RETURN NEW;
  END IF;

  DELETE FROM public.attempt_answers aa
  USING public.attempts a
  WHERE aa.attempt_id = a.id
    AND a.student_id = NEW.student_id
    AND a.class_id = NEW.class_id
    AND a.theme_code = NEW.theme_code
    AND a.id <> NEW.id
    AND LOWER(COALESCE(a.status, '')) <> 'in_progress'
    AND UPPER(COALESCE(a.test_category, '')) <> 'EXAM'
    AND LOWER(COALESCE(a.test_type, '')) <> 'exam'
    AND UPPER(COALESCE(a.test_shell_code, '')) NOT LIKE '%-EXAM';

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prune_task_answers_on_exam_pass ON public.attempts;

CREATE TRIGGER trg_prune_task_answers_on_exam_pass
AFTER INSERT OR UPDATE OF status, is_passed, effective_score, percentage
ON public.attempts
FOR EACH ROW
EXECUTE FUNCTION public.fn_prune_task_answers_on_exam_pass();
