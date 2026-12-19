-- JUDAH v5: autonomous publication eligibility is distinct from any user-scheduled approval.
-- Default-off and nullable; existing posts never become eligible on migration.
-- Run after migration 016 on each intended database before enabling the v5 writer.
BEGIN;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS auto_publish_eligible BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS auto_publish_audit JSONB;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS auto_publish_eligible_at TIMESTAMPTZ;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS auto_publish_content_hash VARCHAR(64);
CREATE INDEX IF NOT EXISTS wu_blog_schedule_auto_publish_idx
 ON public.wu_blog_schedule(auto_publish_eligible,auto_publish_eligible_at)
 WHERE auto_publish_eligible=TRUE;
COMMIT;
