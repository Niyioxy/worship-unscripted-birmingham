# JUDAH v4 controlled production rollout

This is an operational runbook, not an approval to deploy or publish.

## Release protections

- `JUDAH_AUTO_PUBLISH_ENABLED` must be **unset or `false`** for the initial release. The cron and manual writer may plan and create draft posts, but the cron cannot publish them.
- `JUDAH_BLOG_AUTOMATION_ENABLED` enables the guarded writing cron. Enable only after the preflight is satisfactory.
- `JUDAH_BLOG_AUTOPLAN_ENABLED` enables Tuesday/Friday topic planning. It is independent of publication.
- `CRON_SECRET` must be a high-entropy secret with at least 32 characters. Never expose it in logs, screenshots or chat.
- Every generated article remains an unpublished draft; author approval is still necessary for publication.
- Editing a draft clears any previously scheduled publication approval.
- The Blog Manager has a manual **Publish saved draft** action. That explicit user action is not disabled by `JUDAH_AUTO_PUBLISH_ENABLED`.

## Before promoting to Production

1. Confirm the proposed commit matches the tested development commit and that GitHub's Next.js build and JUDAH editorial tests pass.
2. Check the Production-scoped `DATABASE_URL`, `BLOG_SESSION_SECRET`, `BLOG_ADMIN_PASSWORD_HASH`, `BLOG_CMS_ENABLED`, `BLOG_OPENAI_API_KEY`, `CRON_SECRET` and `JUDAH_BLOG_AUTOMATION_ENABLED` in Vercel settings. Do not display any secret values.
3. Confirm the Production Neon database has all applicable migrations through **016** and that the database is not unintentionally shared with a Preview test environment.
4. Keep `JUDAH_AUTO_PUBLISH_ENABLED=false`. Do not enable automated publication during the draft-only pilot.
5. After a Preview deployment, sign into the Blog Manager's Content Calendar and run **Production readiness preflight**. It reports the actual environment of the page you're viewing. It is read-only.
6. Review `pendingApprovedPosts` and `overdueApprovedPosts`. Inspect or cancel any unexpected approvals **before** enabling the Production cron.
7. Confirm Preview acceptance tests: draft generation, Scripture Intelligence, recheck after editing, human approval revocation and manual-run publishing restrictions.
8. Promote only once site owner approves. Repeat the preflight while signed into the **Production** Blog Manager before switching on `JUDAH_BLOG_AUTOMATION_ENABLED`.

## Pilot

- Begin with draft-only automation. Validate that the 08:00 UTC cron wrote or planned drafts and produced **zero automatic publications**.
- Check editorial review reports and manually verify Scripture references and contextual interpretation.
- Check the failed-job queue and Vercel function errors after each initial cycle.
- Search Console integration is optional for draft-only operation. Missing GSC data must not be represented as verified SEO metrics.

## Rollback and emergency controls

- Turn `JUDAH_BLOG_AUTOMATION_ENABLED=false` to stop writing and scheduled publishing runs. Redeploy if required for changed Production environment variables.
- Keep `JUDAH_AUTO_PUBLISH_ENABLED=false` unless and until scheduled publication is explicitly authorised.
- Do **not** delete drafts, overwrite Production database tables, or clear publication approvals without a specific review.
- Use the previously known-good production deployment if code rollback is necessary.

The read-only preflight is not a substitute for a live end-to-end production test or permission review.
