# JUDAH SEO and keyword research

## Objective
JUDAH chooses useful topics from Worship Unscripted Birmingham's verified ministry knowledge, existing article history, local search themes and (when connected) **actual Google Search Console query metrics**. It drafts content with a clear reader intent and avoids keyword stuffing. Automatic publication remains subject to explicit editorial approval.

## Research inputs and provenance
1. Verified ministry editorial facts: `lib/judah-editorial-knowledge.ts`.
2. Blog titles and planned topics: Neon database, 60 most recent records.
3. Editorial search hypotheses: Birmingham Christian worship, biblical worship teaching, interdenominational Christian community. These are **not** measured monthly search volumes or rank indicators.
4. Optional real first-party Google Search Console queries: last 28 complete days, through the official read-only Search Analytics API. Queries are reported with real clicks and impressions, not estimates.

Google resources:
- https://developers.google.com/search/docs/fundamentals/creating-helpful-content
- https://developers.google.com/search/docs/fundamentals/seo-starter-guide
- https://developers.google.com/webmaster-tools/v1/searchanalytics/query
- https://developers.google.com/webmaster-tools/v1/how-tos/authorizing

JUDAH writes each automatic schedule entry with primary keyword, related keywords, intent, SEO editorial rationale and a data provenance label. Draft prompts include the chosen keyword but instruct the model to use it naturally without forced repetition.

## Migration
In the Preview Neon database apply migrations 013, 014, then `db/migrations/015_judah_seo_research.sql`. The latest migration adds optional keyword fields to scheduled articles and the `wu_blog_search_queries` table. Existing posts remain unchanged. Before Production release, apply the migrations to the *intended* Production database after backup and testing.

## Optional: make search research genuinely data-driven
Only enable this integration if authorised for the site's Search Console property.

1. In Google Cloud, enable the Search Console API and create a service account with only the access required for this task.
2. Grant that service account **read access** to the exact Worship Unscripted Birmingham Search Console property (Google must recognise the service account as a user).
3. Store these **server-only** Vercel Preview environment variables on the specified Git branch:
   - `GSC_SERVICE_ACCOUNT_EMAIL`: service account email
   - `GSC_SERVICE_ACCOUNT_PRIVATE_KEY`: private key including PEM markers (Vercel may use literal `\\n` sequences)
   - `GSC_PROPERTY_URL`: exact URL-prefix property, e.g. `https://worship-unscripted-birmingham.vercel.app/` (including slash) or domain property `sc-domain:...` as configured in Search Console
   - `JUDAH_GSC_SYNC_ENABLED=true`
4. Redeploy Preview and test the authenticated JUDAH calendar. The sync occurs when its scheduled runner is called; it refreshes approximately once per week. It queries `searchAnalytics/query` using a read-only OAuth service-account token and persists up to 250 query metrics; no registration data is touched.

If the account lacks access, the API rejects the operation and the error is reported independently. No credentials are printed. These numbers reflect **this site's own search visibility**, not total search volume for those terms or absolute SEO competitiveness. Search Console can omit low-frequency queries.

## Editorial workflow
When the autonomous topic planner is on, JUDAH prepares two topics each week, chooses search intent and related phrases, checks for duplicate titles and stores briefs with scheduled writing slots. At the due time a private article draft is generated with title, slug, SEO excerpt and full body. The site editor reviews biblical accuracy, claims, useful answers, keyword placement and a relevant permitted cover image, then may separately approve scheduled publication.

## Limitations
- Without GSC credentials, the topic and keyword model performs **editorial research and relevance assessment** from curated themes; it does **not** fetch real search volume or Google trends.
- Keyword research does not guarantee rankings, indexing or traffic.
- Current code does not automatically inspect the live search engine results page or external keyword tool databases. A future approved provider could supply competitive research.
- API use costs money and requires separately configured provider credentials and monitoring.
- The cron and keys are not activated merely by committing code. Production must stay unchanged until release is explicitly approved.

## Self-service connection check (added December 2026)
The calendar now includes **Test Google connection** and **Import search data** buttons. Both call the private authenticated `/api/blog-admin/search-console` route, which uses the service account key on the server only. The test checks Google's `sites.get` permission for the configured exact property and returns safe success/error status. Import uses Search Analytics and refreshes database metrics at most once per six days. The import never changes Search Console itself.

**Do not mistake Search Console site verification for authorising the JUDAH service account.** They are distinct. In the Search Console property open Settings → Users and permissions → Add user, add the dedicated service account email as a **Restricted** user for read-only search analytics. If access is denied, verify the property prefix, project Search Console API activation and permission level. Google's read-only API scope is `https://www.googleapis.com/auth/webmasters.readonly`.

Vercel access to this project's secrets cannot currently be verified through the connected deployment tools. Never claim that Google account permissions or service-account variables have been configured without actually confirming.
