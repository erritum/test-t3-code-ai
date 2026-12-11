import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { expiryStatus } from './check-credential-expiry.mjs';

const api = 'https://api.cloudflare.com/client/v4';
const account = /^[a-f0-9]{32}$/;
const active = 'Active; expiry outside rotation window';

function timestamp(value) {
  if (typeof value !== 'string') return NaN;
  const date = value.slice(0, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}T/.test(value) ||
    !/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
    expiryStatus(date, 0) === 'Invalid expiry metadata'
  )
    return NaN;
  return Date.parse(value);
}

export function tokenStatus(data, now = Date.now()) {
  if (data?.success !== true || !data.result) return 'Provider verification failed';
  if (data.result.status !== 'active') return 'Token not active';
  if (data.result.not_before != null) {
    const begins = timestamp(data.result.not_before);
    if (!Number.isFinite(begins) || begins > now) return 'Token start date not verified';
  }
  if (data.result.expires_on == null) return 'Active; no finite expiry returned';
  const expires = timestamp(data.result.expires_on);
  if (!Number.isFinite(expires)) return 'Active; invalid expiry returned';
  if (expires <= now) return 'Expiry reached';
  const status = expiryStatus(new Date(expires).toISOString().slice(0, 10), now);
  return status === 'Outside rotation window' ? active : status;
}

export async function verifyDeploymentToken(env, request = fetch, now = Date.now()) {
  const token = env.CLOUDFLARE_API_TOKEN;
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account.test(accountId ?? '') || accountId.length !== 32) {
    return 'Missing or invalid staging configuration';
  }
  const accountPath = `/accounts/${accountId}/tokens/verify`;
  const userPath = '/user/tokens/verify';
  const paths = token.startsWith('cfat_')
    ? [accountPath]
    : token.startsWith('cfut_')
      ? [userPath]
      : [accountPath, userPath];
  try {
    for (const path of paths) {
      const response = await request(`${api}${path}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) return tokenStatus(await response.json(), now);
      if (![400, 401, 403, 404].includes(response.status)) break;
    }
  } catch {
    // Error objects and API responses may include sensitive request metadata.
  }
  return 'Provider verification unavailable';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const status = await verifyDeploymentToken(process.env);
  const note = `Cloudflare staging deployment credential: ${status}.`;
  console.log(note);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${note}\n`);
  if (status !== active) process.exitCode = 1;
}
