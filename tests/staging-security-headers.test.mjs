import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { configuredAssetHeaders, unexpectedHeaders } from '../tools/staging-security-headers.mjs';

it('disallows inline scripts, embedding, referrer disclosure and browser permissions', () => {
  const headers = configuredAssetHeaders();
  const directives = Object.fromEntries(
    headers['content-security-policy'].split(';').map((directive) => {
      const [name, ...sources] = directive.trim().split(' ');
      return [name, sources];
    }),
  );
  expect(directives['default-src']).toEqual(["'none'"]);
  expect(directives['script-src']).toEqual(["'self'"]);
  expect(directives['style-src']).toEqual(["'self'", "'unsafe-inline'"]);
  expect(directives['frame-ancestors']).toEqual(["'none'"]);
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['permissions-policy']).toBe('camera=(), geolocation=(), microphone=()');
});

it('detects missing or weakened staging headers without printing response values', () => {
  const expected = configuredAssetHeaders();
  expect(unexpectedHeaders(expected)).toEqual([]);
  const actual = { ...expected };
  delete actual['x-frame-options'];
  expect(unexpectedHeaders({ ...actual, 'referrer-policy': 'unsafe-url' })).toEqual([
    'x-frame-options',
    'referrer-policy',
  ]);
});

it('does not require new security headers before the staging build is deployed and verified', () => {
  const monitor = parse(readFileSync('.github/workflows/staging-monitor.yml', 'utf8'));
  expect(monitor.on.workflow_dispatch.inputs.verify_security_headers.default).toBe(false);
  const step = monitor.jobs.smoke.steps.find(({ run }) => run === 'node tools/staging-smoke.mjs');
  expect(step.env.VERIFY_STAGING_HEADERS).toBe(
    "${{ inputs.verify_security_headers || vars.STAGING_VERIFY_HEADERS == 'true' }}",
  );
});
