# Security baseline and threat model

**Status:** initial engineering baseline; not a security assessment or compliance claim. Security, engineering and legal owners are **unassigned**. Review this document and exceptions at least quarterly and after material changes or incidents. This repository currently has no production deployment, backend, database, container or staging environment. [Issue #16](https://github.com/erritum/test-t3-code-ai/issues/16) tracks the baseline; [#13](https://github.com/erritum/test-t3-code-ai/issues/13), [#14](https://github.com/erritum/test-t3-code-ai/issues/14) and [#15](https://github.com/erritum/test-t3-code-ai/issues/15) cover updates, standards and fuller PR reporting.

## Trust boundaries and risk

| Asset / boundary | Threat and existing or proposed mitigation | Residual risk |
| --- | --- | --- |
| User → web/native client | Malformed share URLs, untrusted text and CSV formula injection. React renders text, and CSV values are quoted and formula-like cells prefixed; unit tests exercise selected cases. | Not a full XSS or spreadsheet assessment; verify on supported devices and spreadsheet applications. |
| ABS API → manual ingestion → committed snapshots | Malformed or changed CSV; parsers validate structure, dimensions and periods and retain source flags. A failed series refresh preserves its last good snapshot. | API response is fully buffered before the size check, redirects follow fetch defaults, and coverage comparisons do not prove completeness. Restrict redirects, stream/bound payloads and validate provenance before ingestion is automated. |
| Contributor/fork PR → GitHub Actions | PRs can modify scripts and dependencies executed by CI. Verification uses a read-only token, no persisted checkout credentials and no user secrets; checks run on GitHub-hosted runners. | PR authors can modify workflow/check definitions; require protected workflow review or an organisation-managed trusted gate. Fork permission and cache isolation must be verified on the actual repository. Never execute PR code under `pull_request_target` or privileged `workflow_run`. |
| Registry/actions → build and artefacts | Compromised or vulnerable dependencies/actions. Lockfile, audit and full-SHA pins for changed workflows reduce exposure; hashes do not guarantee trustworthy code. | Transitive compromise remains possible. SBOM, provenance/attestation, licence review and trusted release artefacts are not implemented. |
| Future staging/production, secrets and accounts | Credential theft, misconfiguration, unauthorised deployment and outage. The [operations plan](operations.md) proposes isolation, scoped credentials and incident response. | No environments, telemetry, ownership, recovery tests or deployment identity exist yet. |

## Current and proposed controls

| Check | Trigger / gate | Limits and evidence |
| --- | --- | --- |
| Security ESLint rules | `pnpm lint`; part of required `verify` | Detects selected dangerous constructs and unsafe regexes; not comprehensive SAST. Three anchored regex false positives have inline explanations. |
| Secretlint | `pnpm security:secrets`; `verify` | Scans working-tree tracked and non-ignored untracked files, including dotfiles, not Git history or ignored untracked files. Its wrapper suppresses raw scanner output. GitHub secret scanning and push protection were enabled when checked on 10 December 2026; periodically re-check repository settings. |
| Dependency advisory audit | `pnpm security:audit`; `verify` | Fails high/critical advisories and scanner errors; moderate/low are reported, not gated. It depends on the registry's advisory coverage and network availability. |
| CodeQL JavaScript/TypeScript and Actions | Separate configured workflow on PRs, `main`, weekly and manual; uploaded to GitHub code scanning | Requires GitHub code scanning and upload permissions. Workflow success is not proof of no findings. **Not currently a required branch-protection check**; an admin must review results and configure required checks/code-scanning merge protection after successful runs. Fork permissions and skipped runs need verification. |
| Existing `verify` | PRs, pushes, weekly and manual; required by current main ruleset | Typecheck, lint, security checks, tests and build; PR code can modify this workflow. A failed or unavailable security step fails the job. |
| DAST, mobile security, penetration test, deployment/configuration and container scans | Proposed release gates | Not configured. Need isolated authorised staging, scope, named owner and permission. Do not scan ABS or any third party without written permission. |

**Audit baseline:** on 10 December 2026, `pnpm audit` returned 0 critical, 0 high and 6 moderate advisories (including `csv-parse`, `minimatch` and `css-what`). These are not accepted as harmless: the unassigned security owner must assess reachability, remediation and deadlines; coordinate compatible upgrades in #13. Advisory results change as the registry changes. There is no vulnerability exception file or suppression in this baseline. No severity threshold means a release is safe by itself.

The secret scan and advisory gate fail closed on scanner/registry errors. The CI job summary reports whether each security step succeeded, failed or did not run; it deliberately does not paste scan findings into public logs. Run `pnpm exec secretlint --no-color --no-glob <file>` locally to investigate a specific file, and treat any resulting output as sensitive. Revoke exposed credentials, even if removed from Git; escalate through a private channel. Do not publish real tokens, sensitive findings or untrusted raw scanner output. GitHub's secret scanner has its own coverage/permissions and does not replace local scanning.

`pnpm audit` uses the registry advisory database and may miss unknown vulnerabilities; static rules, CodeQL and secret scanning also have false positives and false negatives. Pin and review scanner/action updates, and do not treat untrusted PR workflow changes as independent enforcement. Before making CodeQL required, verify successful first-party and fork PR scans and check-runs, set severity and merge protection deliberately, and verify the ruleset without locking out bootstrap work.

## ASD Essentials mapping and other jurisdictions

The primary framework is the [ASD Essentials series](https://www.cyber.gov.au/essentials), **not Essential Eight**. The following are candidate mappings, **not an assessment**; the security owner must confirm current chapter version, applicable domains/actions, evidence, gaps, responsibility and assessment outcome with the [assessment process](https://www.cyber.gov.au/essentials/publication/assessment-process-guide).

| Candidate enterprise IT principle / action | Relevant domain / asset | Candidate evidence and gap |
| --- | --- | --- |
| PRO-06 Vulnerability management: identify and prioritise vulnerabilities through repeatable assessment | Boundary services and other applicable domains; dependencies and CI | `security:audit` and CodeQL workflow; no assessed coverage or assigned remediation owner. |
| Governance and culture: risk management and supplier assurance | Governance and culture; repository and third-party actions | This risk register, lockfile and action pins; ownership and supplier assurance not assigned. |
| Visibility and response: detect, analyse and respond | Visibility and response; CI and incidents | Secret/advisory results and proposed runbooks; alert routing and incident exercises absent. |

Assess the relevant [ASD Essentials for enterprise IT](https://www.cyber.gov.au/essentials/essentials-for-enterprise-it) and cloud chapters once the environment is known. Evaluate [NIST CSF](https://www.nist.gov/cyberframework), [ENISA/NIS2](https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance), applicable EU/member-state obligations and [Japan METI/IPA](https://www.meti.go.jp/policy/netsecurity/mng_guide.html) guidance with legal/security advisers. Record scope, version and rationale; do not assume legal applicability, direct equivalence, certification or compliance.

## Triage, exceptions and release blockers

Proposed process: triage suspected secret exposure immediately; rotate/revoke through the provider, restrict evidence and notify the unassigned security owner. Triage critical within one working day and high within three; resolve before release or obtain a documented, time-limited risk acceptance by the security and product owners. Document impact, reachability, owner, remediation deadline and retest. Never suppress alerts simply to make CI pass. Confirm scans after changes and rehearse incident response; none of these response targets are currently staffed or measured.

Before public launch: assign owners and escalation contacts; remediate or formally accept advisories; configure required checks and protect security workflow changes; validate CodeQL and fork behaviour; establish SBOM/provenance and dependency update process; provision isolated staging and perform authorised DAST; complete mobile security testing and independent penetration test and retest; implement deployment security, monitoring, backup/restore and rollback. Run scans against production or external services only with explicit authorisation and agreed scope. There is no assurance that every issue is found.
