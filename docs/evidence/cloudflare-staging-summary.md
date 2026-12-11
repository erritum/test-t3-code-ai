# Private Cloudflare Staging Setup — ABS Statistics Explorer

- **Repository:** `erritum/test-t3-code-ai`
- **Issue:** `#31` (Release blocker: complete staging and release security verification)
- **Date verified:** 2026-12-11 (UTC)
- **Status:** Placeholder staging provisioned and Access-verified (real app not yet deployed)

## Provisioned Resources (Non-Secret)

| Item | Value |
| --- | --- |
| Platform | Cloudflare Workers (`workers.dev`) |
| Plan | Free |
| Worker name | `abs-explorer-staging` |
| Staging URL | `https://abs-explorer-staging.ckwyil.workers.dev` |
| Deployed content | Cloudflare default `"Hello World!"` placeholder only |
| Version / preview URLs | Disabled (`*-abs-explorer-staging.ckwyil.workers.dev`) |
| Custom domain / DNS | None (no domain purchased, no DNS changes) |
| GitHub integration | Not connected |

## Access Control Configuration

- **Zero Trust:** Enabled on the Cloudflare account (Free plan, Access team domain `frosty-frog-a0aa.cloudflareaccess.com`).
- **Scope:** Applied to the `abs-explorer-staging` Worker only (not account-wide).
- **Traffic rule:** **All traffic** protected behind Cloudflare Access.
- **Policy:** `abs-explorer-staging allowlist`
  - **Action:** Allow
  - **Rule:** Emails (`[redacted approved email]`)

## Verification Results

1. **Signed-out browser check (Brave Private window):**
   - Navigating to `https://abs-explorer-staging.ckwyil.workers.dev/` redirected to Cloudflare Access (`frosty-frog-a0aa.cloudflareaccess.com`).
   - Result: **Passed** (unauthenticated access blocked/redirected).
2. **Approved-user check (Brave Private window after authentication):**
   - Authenticated as `[redacted approved email]`.
   - `https://abs-explorer-staging.ckwyil.workers.dev/` loaded and returned `"Hello World!"`.
   - Result: **Passed**.

## Explicit Non-Goals / Remaining Issue #31 Work

The following items from Issue #31 were intentionally excluded from this setup phase and remain open:

- Deploying the actual `apps/explorer/dist` static build or ABS data.
- Configuring a GitHub `staging` environment and CI/CD deployment workflow.
- Setting up uptime/browser probes, alerting, and rollback drills.
- Built-artifact SBOM/provenance verification and independent security testing.
