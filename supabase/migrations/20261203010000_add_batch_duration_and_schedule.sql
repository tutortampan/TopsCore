-- Add per-batch program duration, meetings per week, total meetings, and current meeting tracker
ALTER TABLE public.batches
  ADD COLUMN IF NOT EXISTS duration_weeks integer DEFAULT 4,
  ADD COLUMN IF NOT EXISTS meetings_per_week integer DEFAULT 6,
  ADD COLUMN IF NOT EXISTS total_meetings integer DEFAULT 24,
  ADD COLUMN IF NOT EXISTS current_meeting integer;

-- Configure Tamata TP-26 (TPTC-26): 18 meetings (3 weeks x 6 meetings/week), currently Week 2 Day 10
UPDATE public.batches
SET
  duration_weeks = 3,
  meetings_per_week = 6,
  total_meetings = 18,
  current_meeting = 10
WHERE id = '0ef1e039-e04c-4371-8abb-afebf460819a'
   OR UPPER(name) = 'TP-26';
