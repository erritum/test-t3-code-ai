import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

try {
  // --evaluate accepts an audit JSON fixture for deterministic gate tests.
  const fixture = process.argv[2] === '--evaluate';
  // This fixed command contains no untrusted or interpolated arguments.
  const result = fixture
    ? null
    : spawnSync('pnpm audit --json', {
        encoding: 'utf8',
        shell: true,
        maxBuffer: 16 * 1024 * 1024,
      });
  if (result && (result.error || result.status === null || ![0, 1].includes(result.status)))
    throw new Error('Audit command failed.');
  const report = JSON.parse(fixture ? readFileSync(0, 'utf8') : result.stdout);
  const levels = report?.metadata?.vulnerabilities;
  if (
    report.error ||
    !levels ||
    !['info', 'low', 'moderate', 'high', 'critical'].every(
      (key) => Number.isSafeInteger(levels[key]) && levels[key] >= 0,
    )
  )
    throw new Error('Audit report is incomplete.');
  const count = levels.info + levels.low + levels.moderate + levels.high + levels.critical;
  if (result?.status === 1 && count === 0)
    throw new Error('Audit command failed without findings.');
  console.log(
    `Dependency audit: ${levels.critical} critical, ${levels.high} high, ${levels.moderate} moderate, ${levels.low} low, ${levels.info} informational.`,
  );
  if (levels.high || levels.critical) {
    console.error('Security gate failed: investigate high or critical advisories.');
    process.exitCode = 1;
  }
} catch {
  // No raw registry or PR-controlled output in CI logs.
  console.error('Dependency audit could not complete or returned an invalid report.');
  process.exitCode = 2;
}
