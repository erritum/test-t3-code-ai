# test-t3-code-ai

Test repository for T3 Code.

## ABS Statistics Explorer

An independent, bounded prototype using the official Australian Bureau of Statistics (ABS) Data API. It is not affiliated with or endorsed by the ABS. The [design documents](docs/design/00-design-doc.md) describe the larger target and current implementation decisions.

### Run locally

Requires Node.js 22+ and pnpm 10.34.9 (or use `npx pnpm@10.34.9` in place of `pnpm`).

```sh
pnpm install --frozen-lockfile
pnpm web               # Expo development server and web app
pnpm android           # Expo Go / Android emulator
pnpm ios               # Expo Go / iOS simulator (macOS required)
pnpm ingest            # refresh local snapshot from ABS; then restart/rebuild app
pnpm typecheck
pnpm lint
pnpm test
pnpm build             # static web export in apps/explorer/dist
```

The committed snapshots cover five series: quarterly all-groups CPI; monthly seasonally adjusted unemployment rate, labour force participation rate and employment-to-population ratio; and quarterly seasonally adjusted chain-volume GDP. All are for Australia. Search, detail, a line chart, custom month/quarter range, table, and web CSV download and share URL work for each series. Rate values are displayed to one decimal place; CSV retains the source precision. The snapshot is available offline but is not refreshed on the device; its retrieval time is displayed. The chart and table show the returned range, not a verified start of all historical records. ABS may revise data and the beta API may be stale. Data, source codes, flags and reference base come from the ABS; the API request and retrieval timestamp are recorded in the snapshot. Source: [ABS CPI](https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia); [ABS copyright and attribution](https://www.abs.gov.au/website-privacy-copyright-and-disclaimer#copyright-and-creative-commons). API-specific redistribution and attribution need review before public launch.

`pnpm ingest` refreshes all snapshots sequentially; use `pnpm ingest unemployment-rate` (or another ID from `packages/core/src/catalog.ts`) to refresh one. Each pinned, bounded fetch validates CSV and protects its last good snapshot against failed loads and coverage drops. Earlier successful series remain updated if a later one fails. It records request, timestamp, count and SHA-256, and uses a per-series local lock. If interrupted, remove the corresponding `apps/explorer/data/*.json.lock` only after confirming no refresh is running. It has no scheduler, alerting, database or production API. The current scope does not implement full metadata discovery, comparison/indexing, native sharing/CSV, saved charts, or production operational safeguards. Accessibility and device verification remain incomplete. See [decisions and blockers](docs/design/open-questions.md).

The optional web smoke script `node tests/web.e2e.mjs` expects the development server on port 8081 and Chrome on Windows (or set `CHROME_PATH`).

