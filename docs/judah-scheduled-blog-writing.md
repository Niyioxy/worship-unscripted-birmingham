# JUDAH Scheduled Blog Writing & Publication (Preview)

## Purpose
JUDAH prepares original worship blog drafts from a dated editorial calendar and can publish **only separately reviewed/approved** posts at a future time. This is independent from the previously failing Vercel AI Gateway. The text-writing service uses `BLOG_OPENAI_API_KEY`.

## What is implemented
- `/blog-admin/schedule`: owner-controlled calendar. Add a topic, tone, length, and local UK writing time; view job states; cancel or retry jobs; run jobs manually; approve scheduled publication.
- `/api/blog-admin/schedule`: authenticated, origin-protected API for the calendar. No secrets returned. A manual run is explicit.
- `/api/cron/judah-blog`: authenticated scheduled route. Rejects all requests unless `CRON_SECRET` is strong and `JUDAH_BLOG_AUTOMATION_ENABLED=true`.
- `lib/judah-blog-scheduler.ts`: optionally has AI propose two original, knowledge-grounded worship article topics each week (Tuesday and Friday) when `JUDAH_BLOG_AUTOPLAN_ENABLED=true`, then claims up to two due drafts per run, generates a title, slug, description and full article; saves as a **private draft only**; publishes up to ten **explicitly approved** posts whose scheduled time has arrived; marks failed draft jobs.
- `vercel.json`: cron schedule `0 8 * * *` (once daily, 08:00 UTC). On Vercel's Hobby plan, actual execution can be within the scheduled hour. All user-entered dates are converted to UTC and displayed in UK local time.

## Data safety
- Human-written and AI-created drafts are not published automatically.
- Publishing requires the editor to explicitly select the draft and approve a publication date. Every scheduled publication can be removed before the daily run.
- The editor must verify content, biblical references, claims, SEO and image suitability before scheduling. A missing cover falls back to the site's existing illustrated cover, but the editor should select a relevant photo.
- Repeated concurrent cron requests claim jobs using database row locks and check for prior draft creation. Failed jobs stay failed until manually retried. A stale processing lease can recover once.
- No bulk email, registration access, or JUDAH partner outreach is enabled.
- AI use consumes API credits; limits are two queued drafts per daily run, plus the separate interactive writer's throttle. Set provider-side spend limits too.

## One-time database migration
Apply `db/migrations/013_judah_blog_scheduling.sql` to an isolated **Preview Neon branch** (after migrations 008–012). It creates `wu_blog_schedule` and adds `scheduled_publish_at` / `scheduled_approved_at` to `wu_blog_posts`. Afterward apply `db/migrations/014_judah_knowledge_based_topics.sql`, including if 013 was already run; 014 is safe to rerun. Do not run blindly against Production.

## Environment variables
Scope to **Preview**, Git branch `feature/self-service-blog-manager` for testing:
- Existing `DATABASE_URL`, `BLOG_ADMIN_PASSWORD_HASH`, `BLOG_SESSION_SECRET`, `BLOG_CMS_ENABLED=true`
- Existing `BLOG_OPENAI_API_KEY`, optionally `BLOG_AI_MODEL`
- New `CRON_SECRET`: random secret **at least 32 characters**, generated privately.
- New `JUDAH_BLOG_AUTOMATION_ENABLED=true` to allow manual test runs in Preview; the Vercel cron itself runs on Production after release.
- Optional `JUDAH_BLOG_AUTOPLAN_ENABLED=true` to let JUDAH independently propose two original topics from the website's verified vision, Scripture, mission, and previous article headlines each week and schedule their private drafts automatically. Otherwise manually plan topics.

Never paste any key into the chat, documentation or GitHub. `CRON_SECRET` must not be identical to `BLOG_SESSION_SECRET`.

## Test checklist
1. Preview deployment passes TypeScript/Next.js build.
2. Log in and open **JUDAH Content Calendar** from Blog Manager.
3. Add a harmless topic with a time in the past? No. Use a date now or future; to test a due job, schedule near-now and then use **Run due jobs** after the scheduled time.
4. Click Run due jobs and check that the job becomes **Drafted** and appears in Your articles. Check that it is **not** publicly accessible.
5. Review the article content, cover, alt text and SEO description. Save edits.
6. Select the reviewed JUDAH draft and approve a future publication date, at least one hour away.
7. Confirm the approved publication appears in the queue and can be cancelled. The automated cron will only run after this branch is deployed to Production and the Production flags are enabled.
8. Test no-key and wrong-key cron requests return an error; check the public home page, sitemap, blog and registration-closed behavior remain correct.
9. Promote **only the approved isolated release** to Production after verifying Production database migrations and environment settings.

## Production launch
Production deployment registration of the daily job is explicit through `vercel.json`. Configure `CRON_SECRET`, `JUDAH_BLOG_AUTOMATION_ENABLED=true` and an appropriately funded direct AI API key in **Production** only after successful Preview testing and explicit approval. Until then, no autonomous jobs will run.

## Caveats
- This is a dated **topic queue** with optional curated automatic topic planning, not AI-driven live research or a multi-month search strategy. Editors may also choose and schedule their own topics.
- A daily cron does not guarantee minute-exact posting, especially on the Hobby plan.
- No AI images are automatically generated. Select a suitable Pexels or approved photo in the Blog Manager.
- If a cron job fails, inspect Vercel logs and the job's status. It will not silently publish unfinished text.

## Where JUDAH gets its topic ideas
JUDAH now generates topics using the explicitly documented editorial knowledge at `lib/judah-editorial-knowledge.ts`, verified against the existing website's `/vision`, `/our-story`, `/experience`, `/community` and `/gatherings` pages. It combines this with up to 60 recent previous article titles and planned topics in the blog database. A model chooses fresh topics and distinct editorial angles, rather than a fixed rotation. It cannot see unpublished private documents from JUDAH's other GitHub development branch or connected accounts automatically; if its broader knowledge changes, this editorial summary must be reviewed. This is not live internet research.

**Control:** automatic topic planning remains off until both `JUDAH_BLOG_AUTOPLAN_ENABLED=true` and the main automation flag are explicitly configured in the intended environment. AI selects topics and privately writes drafts. No human must type the topics, but all articles still require human approval to publish. Planning errors are returned as safe status messages and do not prevent already approved articles from being published.
