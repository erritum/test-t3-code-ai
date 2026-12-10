import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

// Scan tracked and non-ignored untracked files, including dotfiles and tracked files
// that match .gitignore. Prefix paths so a filename cannot become a CLI option.
const require = createRequire(import.meta.url);
const secretlintPackage = require.resolve('secretlint/package.json');
const secretlint = resolve(dirname(secretlintPackage), 'bin/secretlint.js');
try {
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter((file) => file && existsSync(file))
    .map((file) => `./${file}`);
  if (!files.length) throw new Error('No files to scan.');
  let detected = false;
  for (let start = 0; start < files.length; start += 40) {
    const result = spawnSync(
      process.execPath,
      [secretlint, '--no-glob', '--no-gitignore', '--no-color', ...files.slice(start, start + 40)],
      { encoding: 'utf8' },
    );
    if (result.error || result.status === null || result.status > 1)
      throw new Error('Secret scanner could not complete.');
    if (result.status === 1) detected = true;
  }
  if (detected) {
    // Never print scanner output in public CI; inspect masked results locally.
    console.error(
      'Secret scan found potential credentials. Inspect masked Secretlint results locally; do not share secrets in PRs or logs.',
    );
    process.exitCode = 1;
  } else {
    console.log('Secret scan completed with no findings.');
  }
} catch {
  console.error('Secret scan could not complete; check Git and Secretlint locally.');
  process.exitCode = 2;
}
