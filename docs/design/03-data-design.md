# ABS Statistics Explorer — Data Design

| | |
|---|---|
| **Document** | Data design |
| **Parent** | [Master design document](./00-design-doc.md) |
| **Status** | Draft |
| **Revision** | 1.0 |
| **Audience** | Data/engineering, product, QA |

## 1. Data goal

Provide a reliable, searchable, normalized catalogue of ABS statistics and observations, with provenance and coverage, so users can plot any catalogued statistic (or several) over its full available history. “Any” is bounded by the ingested and verified catalogue; the design must make that coverage explicit and expandable.

The source of record is the official **ABS Data API** (SDMX 2.1 REST). Do not scrape ABS web pages as the primary production ingestion path. Verify current endpoints, access requirements, limits, and licence/attribution terms at build time.

## 2. Source facts and constraints to verify

The ABS Data API user guide consulted for this design indicates:

- Base URL: `https://data.api.abs.gov.au/rest/`.
- SDMX 2.1 REST; data can be returned as SDMX-ML, SDMX-JSON, or SDMX-CSV.
- Dataflows, data structures (DSDs), codelists, and other metadata are discoverable via the API.
- A data request uses a dataflow identifier/version and a data key (dimension members), with `startPeriod`/`endPeriod` and options such as `dimensionAtObservation`.
- As of the ABS guidance consulted, API keys were removed and the service moved to a register-of-interest model; confirm current access and any registration requirements.
- Gateway limits can include about a 30-second response time and a 10 MB response size; exceeding them can produce 504/500 errors. Use compression and smaller requests.
- Data-key URL paths can be very long; the guide cites a 5,000-character limit. Use wildcards/dimension subsetting rather than enormous keys.
- Full extracts can be requested as CSV with a suitable `Accept` header and `dimensionAtObservation=AllDimensions`; still chunk to respect limits.

Treat these as constraints to re-verify, not permanent guarantees. The ingestion layer must handle 429/504/500, timeouts, malformed payloads, and schema changes.

## 3. Canonical model

Design for long-form observations: one row per series and period. This makes filtering, charting, indexing, exporting, and data-quality checks straightforward.

Core entities:

| Entity | Purpose | Key fields |
|---|---|---|
| `dataflow` | An ABS dataset/collection and its structure | agency, dataflow id, version, title, description, frequency, topics, source URL, status |
| `dimension` | A dimension in the dataflow structure | dataflow id, position, name, concept, codelist/id |
| `codelist_term` | Valid member codes/labels | codelist id, code, name, parent, order |
| `series` | A unique series across dimension members | surrogate id, deterministic key, dataflow id, key JSON, labels, unit, multiplier, status, earliest/latest period, observation count |
| `series_dimension` | Dimension values for a series | series id, dimension id, code, label |
| `observation` | One value for a series/period | series id, period start/end, period type, value, flags/status, source revision, ingested_at |
| `ingest_run` | Provenance for a load | id, dataflow/scope, request hash, start/end, status, rows read/written, error, checksum |
| `search_document`/index fields | Discoverability | title, summary, keywords, dimension labels, facets, dataflow refs |

Rules:

- Preserve source codes and labels; never discard a code silently.
- Store the deterministic series key and a human-readable key JSON. The key should be stable across re-ingestion for the same dataflow/version/structure.
- Store period metadata (start/end/type) rather than assuming a single date format.
- Store value and flags/status separately; do not encode caveats in the numeric value.
- Store source/revision metadata so freshness and changes can be explained.
- Keep raw payloads/checksums (within retention policy) for debugging/audit; do not rely on them for the app.

Indicative integrity constraints:

- Unique `series.key` per applicable source/version scope.
- Unique `(series_id, period_start, period_type)` or equivalent deterministic observation key.
- Foreign keys from observations/series to dataflow/dimension/codelist.
- Check constraints for period ordering, non-negative counts, and value/flag domains where known.
- Indexes for series by dataflow/key, observations by series/period, and search text/facets.

## 4. Ingestion pipeline

### 4.1 Stages

1. **Discover/curate**
   - List dataflows/structures; store metadata and source URLs.
   - Start with a curated set of collections/domains. Do not attempt every ABS table at once.
   - Record why each dataset is included (user value, stability, size, licence).

