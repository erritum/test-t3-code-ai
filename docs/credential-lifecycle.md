# Staging credential lifecycle

Tracked in [#38](https://github.com/erritum/test-t3-code-ai/issues/38). This is a metadata-only inventory and a rotation runbook, not evidence that automatic rotation has been implemented.

| Credential | Consumer and scope | Storage and owner | Expiry |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Wrangler staging deploy and rollback. Account-scoped Workers deployment access; not a Cloudflare Access policy credential. | Main-only GitHub `staging` environment; `@erritum` coordinates lifecycle. | Confirm in Cloudflare. GitHub's secret update timestamp is not the expiry. |
| `STAGING_ACCESS_CLIENT_ID` and `STAGING_ACCESS_CLIENT_SECRET` | One Cloudflare service identity used only for authenticated staging monitoring. The Worker Access policy selects that token specifically. | Main-only GitHub `staging-monitor` environment; `@erritum` coordinates lifecycle. | The requested lifetime was 90 days. Confirm the actual expiry in Cloudflare rather than calculating it from GitHub's timestamps. |
| GitHub `GITHUB_TOKEN` and attestation OIDC | GitHub-managed short-lived workflow credentials; scoped permissions defined per workflow or job. | Issued by GitHub at runtime, not stored repository secrets. | Managed by GitHub; no manual rotation. |

No repository-level Actions secrets were listed in the metadata check. This does not inventory unrelated account credentials or prove that Cloudflare permissions are unchanged. Record new credentials, consumers, and expiry when they are introduced. Never add secret values, screenshots with values, personal allowlists, or clipboard contents to the repository or an issue.

## Expiry alert setup

The **Staging credential expiry** workflow reads only non-secret repository variables. It does not read or modify GitHub secrets, access Cloudflare, or rotate anything. In **Settings → Secrets and variables → Actions → Variables**, record the verified UTC expiry dates as `YYYY-MM-DD` in `STAGING_DEPLOY_TOKEN_EXPIRES_ON` and `STAGING_ACCESS_TOKEN_EXPIRES_ON`. Treat the start of each UTC date as the conservative deadline. Confirm values against Cloudflare before saving; do not use invented dates or `never`.

1. Run the workflow manually on `main`. It reports each credential's status without printing the dates, and fails if metadata is missing, invalid, outside the supported format, or within 14 days of expiry (including expired).
2. Once the dates and the manual run are verified, set `CREDENTIAL_EXPIRY_CHECK_ENABLED` to `true` to check daily. Confirm the first scheduled run and notify the intended operator on failure using their GitHub Actions notification settings. A failed check is not proof that an email reached anyone.
3. Update the corresponding date from Cloudflare after renewal or rotation. Disable the schedule by removing `CREDENTIAL_EXPIRY_CHECK_ENABLED`, not by inventing dates. A passing check verifies metadata only, not provider state or credential validity.

## Rotate with overlap, then verify

- **Access monitor:** For a healthy token, use Cloudflare's service-token rotation with a short overlap. Retain the current secret in approved secret storage until the test passes. Update the GitHub environment secret directly, keeping the Client ID if Cloudflare did not change it. Run **Staging monitor** manually in normal mode. Confirm signed-out requests still redirect and the authenticated chart flow passes. If validation fails and the old secret is still valid, restore it in GitHub while investigating. If replacement passes, let the old value expire at the end of the overlap or revoke it intentionally.
- **Deployment token:** In Cloudflare create a replacement with the same reviewed least-privilege account scope and a bounded lifetime. Keep the old token valid and recoverable during the pilot. Replace only `CLOUDFLARE_API_TOKEN` in GitHub's `staging` environment and run the supervised staging deployment and authenticated smoke. If it fails, restore the old token if still trusted, and investigate. Revoke the old token only after the replacement deployment succeeds; rerun the check as needed. Do not enable production or widen permissions.
- **Suspected compromise:** Revoke immediately and use the recovery path instead of leaving a compromised value active for overlap. Never restore a compromised secret.
- **Evidence:** Record only the run links, the credential class, and whether replacement and revocation were completed. Do not record credential values. Refresh the verified expiry metadata.

Cloudflare's [external Workers deployment guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) describes an API-token integration. A supported short-lived replacement for this GitHub Actions deployment has not been verified. Do not grant CI permission to mint Cloudflare credentials or rewrite GitHub secrets without separately reviewing the required bootstrap privileges and recovery procedure. Until that path is approved, the steps above are a manual fallback, not a completed automation exception or rotation test.
