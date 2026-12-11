import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const workflow = parse(readFileSync('.github/workflows/staging-monitor.yml', 'utf8'));

describe('staging monitoring workflow', () => {
  it('uses read-only GitHub access, trusted main and an opt-in schedule', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' });
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch', 'schedule']);
    expect(workflow.jobs.smoke.if).toContain("github.repository == 'erritum/test-t3-code-ai'");
    expect(workflow.jobs.smoke.if).toContain("github.ref == 'refs/heads/main'");
    expect(workflow.jobs.smoke.if).toContain("vars.STAGING_MONITOR_ENABLED == 'true'");
    expect(workflow.jobs.smoke.environment.name).toBe('staging-monitor');
    expect(JSON.stringify(workflow)).not.toContain('CLOUDFLARE_API_TOKEN');
  });

  it('passes the service credentials only to the browser probe step', () => {
    const credentialSteps = workflow.jobs.smoke.steps.filter((step) =>
      JSON.stringify(step).includes('secrets.'),
    );
    expect(credentialSteps).toHaveLength(1);
    expect(credentialSteps[0].run).toBe('node tools/staging-smoke.mjs');
  });

  it('keeps the intentionally failing notification drill away from staging and secrets', () => {
    const test = workflow.jobs.alert_test;
    expect(test.if).toContain('inputs.test_alert');
    expect(workflow.jobs.smoke.if).toContain('!inputs.test_alert');
    expect(test).not.toHaveProperty('environment');
    expect(JSON.stringify(test)).not.toContain('secrets.');
  });
});
