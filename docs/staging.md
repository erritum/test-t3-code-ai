# Private web staging (issue #31)

This is a staging-only setup for the Expo web export, not a production or mobile deployment.

## Cloudflare setup and evidence

| Item | What is known |
| --- | --- |
| Endpoint | `https://abs-explorer-staging.ckwyil.workers.dev/` is reachable. The hostname identifies Worker `abs-explorer-staging` on the `ckwyil.workers.dev` subdomain. |
| Signed-out access | Independently checked: an unauthenticated GET to `/` returned HTTP 302 to the Cloudflare Access sign-in path on `frosty-frog-a0aa.cloudflareaccess.com`. The probe does not follow the redirect or log its query string. |
| Signed-in access | The account owner reported that the Access checks performed during the Hermes setup passed. The deployed content and authorized-user result were not independently inspected. |
| Dashboard configuration | Not independently inspected. Before the first app deployment, confirm that the selected account owns this Worker, this Worker's Access policy covers **All traffic**, only approved identities are allowed, and there are no bypass policies or unprotected alternate routes. Confirm unused preview/version URLs are off. Record a sanitized summary, not the list of personal email addresses or any credentials. |
| GitHub environment | `staging` was created in the existing repository with a custom deployment branch policy allowing only `main`. It does not provision Cloudflare resources. |

The redirect is evidence of an access gate, not evidence of the deployed app's health. [Cloudflare's Worker Access guide](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#protect-one-worker) describes the dashboard settings to verify.

## First supervised deployment

1. Verify the Cloudflare dashboard items above. Approve use of the account for staging. Create a revocable Cloudflare API token with only the Workers deployment rights needed, restricted to the selected account. Do not use a Global API Key or grant Access, DNS, or billing write permissions to CI. Review the account-wide blast radius of the Workers edit permission before issuing a token.
2. In GitHub **Settings → Environments → staging**, add `CLOUDFLARE_ACCOUNT_ID` as an environment variable and `CLOUDFLARE_API_TOKEN` as an environment secret. Do not put either credential in the app bundle, repository files, issue comments, or agent prompts. Leave the repository variable `STAGING_AUTO_DEPLOY` unset for the pilot.
3. After the workflow is merged, go to **Actions → CI → Run workflow**, choose `main`, and select **Deploy this verified main build to private staging**. The required `verify` job must pass first. The deploy job downloads the archive from the same run, verifies its SHA-256, checks the current `main` commit and confirms that the staging homepage redirects signed-out requests before deploying the static export. It then checks the homepage and a generated JavaScript URL again. No PR, fork, merge queue, or scheduled workflow gets deployment credentials.
4. Open the URL as an approved tester. Confirm the chart renders, switch series or adjust a date range, and verify that the chart updates. Record the run link, Cloudflare deployment version, archive digest, and result in #31. Check the Cloudflare Access sign-in logs and deployment history; do not copy personal details into public evidence.

The Actions artifact can be visible to signed-in GitHub users of this public repository. This is a build of the already tracked app and public source snapshots; never bundle secrets or restricted data. The archive digest is an integrity check, not a signed attestation or built-artifact SBOM.

## Operating and rollback

- Do not enable automatic deployment until the pilot and recovery steps pass. To enable it afterwards, set the **repository** Actions variable `STAGING_AUTO_DEPLOY` to `true`; only successful `main` pushes can deploy. Remove the variable to stop automatic deployment. Manual deployments still require explicit opt-in and a successful `verify`.
- If a deployment or access check fails, stop automatic deploys and inspect the GitHub run and Cloudflare deployment. If content is public, disable its routes or restore Access immediately. Re-run the signed-out access checks before resuming.
- Retain a known-good version and its archive/digest. Test a rollback in the Cloudflare Worker deployment history where supported, or redeploy the same known-good archive under supervision with the staging Access policy in place. Check signed-out and signed-in flows again. Do not rerun an obsolete `main` workflow to roll back; the deployment guard rejects stale commits. GitHub staging archives expire after 14 days.
- Pending: an authenticated synthetic flow and uptime probe, an alert delivery test, chart-ready and error baselines, release artifact provenance, native checks, and independent testing. An Access redirect does not prove the app works and must not be treated as an uptime pass. There is no in-app login or privileged action to audit in the current static export.
