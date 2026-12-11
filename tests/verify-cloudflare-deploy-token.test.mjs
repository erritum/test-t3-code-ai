import { expect, it } from 'vitest';
import { tokenStatus, verifyDeploymentToken } from '../tools/verify-cloudflare-deploy-token.mjs';

const now = Date.parse('2026-12-11T00:00:00Z');
const result = (values) => ({ success: true, result: { status: 'active', ...values } });

it('distinguishes missing expiry, invalid metadata, expired and healthy credentials', () => {
  expect(tokenStatus(result({}), now)).toBe('Active; no finite expiry returned');
  expect(tokenStatus(result({ expires_on: '2026-02-30T00:00:00Z' }), now)).toBe(
    'Active; invalid expiry returned',
  );
  expect(tokenStatus(result({ expires_on: '2026-12-10T12:00:00Z' }), now)).toBe('Expiry reached');
  expect(tokenStatus(result({ expires_on: '2026-12-25T15:00:00Z' }), now)).toBe(
    'Rotation due within 14 days',
  );
  expect(tokenStatus(result({ expires_on: '2027-01-01T00:00:00Z' }), now)).toBe(
    'Active; expiry outside rotation window',
  );
  expect(tokenStatus(result({ not_before: '2027-01-01T00:00:00Z' }), now)).toBe(
    'Token start date not verified',
  );
  expect(tokenStatus(result({ status: 'disabled' }), now)).toBe('Token not active');
});

it('uses only read-only Cloudflare verification endpoints and does not follow redirects', async () => {
  const id = 'a'.repeat(32);
  const seen = [];
  const status = await verifyDeploymentToken(
    { CLOUDFLARE_ACCOUNT_ID: id, CLOUDFLARE_API_TOKEN: 'test-only-legacy-value' },
    async (url, options) => {
      seen.push(url);
      expect(options.method).toBe('GET');
      expect(options.redirect).toBe('error');
      return seen.length === 1 ? new Response('', { status: 403 }) : Response.json(result({}));
    },
    now,
  );
  expect(seen).toEqual([
    `https://api.cloudflare.com/client/v4/accounts/${id}/tokens/verify`,
    'https://api.cloudflare.com/client/v4/user/tokens/verify',
  ]);
  expect(status).toBe('Active; no finite expiry returned');
});

it('does not leak a string from a network error', async () => {
  const status = await verifyDeploymentToken(
    { CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'test-value' },
    async () => {
      throw new Error('sensitive failure text');
    },
    now,
  );
  expect(status).toBe('Provider verification unavailable');
});
