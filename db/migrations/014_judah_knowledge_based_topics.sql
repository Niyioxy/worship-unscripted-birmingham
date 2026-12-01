-- JUDAH knowledge-grounded autonomous topic planning.
-- Apply after migration 013 whether migration 013 was run before or after this feature.
BEGIN;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS origin VARCHAR(15) NOT NULL DEFAULT 'manual';
ALTER TABLE public.wu_blog_schedule DROP CONSTRAINT IF EXISTS wu_blog_schedule_origin_check;
ALTER TABLE public.wu_blog_schedule ADD CONSTRAINT wu_blog_schedule_origin_check CHECK(origin IN ('manual','auto'));
CREATE UNIQUE INDEX IF NOT EXISTS wu_blog_schedule_auto_slot_unique
  ON public.wu_blog_schedule(draft_due_at) WHERE origin='auto';
COMMIT;
