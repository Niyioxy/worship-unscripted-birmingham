-- JUDAH SEO research briefs and optional first-party Search Console metrics.
-- Run after migrations 013 and 014.
BEGIN;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS search_intent VARCHAR(30);
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS primary_keyword VARCHAR(140);
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS supporting_keywords TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS seo_rationale TEXT;
ALTER TABLE public.wu_blog_schedule ADD COLUMN IF NOT EXISTS seo_source VARCHAR(40) NOT NULL DEFAULT 'editorial_hypothesis';
CREATE TABLE IF NOT EXISTS public.wu_blog_search_queries (
 query VARCHAR(200) PRIMARY KEY,
 clicks INTEGER NOT NULL DEFAULT 0 CHECK(clicks>=0),
 impressions INTEGER NOT NULL DEFAULT 0 CHECK(impressions>=0),
 period_start DATE NOT NULL,
 period_end DATE NOT NULL,
 imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(period_end>=period_start)
);
COMMIT;
