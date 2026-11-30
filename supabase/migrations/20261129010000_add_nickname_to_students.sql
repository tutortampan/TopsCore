-- Migration: 20261129010000_add_nickname_to_students.sql
-- Description: Add nullable nickname column to public.students for protected smart-name display and tutor/student call-name selection.
-- Strict Additive Migration: Zero destructive alterations to existing columns or tables.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'students'
      AND column_name = 'nickname'
  ) THEN
    ALTER TABLE public.students ADD COLUMN nickname TEXT NULL;
    COMMENT ON COLUMN public.students.nickname IS 'Preferred calling name (nickname) of the student; protected from abbreviation and highlighted in tables.';
  END IF;
END $$;
