import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const stagingUrl = 'https://abs-explorer-staging.ckwyil.workers.dev/';
const accessOrigin = 'https://frosty-frog-a0aa.cloudflareaccess.com';

export function isStagingAccessRedirect(status, location) {
  if (![302, 303, 307, 308].includes(status) || !location) return false;
  try {
    const { origin, pathname, username, password } = new URL(location);
    return (
      !username &&
      !password &&
      origin === accessOrigin &&
      pathname.startsWith('/cdn-cgi/access/login/')
    );
  } catch {
    return false;
  }
}

async function requireAccess(pathname) {
  const response = await fetch(new URL(pathname, stagingUrl), {
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });
  await response.body?.cancel();
  if (!isStagingAccessRedirect(response.status, response.headers.get('location'))) {
    throw new Error(
      `Staging did not return the expected Access redirect (HTTP ${response.status}).`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await requireAccess('/');
  if (process.argv.includes('--check-assets')) {
    const bundle = readdirSync('apps/explorer/dist/_expo/static/js/web').find((name) =>
      name.endsWith('.js'),
    );
    if (!bundle) throw new Error('No exported Expo web JavaScript bundle was found.');
    await requireAccess(`/_expo/static/js/web/${encodeURIComponent(bundle)}`);
  }
  console.log('Staging redirects signed-out requests to the expected Access login.');
}