2. **Fetch metadata**
   - Retrieve dataflow/version and data structure definitions; fetch referenced codelists/concept schemes as needed.
   - Normalize titles, descriptions, dimensions, frequencies, units, and codelists.
   - Detect version changes; update catalogue metadata without destroying observations unless a deliberate version migration is planned.

3. **Fetch observations**
   - Build requests bounded by time and/or dimensions. Use wildcards/member subsets to avoid huge data keys/URLs.
   - For full history, request from the earliest available period (or omit/use API defaults where supported) and chunk as needed.
   - Use compression (`Accept-Encoding`) and the format/headers appropriate to the response (CSV for bulk; SDMX-JSON/ML where convenient).
   - Apply retries with backoff/jitter, rate limiting, and a concurrency limit. Use conditional requests/`UpdatedAfter`/etag-style mechanisms if available to reduce redundant transfers.
   - Record the exact request/parameters and response checksum/status in `ingest_run`.

4. **Parse**
   - Parse SDMX-CSV/JSON/ML with a tested parser; map dimensions, period, value, attributes/flags.
   - Do not hand-roll SDMX without fixtures and a clear library/version strategy. If using a library, pin/version it and test against real samples.
   - Handle missing values, flags, series keys, and period types per the source.

5. **Normalize**
   - Build/upsert series from dimension members and metadata.
   - Convert periods to a canonical representation (start/end/type) using the dataflow's frequency/calendar rules.
   - Preserve unit/multiplier and status/flags; do not silently convert units.
   - Compute/validate series earliest/latest and observation counts.

6. **Validate**
   - Source vs stored row counts for the requested scope (where the source provides a reliable count).
   - Duplicate keys, missing series dimensions, invalid periods, impossible values, and unexpected units.
   - Coverage: expected dimensions/members vs observed; gaps vs structural breaks (do not assume gaps are errors).
   - Quarantine/reject bad records with run details; never silently drop.

7. **Write/publish**
   - Upsert observations in a deterministic order; update series coverage; update search index.
   - Use a transaction/commit boundary appropriate to the scope; if a partial failure occurs, either commit a validated subset with clear status or roll back and keep last-good. Prefer per-dataflow/per-chunk commits with run metadata, not whole-catalogue wipes.
   - Mark the run success/failure; update freshness; notify/alert.

8. **Refresh**
   - Schedule periodic refreshes and manual refresh. Use an overlap lock/queue; do not run concurrent writes for the same series.
   - Re-ingest changed/updated data; preserve history/revisions if the source/versioning supports it. If not, document that the catalogue holds the latest available values.

### 4.2 Chunking and limits

- Chunk by time range when a series/dataflow is large; chunk by dimension members when a data key/URL is too large.
- Prefer server-side filtering and wildcards over enumerating huge member lists.
- Monitor response size/duration; stop/retry with smaller chunks rather than blowing through gateway limits.
- For full-data CSV extracts, still split if the response exceeds limits; verify row counts and that no chunks are duplicated.
- Use backoff for 429/503/504; honor retry-after where provided.
- Keep ingestion concurrency modest; protect the upstream and database.

### 4.3 “Since records began”

- For each series, distinguish the earliest period known to be available from ABS from the earliest period actually ingested; if completeness cannot be established, mark it unknown or partial. Never assume the cache proves when records began or hardcode a global date.
- When plotting one series, start at its earliest available period (subject to any deliberate view range).
- When plotting multiple series with different starts, decide and communicate behavior:
  - Option A: x-axis starts at the earliest selected series; each line begins where that series exists; gaps/unavailable periods are visible.
  - Option B: x-axis starts at the latest common start (overlap only) with a clear note that earlier history exists for some series.
  - Default to A with clear availability labels, unless the user chooses “common range.”
- If the ingestion truncates history for performance/limits, the UI must say “showing [range] of available data” and offer a way to request/expand if supported. Never imply the full record began at the truncation point.
- Revises/breaks: show source flags/status; do not connect across unexplained breaks. If revisions are stored, allow comparison between versions only with clear labelling.

### 4.4 Data quality

