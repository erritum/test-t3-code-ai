import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { refreshWorkflow, selectRelease } from '../tools/refresh-action-pins.mjs';

it('selects the numerically newest stable release in the pinned major without downgrading', () => {
  const releases = [
    { tag_name: 'v4.0.1' },
    { tag_name: 'v3.8.0', draft: true },
    { tag_name: 'v3.7.1', prerelease: true },
    { tag_name: 'v3.2.5' },
    { tag_name: 'v3.2.10' },
    { tag_name: 'v3.2.3' },
  ];
  expect(selectRelease(releases, 'v3.2.4')).toBe('v3.2.10');
  expect(selectRelease(releases, 'v3.2.10')).toBeUndefined();
});

it('updates only SHA pins annotated with exact versions, preserving action subpaths and newlines', async () => {
  const old = 'a'.repeat(40);
  const next = 'b'.repeat(40);
  const text = [
    `    - uses: example/action@${old} # v3.2.4`,
    `    - uses: example/action/analyze@${old} # v3.2.4`,
    `    - uses: example/other@${old} # v4`,
    '    - uses: example/other@v4 # v4.0.0',
    '',
  ].join('\r\n');
  const updated = await refreshWorkflow(text, async (repo, current) => {
    expect(repo).toBe('example/action');
    expect(current).toBe('v3.2.4');
    return { tag: 'v3.2.10', sha: next };
  });
  expect(updated).toBe(text.replaceAll(`${old} # v3.2.4`, `${next} # v3.2.10`));
  expect(await refreshWorkflow(text, async () => ({ tag: 'v3.3.0', sha: 'not-a-sha' }))).toBe(text);
});

it('keeps the workflow patch job read-only with no push or PR step', () => {
  const config = parse(readFileSync('.github/workflows/dependency-updates.yml', 'utf8'));
  const job = config.jobs.action_pin_proposals;
  expect(config.permissions).toEqual({ contents: 'read' });
  expect(job).not.toHaveProperty('permissions');
  expect(job.if).toContain("github.ref == 'refs/heads/main'");
  expect(JSON.stringify(job.steps)).not.toMatch(/git push|create-pull-request/);
});
