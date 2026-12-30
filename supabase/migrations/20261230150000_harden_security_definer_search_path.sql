-- Harden active SECURITY DEFINER functions against search_path hijacking
-- Idempotent: checks function existence via to_regprocedure before altering.

DO $$
BEGIN
  IF to_regprocedure('public.reorder_test(uuid, integer, uuid)') IS NOT NULL THEN
    ALTER FUNCTION public.reorder_test(uuid, integer, uuid) SET search_path = public, pg_temp;
  END IF;

  IF to_regprocedure('public.close_class_session_with_auto_alpha(uuid)') IS NOT NULL THEN
    ALTER FUNCTION public.close_class_session_with_auto_alpha(uuid) SET search_path = public, pg_temp;
  END IF;

  IF to_regprocedure('public.auto_assign_top_student_nis()') IS NOT NULL THEN
    ALTER FUNCTION public.auto_assign_top_student_nis() SET search_path = public, pg_temp;
  END IF;

  IF to_regprocedure('public.fn_prune_task_answers_on_exam_pass()') IS NOT NULL THEN
    ALTER FUNCTION public.fn_prune_task_answers_on_exam_pass() SET search_path = public, pg_temp;
  END IF;
END $$;