- Preserve flags/status and source attributes; map common flags to user-facing explanations, but retain raw codes.
- Detect: duplicates, missing values, non-numeric values where a number is required, period overlaps/gaps, inconsistent units/multipliers within a series, and series with implausible coverage.
- Distinguish structural zero/not applicable from missing/suppressed. Do not treat all blanks as zero.
- Reconciliation reports: source rows, parsed rows, valid rows, quarantined rows, duplicate counts, series counts, period ranges.
- Alert on coverage drops or repeated parse failures. Keep last-good data.

## 5. Storage and performance

- PostgreSQL is the system of record. Use migrations and rollback/backup procedures.
- Store observations compactly (appropriate numeric types; avoid float artifacts where exactness matters; follow source precision).
- Index common query patterns: series by dataflow/key, observations by series/period range, search text, facet columns.
- For chart requests, return only the needed range/series; paginate/limit; avoid `SELECT *` over large tables.
- Consider materialized views/coverage summaries for catalogue/facets; refresh them after ingestion.
- Keep raw/parsed intermediate files within retention/privacy policy; do not expose them publicly.

## 6. Testing data ingestion

- Fixtures: small monthly/quarterly/annual datasets; series with different starts; gaps; flags/suppression; revisions; duplicate rows; malformed payloads; large chunks.
- Tests: parse/normalize; deterministic keys; upsert idempotency; earliest/latest calculation; gap/flag preservation; unit mismatch; source-vs-stored counts; failure keeps last-good; retry/backoff behavior.
- Integration test against a mocked ABS API (and, when appropriate, a read-only live smoke test with a small scope—never a destructive load).
- Reconciliation checks in CI/nightly: expected row counts/coverage for a sample; alert on drift.
- Migration/restore tests.

## 7. Privacy, licensing, and retention

- ABS statistics are aggregate; avoid collecting personal data. If a future source contains confidential/small-cell data, apply the provider's suppression/access rules before storage/display.
- Store only what is needed for the product and audit; define retention for raw payloads/logs.
- Comply with ABS terms/attribution/licence; link to source; do not imply endorsement. Verify current terms before launch and when redistributing data.
- Do not expose internal ingestion logs or raw data publicly unless explicitly permitted.

## 8. Open data questions

1. Which collections/dataflows are in the initial catalogue, and what are their size/refresh characteristics?
2. Does the source provide reliable row counts/coverage metadata for reconciliation?
3. How are revisions/versioning represented, and should the app store historical versions?
4. What are the exact ABS access/registration and licence/attribution requirements?
5. What is the acceptable refresh cadence per collection?
6. What are the limits/behaviors for full extracts and large series today?

## Implementation status — first working increment (2026-12-10)

**Status:** provisional local prototype, not a production or release-approved implementation. **Owner/reviewers:** engineering implementation; product, data, accessibility, security and legal reviewers to be assigned. **Audience:** the discipline(s) named above and contributors evaluating the demo.

The current implementation deliberately narrows the preceding target design: one CPI 2.0.0 quarterly all-groups Australia series, a manually refreshed validated local snapshot and one shared Expo web/native UI. This is not a full metadata-driven catalogue, hosted API, database, scheduler, or evidence of complete ABS historical coverage. The original sections describe the intended architecture and later requirements, not features already delivered. See [the decision log](./open-questions.md) and repository README for the actual implementation, operating commands, tests, limits, and release blockers.

**Alternatives and trade-off:** a database/API/automated worker remains the production direction; the snapshot makes the bounded demo runnable without a paid service, but requires manual refresh, has no server-side query/monitoring or revision history, and can become stale. Direct client calls to ABS were rejected due to availability and platform/network variability. This prototype stores no personal data; no secrets are needed. Treat source strings as untrusted, retain status/notes, do not claim official endorsement, and review API licence/attribution before redistribution.

**Data flow and reliability:** a separate ingestion command requests the pinned official ABS CSV selection, validates rows and coverage, records provenance and replaces the last-good snapshot only after success. A failed refresh leaves it unchanged. Period gaps and null/flagged observations must not be interpolated. Availability before the returned first observation remains unknown. **Rollout/tests:** unit tests for parsing, periods and gaps, web build and real-platform smoke tests are required; report actual results, untested accessibility, native platform and operational work honestly. **Risks/open decisions:** metadata changes, stale snapshots, data quality, chart accessibility, legal review, deployment and automation remain open; consult the decision log before expanding coverage.
