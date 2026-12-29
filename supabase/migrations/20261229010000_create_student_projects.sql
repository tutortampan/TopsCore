-- Migration: 20261229010000_create_student_projects.sql
-- Description: Reusable table for student writing, document, and project workspaces (project.html)
-- Examples: CAMP-3SPEAK Project 1 (Interview Practice), future Tour Guide, Cross Culture, Grammar writing.
-- Zero-Egress Invariant: Pure text/JSON payloads only (no audio, video, or PDF blobs).

SET search_path = public, extensions;

CREATE TABLE IF NOT EXISTS public.student_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  project_code TEXT NOT NULL,
  step_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SUBMITTED', 'REVISION', 'APPROVED')),
  content_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ai_score INTEGER CHECK (ai_score IS NULL OR (ai_score >= 0 AND ai_score <= 100)),
  ai_feedback JSONB,
  tutor_notes TEXT,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_student_projects_step UNIQUE (student_id, project_code, step_key)
);

CREATE INDEX IF NOT EXISTS idx_student_projects_lookup
  ON public.student_projects (student_id, project_code);

CREATE INDEX IF NOT EXISTS idx_student_projects_class_status
  ON public.student_projects (project_code, status);

ALTER TABLE public.student_projects ENABLE ROW LEVEL SECURITY;

-- Consistent with student_academic_assessments & student_final_examinations RLS contract
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'student_projects' AND policyname = 'allow_all_student_projects'
  ) THEN
    CREATE POLICY allow_all_student_projects ON public.student_projects
      FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
