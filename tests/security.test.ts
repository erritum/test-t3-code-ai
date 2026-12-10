import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { csvCell } from '../packages/core/src/domain';

const require = createRequire(import.meta.url);
const secretlint = resolve(
  dirname(require.resolve('secretlint/package.json')),
  'bin/secretlint.js',
);
const eslint = resolve(dirname(require.resolve('eslint/package.json')), 'bin/eslint.js');
const secretScan = resolve('tools/security-secrets.mjs');
const auditGate = resolve('tools/security-audit.mjs');

// Synthetic values are assembled at runtime and are not real credentials.
const fakeToken = () => 'gh' + 'p_' + 'a'.repeat(36);

describe('security gates', () => {
  it('detects a synthetic credential without printing its value', () => {
    const token = fakeToken();
    const result = spawnSync(
      process.execPath,
      [secretlint, '--stdinFileName=synthetic.env', '--no-color'],
      { input: `GITHUB_TOKEN=${token}`, encoding: 'utf8' },
    );
    expect(result.status).toBe(1);
    expect(result.stdout + result.stderr).not.toContain(token);
  });
  it('scans tracked files even when they match .gitignore without exposing findings', () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-security-'));
    try {
      execFileSync('git', ['init', '-q', folder]);
      writeFileSync(join(folder, '.gitignore'), '*.env\n');
      writeFileSync(join(folder, 'synthetic.env'), `GITHUB_TOKEN=${fakeToken()}\n`);
      execFileSync('git', ['-C', folder, 'add', '-f', 'synthetic.env']);
      const result = spawnSync(process.execPath, [secretScan], { cwd: folder, encoding: 'utf8' });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('potential credentials');
      expect(result.stdout + result.stderr).not.toContain(fakeToken());
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('blocks high/critical advisories and fails closed on invalid reports without leaking input', () => {
    const audit = (levels: unknown) =>
      spawnSync(process.execPath, [auditGate, '--evaluate'], {
        input: JSON.stringify(levels),
        encoding: 'utf8',
      });
    const counts = { info: 0, low: 0, moderate: 2, high: 0, critical: 0 };
    expect(audit({ metadata: { vulnerabilities: counts } }).status).toBe(0);
    expect(audit({ metadata: { vulnerabilities: { ...counts, high: 1 } } }).status).toBe(1);
    expect(audit({ metadata: { vulnerabilities: { ...counts, critical: 1 } } }).status).toBe(1);
    const malformed = audit({ error: fakeToken(), metadata: { vulnerabilities: counts } });
    expect(malformed.status).toBe(2);
    expect(malformed.stdout + malformed.stderr).not.toContain(fakeToken());
    expect(audit({ metadata: { vulnerabilities: { ...counts, high: 'unknown' } } }).status).toBe(2);
  });
  it('fails closed when there are no files to scan', () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-security-empty-'));
    try {
      execFileSync('git', ['init', '-q', folder]);
      const result = spawnSync(process.execPath, [secretScan], { cwd: folder, encoding: 'utf8' });
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('could not complete');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('rejects dynamic eval via static analysis', () => {
    const result = spawnSync(
      process.execPath,
      [eslint, '--stdin', '--stdin-filename', 'synthetic-test.js'],
      { input: 'const input = "1"; eval(input);', encoding: 'utf8' },
    );
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('security/detect-eval-with-expression');
  });
  it.each(['=1+1', '+1', '-1', '@formula', '\t=1', '\r=1', ' \n=1'])(
    'neutralises formula-like CSV cell %j',
    (value) => {
      expect(csvCell(value)).toMatch(/^"'/);
    },
  );
});
