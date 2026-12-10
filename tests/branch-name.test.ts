import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const script = resolve('tools/validate-branch-name.mjs');

function check(name: string) {
  return spawnSync(process.execPath, [script], {
    env: { ...process.env, BRANCH_NAME: name },
    encoding: 'utf8',
  });
}

describe('branch naming policy', () => {
  it.each([
    'feat/add-filter',
    'feat/42-add-filter',
    'chore/update-pnpm',
    'bug/fix-year-selection',
    'bug/3',
  ])('accepts %s', (name) => {
    expect(check(name).status).toBe(0);
  });

  it.each([
    '',
    'main',
    'feature/add-filter',
    'fix/bug',
    'Feat/add-filter',
    'feat/Uppercase',
    'feat/',
    'feat/-start',
    'feat/end-',
    'feat/two--hyphens',
    'feat/nested/name',
    'feat/a_b',
    'feat/issue.3',
    'feat/a\nmain',
    'feat/a\n',
    'feat/$(whoami)',
  ])('rejects %j', (name) => {
    const result = check(name);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Invalid branch name');
  });
});
