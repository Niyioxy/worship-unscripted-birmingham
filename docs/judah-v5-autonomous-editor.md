# JUDAH v5: autonomous Editor-in-Chief (build-stage runbook)

## Current activation contract

**No automatic publishing is authorised or enabled by this release.** Both environment variables must be explicitly set to `true` before any automated publication occurs:

- `JUDAH_AUTO_PUBLISH_ENABLED=true`
- `JUDAH_V5_AUTO_PUBLISH_ENABLED=true`

The new `JUDAH_V5_AUTO_PUBLISH_ENABLED` variable is **unset/false by default**. Do not set it to true without a separate, recorded owner approval after v5 production acceptance testing. Manual publish actions in the authenticated Blog Manager remain human-triggered.

`JUDAH_BLOG_AUTOMATION_ENABLED` may still enable daily topic planning and draft generation independently. Vercel cron is scheduled at 08:00 UTC.

## How v5 reviews articles

1. JUDAH generates a draft using the known ministry facts and editorial guidelines.
2. A separate AI editing pass checks quality and may revise content. The deterministic v4 quality gate rejects inadequate drafts.
3. v5 checks recognised Bible references and blocks unsupported reference shapes, out-of-range chapters, context issues flagged by current rules and unsupported direct quotations.
4. For 1–4 explicit book/chapter/verse references, the validator retrieves verse text from the public-domain World English Bible through bible-api.com. API errors, missing verses or translation mismatch cause a **hold**.
5. A separate conservative AI audit evaluates the article against the sourced verses, theology/context, factual claims, originality and SEO. Every required Boolean check must be true and the issues array empty, or the article is **held**. AI interpretation is not infallible; retrieved verses do not constitute independent historical or doctrinal fact checking.
6. If the first v5 audit fails and the v4 revision allowance is unused, JUDAH makes one bounded correction and repeats editorial and v5 checks.
7. The final immutable audit includes a SHA-256 fingerprint of the **stored** title, slug, excerpt and article body. Eligible and held decisions are persisted with the writing job. Uncertain/failed content stays an unpublished draft.
8. If, in a future separately authorised release, both switches are enabled, the cron may publish up to two eligible articles per run only after a **24-hour holding period**, and only if the stored content still exactly matches the approved fingerprint and the independent audit is less than 14 days old. A row lock and transactional status update prevent duplicate release.

## One-time setup

1. Merge/deploy the tested v5 code only after both CI workflows are green and Preview acceptance succeeds.
2. Apply `db/migrations/017_judah_v5_autonomous_editor.sql` in the correct **Preview** Neon database, then Production only after an authorised production rollout. Migration is additive and defaults all existing writing jobs to **not eligible**.
3. Keep `JUDAH_V5_AUTO_PUBLISH_ENABLED=false` or unset in every environment.
4. In Content Calendar, use **Run readiness preflight**; verify v5 migration readiness, zero unexpected scheduled approvals, and that automatic publishing is off.
5. Test one new scheduled draft: the calendar should show **eligible** or **held**, including reasons and verified verse references.
6. Confirm failures of the external Scripture service and independent AI reviewer keep drafts **held**.
7. Confirm no articles were auto-published and existing URLs/content are unaffected.
8. Consider granting autonomous publishing authority only after a separately approved launch decision, preferably following a short monitored draft-only pilot. Enabling it entails changing protected Vercel environment variables and redeploying.

## Limits and operating cautions

- Bible API is a best-effort third-party source, not guaranteed to be available. It is rate limited and may be down. The validator fails closed instead of substituting fabricated quotations.
- Only the supplied verses are source-verified. Broader interpretive context remains AI-assessed and may be wrong.
- The parser covers recognised references, not all possible abbreviated Bible citations; incompletely identified citations should be excluded from auto publication.
- This stage does not automatically generate post-publication SEO analytics summaries or email exception notifications.
- Article review and revision make several billable model calls. Assess Vercel function duration and OpenAI costs before enabling frequent production runs.

## Emergency stop

- Set either publication switch to false/unset to halt all **automatic** publishing; ensure the setting is effective in the deployed environment.
- Set `JUDAH_BLOG_AUTOMATION_ENABLED=false` to stop scheduled draft-generation cron activity.
- Review existing scheduled human approvals separately. Do not delete or alter production records without inspection.

**Always retain the owner's ability to stop publication without deleting existing drafts.**
