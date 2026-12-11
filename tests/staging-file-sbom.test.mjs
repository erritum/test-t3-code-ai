import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { fileComponents } from '../tools/staging-file-sbom.mjs';

it('records and hashes the exact relative paths in the static web export', () => {
  const root = mkdtempSync(join(tmpdir(), 'staging-inventory-'));
  try {
    expect(() => fileComponents(root)).toThrow('index.html');
    mkdirSync(join(root, 'bundle'));
    writeFileSync(join(root, 'index.html'), '<html></html>');
    writeFileSync(join(root, 'bundle', 'app.js'), 'test bundle');
    const original = fileComponents(root);
    expect(original.map(({ name }) => name)).toEqual(['bundle/app.js', 'index.html']);
    expect(original[0]).toEqual({
      type: 'file',
      name: 'bundle/app.js',
      hashes: [
        { alg: 'SHA-256', content: createHash('sha256').update('test bundle').digest('hex') },
      ],
    });
    writeFileSync(join(root, 'bundle', 'app.js'), 'changed bundle');
    expect(fileComponents(root)).not.toEqual(original);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('signs the inventory for the archive and requires it before deployment', () => {
  const { jobs } = parse(readFileSync('.github/workflows/ci.yml', 'utf8'));
  const signer = jobs.attest_staging.steps.find(
    ({ name }) => name === 'Sign the exported file inventory',
  );
  expect(signer.with['subject-path']).toMatch(/staging-web\.tar\.gz$/);
  expect(signer.with['sbom-path']).toMatch(/staging-files\.cdx\.json$/);
  const verify = jobs.deploy_staging.steps.find(
    ({ name }) => name === 'Verify artifact provenance and unpack',
  );
  expect(verify.run).toContain('--predicate-type https://cyclonedx.org/bom');
  expect(verify.run).toContain('verificationResult.statement.predicate == $inventory[0]');
  expect(verify.run).toContain('node tools/staging-file-sbom.mjs verify "$inventory"');
});
