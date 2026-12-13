-- JUDAH v4: visible, auditable quality reports. Run after 015 on the Preview database.
-- Safe to rerun; no existing article content or publication approval is modified.
BEGIN;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS editorial_report JSONB;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS review_status VARCHAR(24) NOT NULL DEFAULT 'not_reviewed';
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS revision_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.wu_blog_schedule DROP CONSTRAINT IF EXISTS wu_blog_schedule_review_status_check;
ALTER TABLE public.wu_blog_schedule ADD CONSTRAINT wu_blog_schedule_review_status_check
 CHECK (review_status IN ('not_reviewed','review_ready','needs_attention'));
CREATE INDEX IF NOT EXISTS wu_blog_schedule_review_status_idx
 ON public.wu_blog_schedule(review_status,updated_at DESC);
COMMIT;
