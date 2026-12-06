-- Migration: 20261207000000_auto_nis_for_top_programs.sql
-- Description: Auto-generate NIS for TOP institution students from batch name + registration order (created_at ASC).

-- 1. Backfill existing TOP students who do not yet have a NIS
WITH top_inst AS (
  SELECT id FROM public.institutions WHERE UPPER(name) = 'TOP' LIMIT 1
),
ranked_top_students AS (
  SELECT
    s.id,
    UPPER(REGEXP_REPLACE(b.name, '[^A-Za-z0-9]', '', 'g')) AS batch_prefix,
    COALESCE((
      SELECT MAX((SUBSTRING(s2.nis FROM (LENGTH(UPPER(REGEXP_REPLACE(b.name, '[^A-Za-z0-9]', '', 'g'))) + 1)))::INTEGER)
      FROM public.students s2
      WHERE s2.institution_id = s.institution_id
        AND s2.batch_id = s.batch_id
        AND s2.nis ~ ('^' || UPPER(REGEXP_REPLACE(b.name, '[^A-Za-z0-9]', '', 'g')) || '[0-9]+$')
    ), 0) + ROW_NUMBER() OVER (
      PARTITION BY s.institution_id, s.batch_id
      ORDER BY s.created_at ASC NULLS LAST, s.name ASC, s.id ASC
    ) AS next_seq
  FROM public.students s
  JOIN top_inst ti ON s.institution_id = ti.id
  JOIN public.batches b ON b.id = s.batch_id
  WHERE s.deleted_at IS NULL
    AND (s.nis IS NULL OR BTRIM(s.nis) = '')
)
UPDATE public.students st
SET nis = r.batch_prefix || LPAD(r.next_seq::TEXT, 3, '0')
FROM ranked_top_students r
WHERE st.id = r.id
  AND r.batch_prefix <> '';

-- 2. Trigger function for automatic TOP NIS assignment on new student registration
CREATE OR REPLACE FUNCTION public.auto_assign_top_student_nis()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inst_name TEXT;
  v_batch_name TEXT;
  v_prefix TEXT;
  v_max_seq INTEGER;
BEGIN
  IF NEW.nis IS NOT NULL AND BTRIM(NEW.nis) <> '' THEN
    RETURN NEW;
  END IF;

  IF NEW.institution_id IS NULL OR NEW.batch_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT UPPER(name) INTO v_inst_name
  FROM public.institutions
  WHERE id = NEW.institution_id;

  IF v_inst_name IS DISTINCT FROM 'TOP' THEN
    RETURN NEW;
  END IF;

  SELECT name INTO v_batch_name
  FROM public.batches
  WHERE id = NEW.batch_id;

  IF v_batch_name IS NULL THEN
    RETURN NEW;
  END IF;

  v_prefix := UPPER(REGEXP_REPLACE(v_batch_name, '[^A-Za-z0-9]', '', 'g'));
  IF v_prefix = '' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(MAX((SUBSTRING(nis FROM (LENGTH(v_prefix) + 1)))::INTEGER), 0)
  INTO v_max_seq
  FROM public.students
  WHERE institution_id = NEW.institution_id
    AND batch_id = NEW.batch_id
    AND nis ~ ('^' || v_prefix || '[0-9]+$');

  NEW.nis := v_prefix || LPAD((v_max_seq + 1)::TEXT, 3, '0');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_assign_top_student_nis ON public.students;
CREATE TRIGGER trg_auto_assign_top_student_nis
  BEFORE INSERT ON public.students
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_assign_top_student_nis();
