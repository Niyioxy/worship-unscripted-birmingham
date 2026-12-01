-- Judah scheduled editorial workflow. Run after blog migrations 008–012.
BEGIN;
CREATE TABLE IF NOT EXISTS public.wu_blog_schedule (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 topic VARCHAR(500) NOT NULL,
 origin VARCHAR(15) NOT NULL DEFAULT 'manual' CHECK(origin IN ('manual','auto')),
 tone VARCHAR(80) NOT NULL DEFAULT 'Warm and reflective',
 length VARCHAR(15) NOT NULL DEFAULT 'medium' CHECK(length IN ('short','medium','long')),
 draft_due_at TIMESTAMPTZ NOT NULL,
 state VARCHAR(20) NOT NULL DEFAULT 'planned' CHECK(state IN ('planned','processing','drafted','failed','cancelled')),
 post_id BIGINT REFERENCES public.wu_blog_posts(id) ON DELETE SET NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 started_at TIMESTAMPTZ,
 last_error TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wu_blog_schedule_due ON public.wu_blog_schedule(state,draft_due_at);
CREATE UNIQUE INDEX IF NOT EXISTS wu_blog_schedule_topic_slot_unique ON public.wu_blog_schedule(topic,draft_due_at);
CREATE UNIQUE INDEX IF NOT EXISTS wu_blog_schedule_auto_slot_unique ON public.wu_blog_schedule(draft_due_at) WHERE origin='auto';
ALTER TABLE public.wu_blog_posts ADD COLUMN IF NOT EXISTS scheduled_publish_at TIMESTAMPTZ;
ALTER TABLE public.wu_blog_posts ADD COLUMN IF NOT EXISTS scheduled_approved_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS wu_blog_scheduled_publish_due ON public.wu_blog_posts(scheduled_publish_at) WHERE status='draft' AND scheduled_approved_at IS NOT NULL;
COMMIT;
