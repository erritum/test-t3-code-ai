import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

const workflow = parse(readFileSync('.github/workflows/staging-rollback.yml', 'utf8'));
const job = workflow.jobs.rollback;
const deploy = parse(readFileSync('.github/workflows/ci.yml', 'utf8')).jobs.deploy_staging;

it('requires explicit manual confirmation on main and serializes with staging deployment', () => {
  expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
  expect(workflow.on.workflow_dispatch.inputs.confirm.default).toBe(false);
  expect(workflow.permissions).toEqual({ contents: 'read' });
  expect(job.if).toContain("github.ref == 'refs/heads/main'");
  expect(job.if).toContain('inputs.confirm');
  expect(job.if).toContain("vars.STAGING_AUTO_DEPLOY != 'true'");
  expect(job.concurrency).toEqual(deploy.concurrency);
  expect(job.environment).toEqual({ name: 'staging', url: deploy.environment.url });
});

it('uses only the validated version output with the fixed staging Worker', () => {
  const target = job.steps.find(({ id }) => id === 'target');
  const action = job.steps.find(({ id }) => id === 'cloudflare');
  expect(target.env.VERSION_ID).toBe('${{ inputs.version_id }}');
  expect(target.run).toContain('^[a-f0-9]{8}-[a-f0-9]{4}');
  expect(target.run).toContain('node tools/check-staging-access.mjs');
  expect(action.with.command).toBe(
    'rollback ${{ steps.target.outputs.version_id }} --name abs-explorer-staging --yes',
  );
  expect(job.steps.at(-2).run).toBe('node tools/check-staging-access.mjs');
});
