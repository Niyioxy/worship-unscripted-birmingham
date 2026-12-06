# JUDAH Google Search Console: Vercel keyless OIDC connection

## Authentication flow
The Blog Manager never stores a Google service account JSON key.
1. Vercel Function receives `x-vercel-oidc-token` (signed Vercel OIDC JWT).
2. JUDAH sends it to Google STS `/v1/token` with the Workload Identity Provider audience.
3. Google validates the issuer, signature, subject and conditions, and returns a federated token.
4. JUDAH calls IAM Service Account Credentials `generateAccessToken` for the **existing** `judah-seo-agent` service account, using scope `webmasters.readonly`.
5. JUDAH calls Search Console's `sites.get` to test the connection, or `searchAnalytics.query` to retrieve 28-day query performance. Credentials never reach the browser.

## Google Cloud setup (already partially performed, verify exact values)
- Google Cloud project: Worship Unscripted JUDAH SEO, previously associated with the Harvestflows organisation.
- Pool: `judah-vercel-pool`
- Provider display name: `JUDAH Vercel OIDC` (provider **ID** must be verified in Google Cloud; may be `vercel`, but don't assume)
- Issuer (Team mode): `https://oidc.vercel.com/adeniyitosin-2733s-projects`
- Allowed audience shown by Vercel: `https://vercel.com/adeniyitosin-2733s-projects`
- Service account: `judah-seo-agent@worship-unscripted-judah-seo.iam.gserviceaccount.com`
- Service account has Restricted access to the Search Console URL-prefix property.
- Google Cloud must have **Security Token Service API** and **IAM Service Account Credentials API** enabled.
- The pool has a service-account impersonation access grant; verify it is restricted to the **exact** subject Google receives from Vercel's Preview deployment.
- The provider's CEL condition must validate project/Preview identity and audience; avoid granting all identities in a pool.
- Do not disable the organisation's block on creating long-lived service-account keys.

## Vercel Preview environment variables
Add these as server-side Preview variables for branch `feature/self-service-blog-manager`:

| Key | Value |
| --- | --- |
| `GSC_WIF_PROJECT_NUMBER` | Google **numeric** project number, shown under Google Cloud Project info or pool IAM principal. Do not use project ID. |
| `GSC_WIF_POOL_ID` | `judah-vercel-pool` |
| `GSC_WIF_PROVIDER_ID` | Exact ID of the created Google Workload Identity Provider (not display name). |
| `GSC_SERVICE_ACCOUNT_EMAIL` | `judah-seo-agent@worship-unscripted-judah-seo.iam.gserviceaccount.com` |
| `GSC_PROPERTY_URL` | Exact Search Console property URL, e.g. `https://worship-unscripted-birmingham.vercel.app/` |
| `JUDAH_GSC_SYNC_ENABLED` | `true` after migration 015 |

**Do not set `GSC_SERVICE_ACCOUNT_PRIVATE_KEY`.** It is unused by the keyless implementation. If previously present, remove it to avoid retaining unnecessary credentials. Do not modify Production variables at this stage.

The Vercel project's issuer mode should remain **Team**. Vercel OIDC must remain enabled. Environment changes take effect on the next Preview deployment.

## Test sequence
1. Apply database migrations 013, 014, 015 to **Preview** Neon, in order.
2. Redeploy Preview after configuring environment variables.
3. Sign into Blog Manager and open `/blog-admin/schedule`.
4. Click **Test Google connection**. This invokes Google STS, IAM impersonation and Search Console sites.get with the request's Vercel identity. The test is not a fake local simulation.
5. If the connection succeeds, click **Import search data**. If the site has no query rows yet, success with 0 rows is possible.
6. Confirm query count or metrics in the SEO panel. Run one scheduled blog draft to check that keyword suggestions use available data.
7. Keep production unchanged pending explicit approval and a successful end-to-end test.

## Error guidance
- `vercel_oidc_token_missing`: verify Preview deployment is actually on Vercel, issuer mode enabled, and the runtime passes the OIDC header.
- `federation_denied`: compare Google issuer/allowed audience, token subject, Google provider attribute condition and provider ID.
- `impersonation_denied`: verify exact subject grant to the Google service account and enable IAM Service Account Credentials API.
- `property_access_denied`: verify the exact Search Console property and service account Restricted permission.
- `Google ... HTTP 403`: inspect Google's diagnostic logs without exposing tokens; check API enablement and policies.

## Security notes
Vercel's OIDC issuer uses team-level audiences; the Google provider condition and service-account binding must be restricted to a specific project/environment. For **branch-only** access, the OIDC token's branch claim needs separate validation and matching Google IAM mapping. Do not infer the precise subject string from a visually truncated dashboard screenshot. The recommended next security check is to inspect Vercel's full claim schema and ensure Google IAM binding matches the actual signed subject exactly.

The Search Console sync remains off until the configuration is complete. It does not modify any Google Search Console settings.
