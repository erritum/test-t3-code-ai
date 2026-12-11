import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Fixed line boundaries and disjoint delimiters bound backtracking; no input is interpolated.
const pin =
  // eslint-disable-next-line security/detect-unsafe-regex
  /^([ \t]*(?:- )?uses: )([A-Za-z0-9][\w-]*\/[A-Za-z0-9][\w.-]*)(\/[\w./-]+)?@([a-f0-9]{40})( +# )(v\d+\.\d+\.\d+)([ \t]*\r?)$/gm;
const releaseVersion = /^v(\d+)\.(\d+)\.(\d+)$/;
const sha = /^[a-f0-9]{40}$/;

export function selectRelease(releases, current) {
  const [, major, minor, patch] = releaseVersion.exec(current) ?? [];
  const newer = releases.flatMap(({ tag_name: tag, draft, prerelease }) => {
    const match = typeof tag === 'string' ? releaseVersion.exec(tag) : null;
    if (draft || prerelease || !match || match[1] !== major) return [];
    const candidate = { tag, minor: Number(match[2]), patch: Number(match[3]) };
    return candidate.minor > Number(minor) ||
      (candidate.minor === Number(minor) && candidate.patch > Number(patch))
      ? [candidate]
      : [];
  });
  newer.sort((a, b) => b.minor - a.minor || b.patch - a.patch);
  return newer[0]?.tag;
}

export async function refreshWorkflow(text, resolvePin) {
  let result = '';
  let offset = 0;
  for (const match of text.matchAll(pin)) {
    const [original, prefix, repo, subpath, currentSha, separator, current, tail] = match;
    const next = await resolvePin(repo, current);
    result += text.slice(offset, match.index);
    if (next && sha.test(next.sha) && next.sha !== currentSha) {
      result += `${prefix}${repo}${subpath ?? ''}@${next.sha}${separator}${next.tag}${tail}`;
    } else {
      result += original;
    }
    offset = match.index + original.length;
  }
  return result + text.slice(offset);
}

async function github(path) {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(`https://api.github.com/${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`GitHub API returned ${response.status} for ${path}.`);
  return response.json();
}

async function commitForTag(repo, tag) {
  let { object } = await github(`repos/${repo}/git/ref/tags/${tag}`);
  // Annotated tags can point at another tag; bound resolution and fail closed.
  for (let depth = 0; depth < 5 && object?.type === 'tag' && sha.test(object.sha); depth++) {
    ({ object } = await github(`repos/${repo}/git/tags/${object.sha}`));
  }
  if (object?.type !== 'commit' || !sha.test(object.sha)) {
    throw new Error(`Cannot resolve ${repo} ${tag} to a commit.`);
  }
  return object.sha;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const releases = new Map();
  const commits = new Map();
  const files = readdirSync('.github/workflows', { withFileTypes: true });
  const updates = new Map();
  for (const file of files) {
    if (!file.isFile() || !/^[a-zA-Z0-9_-]+\.ya?ml$/.test(file.name)) continue;
    const path = join('.github/workflows', file.name);
    const original = readFileSync(path, 'utf8');
    const updated = await refreshWorkflow(original, async (repo, current) => {
      if (!releases.has(repo))
        releases.set(repo, await github(`repos/${repo}/releases?per_page=30`));
      const tag = selectRelease(releases.get(repo), current);
      if (!tag) return;
      const key = `${repo}@${tag}`;
      if (!commits.has(key)) commits.set(key, await commitForTag(repo, tag));
      return { tag, sha: commits.get(key) };
    });
    if (updated !== original) updates.set(path, updated);
  }
  for (const [path, updated] of updates) {
    console.log(`Same-major Action pin updates available: ${path}`);
    if (!process.argv.includes('--check')) writeFileSync(path, updated);
  }
  if (!updates.size) console.log('No eligible same-major Action pin updates found.');
}
