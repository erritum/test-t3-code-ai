import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { drillStatus } from '../tools/staging-scheduled-alert-drill.mjs';

it('fires only during the chosen UTC slot, allowing delay without overlapping the next slot', () => {
  const slot = '2026-12-12T01:23:00Z';
  expect(drillStatus(slot, Date.parse('2026-12-12T01:22:59Z'))).toBe('outside-window');
  expect(drillStatus(slot, Date.parse(slot))).toBe('armed');
  expect(drillStatus(slot, Date.parse('2026-12-12T02:02:59Z'))).toBe('armed');
  expect(drillStatus(slot, Date.parse('2026-12-12T02:03:00Z'))).toBe('outside-window');
  expect(drillStatus(slot, Date.parse('2026-12-12T02:23:00Z'))).toBe('outside-window');
  expect(drillStatus('2026-02-30T01:23:00Z')).toBe('invalid');
  expect(drillStatus('2026-12-12T01:24:00Z')).toBe('invalid');
});

it('runs only as an armed first-attempt schedule on trusted main and uses no staging secrets', () => {
  const workflow = parse(
    readFileSync('.github/workflows/staging-scheduled-alert-drill.yml', 'utf8'),
  );
  const job = workflow.jobs.drill;
  expect(workflow.on).toEqual({ schedule: [{ cron: '23 * * * *' }] });
  expect(workflow.permissions).toEqual({ contents: 'read' });
  expect(job).not.toHaveProperty('environment');
  expect(job.if).toContain("github.ref == 'refs/heads/main'");
  expect(job.if).toContain("github.run_attempt == '1'");
  expect(job.if).toContain("vars.STAGING_ALERT_DRILL_AT != ''");
  expect(JSON.stringify(job)).not.toContain('secrets.');
});
