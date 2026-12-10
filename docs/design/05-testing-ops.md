# ABS Statistics Explorer — Testing, Operations, and Delivery

| | |
|---|---|
| **Document** | Testing/operations/delivery |
| **Parent** | [Master design document](./00-design-doc.md) |
| **Status** | Draft |
| **Revision** | 1.0 |
| **Audience** | Engineering, QA, DevOps, product |

> **Current operational status:** the detailed [operations and security plan](../operations.md) distinguishes existing local/CI capabilities from proposed environments, KPIs, controls and runbooks. The sections below are design targets unless explicitly recorded as verified; they do not establish deployed services or tested recovery.

## 1. Quality gates

Every change should pass:

1. Formatting/lint/typecheck (strict TypeScript; Google style conventions encoded in tooling).
2. Unit and integration tests for changed behavior.
3. Data-quality/ingestion tests if data logic changed.
4. Accessibility checks for UI changes (automated + manual for critical flows).
5. Production build for affected apps/services.
6. Security/dependency/secret checks.
7. Design docs/README updated when architecture or behavior changes.

A release adds E2E, performance, restore/rollback, and licence/privacy checks.

## 2. Test matrix

| Layer | Coverage | Tool candidates | Gate |
|---|---|---|---|
| Unit | Periods, ranges, series keys, indexing, formatting, normalization, validation | Vitest | Every PR |
| Integration | API procedures, DB migrations/queries, ingestion/upserts | Vitest + test DB | Every PR |
| Data quality | Counts, duplicates, flags, gaps, units, source reconciliation, earliest/latest | Fixtures + DB tests | Every data change; scheduled live sample |
| Component | Search/filter/chart controls, states, accessible labels | Testing Library | Every UI change |
| Web E2E | Search → detail → chart → compare → table/export/share | Playwright | Critical flows per PR/release |
| Mobile E2E | Same core flow on iOS/Android | Maestro/Detox or equivalent | Release; smoke per PR where feasible |
| Accessibility | axe/automated plus keyboard, screen reader, contrast, text scaling, reduced motion | axe, VoiceOver, TalkBack, manual | Every critical flow/release |
| Performance | API latency, chart payload/render, cold start, search, large series | Load tests + device/browser profiling | Before beta/release |
| Security | Dependency/secret scan, input bounds, XSS/CSRF, rate limit, threat model | CI scanners + review | Every PR/release |
| Resilience | Upstream timeout/partial failure, stale cache, retry/backoff, backup/restore | Fault injection/runbook | Before release; scheduled drills |

## 3. Required test cases

- Search finds title/keyword/synonym; filters combine; stable pagination; no-results and error states.
- Series metadata includes unit, frequency, source, coverage, and flags.
- Single series full available history; multiple series with different start dates; common-range vs full-range behavior.
- Missing periods and suppressed values remain gaps; no interpolation unless explicit.
- Index-to-100 calculation with valid/invalid base period, zero/missing base, units, and rounding.
- Unit mismatch/incompatible dimensions warning; dual-axis behavior if supported.
- CSV export contains all plotted observations, flags, source, coverage, and no silent downsampling.
- Share URL round-trip on web and native; unknown series/invalid state handled safely.
- Saved chart persists/restores; schema migration; offline/stale state.
- Ingestion idempotency; duplicate keys; retries/backoff; partial failure keeps last-good; overlap lock; schema/codelist change; coverage drop alert.
- Accessibility: keyboard sequence, focus return from sheets, VoiceOver/TalkBack, chart summary/table, contrast, text scaling, reduced motion.
- Security: input bounds, rate limit, injection/XSS/CSV formula injection, no secrets/client leaks, safe errors.

## 4. Observability

- **API:** request count, latency percentiles, error rate by code/route, rate-limit hits, payload size, cache hit rate.
- **Search:** zero-result rate, refinements, selected result rank (privacy-respecting aggregate metrics).
- **Ingestion:** run success/failure, duration, rows fetched/parsed/written/quarantined, freshness lag, coverage changes, upstream status/latency, retry count.
- **Client:** web errors, mobile crashes, chart render duration, startup, key flow failures; opt-in/appropriate privacy handling.
- Structured logs with request/run IDs; no raw personal data; redaction; retention policy.
- Alerts: failed ingestion, freshness exceeds threshold, coverage drops unexpectedly, elevated API errors/latency, database capacity, backup failure. Name an owner and runbook for each alert.

## 5. Runbooks (minimum)

### 5.1 Ingestion failure

1. Check run ID, dataflow/scope, error/status, and last-good freshness.
2. If upstream timeout/size/rate limit: reduce chunk, back off, verify current ABS limits.
3. If parse/schema change: quarantine payload, compare metadata/version, fix adapter/tests.
4. Re-run bounded scope; verify row counts, flags, coverage, and idempotency.
5. Do not wipe the catalogue. Update public status if freshness is materially affected.

### 5.2 API/service outage

1. Check health/readiness, deploy/migration, database status, error/latency metrics.
2. Roll back the deploy/feature flag if safe; verify migration compatibility.
3. Restore service from backup only under the recovery procedure; verify data integrity/freshness.
4. Communicate status and document incident/follow-up.

### 5.3 Data discrepancy

1. Capture series ID, period, source URL/version, app value/flags, and retrieval time.
2. Compare with ABS source (including revisions, units, multiplier, frequency, and dimensions).
3. Quarantine/mark affected series if needed; fix ingestion/metadata; re-ingest bounded scope.
4. Add a regression test and update the data-quality note.

### 5.4 Backup and restore

