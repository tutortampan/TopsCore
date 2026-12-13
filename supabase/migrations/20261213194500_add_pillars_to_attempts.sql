-- Add 4-pillar Cambridge speaking rubric breakdown JSONB column to attempts
ALTER TABLE public.attempts
ADD COLUMN IF NOT EXISTS pillars JSONB DEFAULT NULL;
