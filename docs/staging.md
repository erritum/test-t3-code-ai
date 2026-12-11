# Private web staging (issue #31)

This is a staging-only setup for the Expo web export, not a production or mobile deployment.

## Original Cloudflare provisioning record

On 2026-12-11, Hermes provisioned private staging for `erritum/test-t3-code-ai` ([issue #31](https://github.com/erritum/test-t3-code-ai/issues/31)) using Cloudflare Workers and Zero Trust, both on Free plans:

- The Worker is `abs-explorer-staging` at `https://abs-explorer-staging.ckwyil.workers.dev/`. Its Access team domain is `frosty-frog-a0aa.cloudflareaccess.com`.
- Cloudflare Access protects **all traffic** to this Worker only, not every Worker in the account. The `abs-explorer-staging allowlist` policy allows one approved email identity; the address is omitted from this public repository. The dashboard verification reported no bypass or alternate allow policies.
- Worker version/preview URLs (`*-abs-explorer-staging.ckwyil.workers.dev`) were disabled. No custom domain was purchased, no DNS changes were made, and Cloudflare's GitHub integration was not connected.
- At provisioning, the Worker served only Cloudflare's `Hello World!` placeholder. The Expo web export (`apps/explorer/dist`) and ABS snapshots had **not yet** been deployed. In a signed-out private browser, the URL redirected to Cloudflare Access; after the approved tester signed in, the placeholder loaded. Both checks were reported as passing.
- At that point, the GitHub staging environment and deployment workflow, app deployment, uptime/browser probes, alerting, rollback drill, built-artifact SBOM/provenance verification, and independent security testing remained outside the provisioning work.

The sanitized [Hermes staging summary](evidence/cloudflare-staging-summary.md) and [configuration snapshot](evidence/cloudflare-staging-config.json) preserve the source files as reproduced in [issue #36](https://github.com/erritum/test-t3-code-ai/issues/36#issuecomment-7605980322), with the approved email redacted. They are **historical evidence**, not live configuration or deployment instructions.

### Changes since provisioning

The GitHub staging environment and deployment workflow were subsequently configured, the Expo web export was deployed, and the owner reported a successful authenticated app smoke test. Cloudflare's separate GitHub integration was not connected. See the deployment record below and [issue #31](https://github.com/erritum/test-t3-code-ai/issues/31) for outstanding monitoring, alerting, rollback and release security evidence.

## Cloudflare setup and evidence

| Item | What is known |
| --- | --- |
| Endpoint | `https://abs-explorer-staging.ckwyil.workers.dev/` is reachable. The hostname identifies Worker `abs-explorer-staging` on the `ckwyil.workers.dev` subdomain. |
| Signed-out access | Independently checked: an unauthenticated GET to `/` returned HTTP 302 to the Cloudflare Access sign-in path on `frosty-frog-a0aa.cloudflareaccess.com`. The probe does not follow the redirect or log its query string. |
| Signed-in access | On 2026-12-11, an approved tester loaded the original `Hello World!` placeholder, as reported in the [Hermes provisioning record](https://github.com/erritum/test-t3-code-ai/issues/36#issuecomment-7605980322). After deployment of the Expo export, the owner [reported a successful authenticated chart and interaction smoke test](https://github.com/erritum/test-t3-code-ai/issues/31#issuecomment-7606471621). This is manual evidence, not automated monitoring. |
| Dashboard configuration | The supplied dashboard verification confirms Cloudflare Workers and Zero Trust on their Free plans, with Access protecting **All traffic** for this Worker only. The `abs-explorer-staging allowlist` policy allows one approved identity. There are no bypass rules, alternate routes, custom domains or DNS changes. Preview/version URLs are disabled and no Cloudflare GitHub integration is connected. The approved email is intentionally omitted. |
| GitHub environment | `staging` allows only `main`. `CLOUDFLARE_ACCOUNT_ID` and the `CLOUDFLARE_API_TOKEN` secret are configured. This environment is separate from Cloudflare's Git integration. |

The redirect is evidence of an access gate, not evidence of the deployed app's health. [Cloudflare's Worker Access guide](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-one-worker) describes the dashboard settings to verify.

## First supervised deployment

The [first supervised run](https://github.com/erritum/test-t3-code-ai/actions/runs/48688588213) passed `verify` and deployed the Expo export from commit `a7b403abb46a8abc2e8cee469a5e9e048e2a5b43`. Cloudflare reported version `68f498a1-3e96-471e-8ff7-e9779f783071`. The archive SHA-256 `e84577c3f1a77596833d04b7fe221086f04b62339319de8de3cf29883a361359` was independently checked after download; the GitHub artifact expires on 2026-12-25 at 01:16 UTC. The post-deploy signed-out checks passed and the owner reported a successful authenticated smoke test. A later [rollback drill](https://github.com/erritum/test-t3-code-ai/issues/31#issuecomment-7607686238) restored this version and passed both signed-out and authenticated checks. Automatic deployment remains disabled.

For a future supervised run:

1. Verify the Cloudflare dashboard items above. Approve use of the account for staging. Create a revocable Cloudflare API token with only the Workers deployment rights needed, restricted to the selected account. Do not use a Global API Key or grant Access, DNS, or billing write permissions to CI. Review the account-wide blast radius of the Workers edit permission before issuing a token.
2. In GitHub **Settings → Environments → staging**, confirm the existing `CLOUDFLARE_ACCOUNT_ID` environment variable and add `CLOUDFLARE_API_TOKEN` as an environment secret. Do not put the token in the app bundle, repository files, issue comments, or agent prompts. Leave the repository variable `STAGING_AUTO_DEPLOY` unset for the pilot.
3. After the workflow is merged, go to **Actions → CI → Run workflow**, choose `main`, and select **Deploy this verified main build to private staging**. The required `verify` job must pass first. A separate job checks the same-run archive's SHA-256 and signs its build provenance with GitHub artifact attestations. The deploy job verifies the digest and requires a matching attestation from this repository's CI workflow on GitHub-hosted runners for the exact `main` commit, before unpacking. It also checks that the run matches current `main` and that staging redirects signed-out requests before deploying. It then checks the homepage and a generated JavaScript URL again. No PR, fork, merge queue, or scheduled workflow gets deployment credentials.
4. Open the URL as an approved tester. Confirm the chart renders, switch series or adjust a date range, and verify that the chart updates. Record the run link, Cloudflare deployment version, archive digest, and result in #31. Check the Cloudflare Access sign-in logs and deployment history; do not copy personal details into public evidence.

The Actions artifact can be visible to signed-in GitHub users of this public repository. This is a build of the already tracked app and public source snapshots; never bundle secrets or restricted data. The archive digest alone is an integrity check. The separate signed provenance identifies its source revision and workflow, not its dependencies. Built-artifact SBOM verification is still open in #31; the source lockfile SBOM is not a substitute. The first historical deployment above predated signed provenance.

## Authenticated staging monitoring

The `Staging monitor` workflow first verifies that a signed-out request is redirected to Access, then uses a dedicated Cloudflare Access service identity to open the web app, render the CPI chart and switch to unemployment. It reports homepage and chart-ready time and fails on an uncaught browser error. It does not send credentials to ABS or another origin, follow authenticated redirects, or upload browser traces. Timings are individual synthetic observations, not a user performance baseline or an uptime SLA. A delayed GitHub schedule or successful Access redirect alone is not evidence of app availability.

1. In Cloudflare **Zero Trust → Access controls → Service credentials → Service Tokens**, create an expiring token for this check, such as `abs-explorer-staging-monitor`. On the existing staging Access application, add a **Service Auth** policy that includes only this token. Keep the existing approved-user Allow policy. Do not add a Bypass or account-wide policy, and do not reuse the Cloudflare deploy token.
2. Add the Client ID and Client Secret directly to the main-only GitHub `staging-monitor` environment as `STAGING_ACCESS_CLIENT_ID` and `STAGING_ACCESS_CLIENT_SECRET`. Do not send their values in chat or store them in the deployment environment. Record the token owner and expiry in a restricted inventory; rotation is tracked in [#38](https://github.com/erritum/test-t3-code-ai/issues/38).
3. From **Actions → Staging monitor → Run workflow**, choose `main` and leave the notification-drill checkbox off. Confirm both the signed-out and authenticated checks pass. Run it again with **test notification** selected: this creates a deliberately failed workflow without reaching staging or reading credentials. The intended operator must confirm receipt via their GitHub Actions notification settings. A red run alone is not proof that an alert arrived; a manual test also does not establish who receives scheduled failure alerts.
4. After the pilot, set the repository Actions variable `STAGING_MONITOR_ENABLED` to `true` to allow the half-hour schedule. Confirm the first scheduled run and independently verify failure alert routing. Remove the variable to stop scheduled checks. This does not enable automatic deployment.

### Verified setup and manual run

The [Hermes provisioning record](evidence/cloudflare-staging-monitor.md) documents the existing `abs-explorer-staging` application and its retained human `abs-explorer-staging allowlist` policy (**Allow**). The separate `abs-explorer-staging-monitor service auth` policy selects only the named `abs-explorer-staging-monitor` service token; it does not accept any service token or bypass Access. GitHub secret-name presence was confirmed separately from the [successful manual monitor run](https://github.com/erritum/test-t3-code-ai/actions/runs/48695453964), which passed both the signed-out and authenticated app checks. No human sign-in retest after the service policy change was recorded. The owner confirmed receipt of the intentional manual failure email. Scheduled monitoring was enabled afterwards; scheduled execution and scheduled failure notification delivery are not yet verified. A separate uptime provider or alert channel may still be needed for release if the Actions cadence and notifications are insufficient.

### Renew or rotate the monitoring credential

The requested Access token lifetime was 90 days (2160 hours); verify the actual expiry in the Cloudflare dashboard and record owner and expiry in a restricted inventory. Renewal extends validity without replacing the secret. To rotate a healthy credential, use a short overlap if supported, write the replacement directly to GitHub's `staging-monitor` environment (keep the Client ID if unchanged), and run the manual monitor before the old secret expires. Verify that signed-out requests still redirect and that the authenticated chart flow passes. If exposure is suspected, revoke the old secret immediately rather than using overlap, replace it securely and rerun the checks. Never paste values in a command log, screenshot, issue, or chat. Do not rotate the deployment API token as part of this procedure; repository-wide rotation is tracked in [#38](https://github.com/erritum/test-t3-code-ai/issues/38).

## Operating and rollback

### Supervised rollback drill

1. Leave `STAGING_AUTO_DEPLOY` off. Record the currently deployed version and a different known-good **app** version with its successful smoke run, commit and archive digest. Do not use the original placeholder. If only one app version exists, first deploy and smoke-test a second verified staging build.
2. In **Actions → Roll back private web staging → Run workflow**, select `main`, enter the known-good version UUID and confirm that it passed the staging smoke test. The workflow shares the deployment concurrency group, checks the Access redirect before and after the attempt, and directs Wrangler to the staging Worker only.
3. Confirm the selected version in the Cloudflare deployment history, then run **Staging monitor** manually in its normal mode. Record the rollback and authenticated smoke run links, version, timing and outcome in [#31](https://github.com/erritum/test-t3-code-ai/issues/31). A signed-out redirect alone is not rollback success. Do not resume automatic deploys if a check fails.

- Do not enable automatic deployment until the pilot and recovery steps pass. To enable it afterwards, set the **repository** Actions variable `STAGING_AUTO_DEPLOY` to `true`; only successful `main` pushes can deploy. Remove the variable to stop automatic deployment. Manual deployments still require explicit opt-in and a successful `verify`.
- If a deployment or access check fails, stop automatic deploys and inspect the GitHub run and Cloudflare deployment. If content is public, disable its routes or restore Access immediately. Re-run the signed-out access checks before resuming.
- Retain a known-good version and its archive/digest. Test a rollback in the Cloudflare Worker deployment history where supported, or redeploy the same known-good archive under supervision with the staging Access policy in place. Check signed-out and signed-in flows again. Do not rerun an obsolete `main` workflow to roll back; the deployment guard rejects stale commits. GitHub staging archives expire after 14 days.
- Pending: scheduled authenticated monitoring and uptime coverage, an alert delivery test, chart-ready and error baselines, release artifact provenance, native checks, and independent testing. An Access redirect does not prove the app works and must not be treated as an uptime pass. There is no in-app login or privileged action to audit in the current static export.