- Automated database backups with retention; test restore to a non-production environment.
- Record restore point, duration, integrity checks, and owner.
- Define recovery time/point objectives as targets only until tested.
- Store raw payloads/logs according to retention policy; do not rely on them as the only backup.

## 6. Delivery phases

| Phase | Deliverable | Exit criteria |
|---|---|---|
| Foundation | Monorepo, CI, app shells, tokens, API health | Install/run/test/build documented; CI green |
| Vertical slice | One curated ABS collection, search, series detail, one chart | Source reconciliation, web + one native flow, error/accessibility basics |
| Cross-platform slice | Android/iOS/web parity, CSV/share, accessible table | Critical E2E/manual checks; builds; source/coverage visible |
| Compare/saved | Multi-series/index, unit warnings, local saves/offline | Edge-case tests and user validation |
| Catalogue expansion | Additional prioritized dataflows | Coverage/quality gates and freshness monitoring |
| Hardening/beta | Performance, security/privacy, accessibility, ops | Budgets met, restore/rollback tested, licence reviewed |
| Launch | Staged public release | Monitoring/owners/support; rollback plan; known limitations published |

## 7. Release checklist

- [ ] All CI gates pass; production web/API/mobile builds recorded.
- [ ] Data reconciliation sample passes; coverage/freshness/flags visible.
- [ ] Licence/attribution and privacy copy reviewed; no implied endorsement.
- [ ] Accessibility manual checks on target web/iOS/Android devices pass; issues tracked.
- [ ] Performance budgets met on representative devices/networks.
- [ ] Security/dependency/secret scan and threat model reviewed.
- [ ] Backup/restore and rollback procedures tested; owners/on-call defined.
- [ ] Monitoring/alerts and public status/support path are in place.
- [ ] Staged rollout/feature flags; rollback decision thresholds; release notes/known limitations.

## 8. Coding/engineering standards

- Follow Google TypeScript/JavaScript, HTML/CSS, Python, Kotlin/Swift guides as applicable. Use automated format/lint checks; document any deliberate deviations.
- Strict TypeScript, Zod boundaries, explicit errors, no secret leakage, pure/testable domain logic.
- Keep PRs focused; include design rationale, tests, screenshots/recordings for UI, and data-quality impact.
- Review security/privacy/accessibility/data correctness alongside functionality.
- Use feature flags for risky changes; preserve backwards compatibility where practical.

## 9. Open operational questions

1. What SLOs/budgets and alert thresholds are appropriate after baseline?
2. Who owns ingestion, service on-call, data issues, and product support?
3. What are backup retention/RTO/RPO and data-residency requirements?
4. Which CI/mobile device/emulator resources are available and affordable?
5. What is the release/distribution process for iOS/Android?

## Verification record — 2026-12-10

Local Windows run: strict typecheck, ESLint, seven Vitest cases, Expo dependency compatibility check and web production export passed. A Chrome/Playwright smoke test exercised search, detail, range, table, CSV download and web URL reload. Android emulator API 37 with Expo Go 58 loaded the native app; discover, opening the series and the chart accessibility summary were observed through Android UI hierarchy. This is a smoke test, not a full device, screen-reader or accessibility audit. iOS was not built or tested on this Windows machine. CI configuration has not yet run on a hosted runner. Production database/API, scheduled ingestion, source reconciliation beyond two sampled periods, mobile builds and release gates remain outstanding.

## Catalogue expansion verification (2026-12-10)

Four additional snapshots were loaded from the official ABS Data API. Direct, separate requests confirmed January 2024 labour-force rates and 2024-Q1 GDP values/units. Ten unit tests, typecheck, lint and a web export passed. Chrome smoke covered monthly and quarterly ranges, CPI and GDP detail, unemployment table and CSV precision, invalid URL, and URL reload. Android/iOS have not been re-tested for this expansion. See D12 in the decision log for current scope; the earlier one-series status below is historical.

## Implementation status — first working increment (2026-12-10)

**Status:** provisional local prototype, not a production or release-approved implementation. **Owner/reviewers:** engineering implementation; product, data, accessibility, security and legal reviewers to be assigned. **Audience:** the discipline(s) named above and contributors evaluating the demo.

The current implementation deliberately narrows the preceding target design: one CPI 2.0.0 quarterly all-groups Australia series, a manually refreshed validated local snapshot and one shared Expo web/native UI. This is not a full metadata-driven catalogue, hosted API, database, scheduler, or evidence of complete ABS historical coverage. The original sections describe the intended architecture and later requirements, not features already delivered. See [the decision log](./open-questions.md) and repository README for the actual implementation, operating commands, tests, limits, and release blockers.

**Alternatives and trade-off:** a database/API/automated worker remains the production direction; the snapshot makes the bounded demo runnable without a paid service, but requires manual refresh, has no server-side query/monitoring or revision history, and can become stale. Direct client calls to ABS were rejected due to availability and platform/network variability. This prototype stores no personal data; no secrets are needed. Treat source strings as untrusted, retain status/notes, do not claim official endorsement, and review API licence/attribution before redistribution.

**Data flow and reliability:** a separate ingestion command requests the pinned official ABS CSV selection, validates rows and coverage, records provenance and replaces the last-good snapshot only after success. A failed refresh leaves it unchanged. Period gaps and null/flagged observations must not be interpolated. Availability before the returned first observation remains unknown. **Rollout/tests:** unit tests for parsing, periods and gaps, web build and real-platform smoke tests are required; report actual results, untested accessibility, native platform and operational work honestly. **Risks/open decisions:** metadata changes, stale snapshots, data quality, chart accessibility, legal review, deployment and automation remain open; consult the decision log before expanding coverage.
