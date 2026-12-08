-- Migration: 20261208000000_add_photo_retake_tokens_to_students.sql
-- Description: Add photo_retake_tokens column to public.students and grant 1 photo-change token to all active Camp 134 participants.
-- Strict Additive Migration: Zero destructive alterations to existing columns or tables.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'students'
      AND column_name = 'photo_retake_tokens'
  ) THEN
    ALTER TABLE public.students
      ADD COLUMN photo_retake_tokens integer NOT NULL DEFAULT 0;
    COMMENT ON COLUMN public.students.photo_retake_tokens IS 'Number of profile photo change tokens available to the student (bypasses 7-day cooldown when > 0).';
  END IF;
END $$;

-- Grant +1 photo retake token to all active participants in Camp 134
UPDATE public.students s
SET photo_retake_tokens = COALESCE(s.photo_retake_tokens, 0) + 1
FROM public.batches b
JOIN public.programs p ON p.id = b.program_id
WHERE s.batch_id = b.id
  AND b.name = '134'
  AND LOWER(p.name) = 'camp'
  AND s.is_active = true
  AND COALESCE(UPPER(s.program_status), 'ACTIVE') <> 'INACTIVE';
