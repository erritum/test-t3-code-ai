import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const expoRequire = createRequire(resolve('apps/explorer/package.json'));
const expoPackage = expoRequire.resolve('expo/package.json');
const fingerprintPackage = createRequire(expoPackage).resolve('@expo/fingerprint/package.json');
const fingerprintRequire = createRequire(fingerprintPackage);
const minimatch = fingerprintRequire('minimatch') as {
  Minimatch: new (
    pattern: string,
    options: { dot: boolean },
  ) => { match: (path: string) => boolean };
};
const version = fingerprintRequire('minimatch/package.json') as { version: string };

describe('Expo fingerprint security override', () => {
  it('uses the scoped patched minimatch version', () => {
    expect(version.version).toBe('11.0.12');
    const workspace = parse(readFileSync('pnpm-workspace.yaml', 'utf8')) as {
      overrides?: Record<string, string>;
    };
    expect(workspace.overrides).toEqual({ '@expo/fingerprint@0.22.0>minimatch': '11.0.12' });
  });
  it('preserves the matcher API and ignore-pattern semantics used by fingerprint', () => {
    const { isIgnoredPath } = fingerprintRequire(
      join(dirname(fingerprintPackage), 'build/utils/Path.js'),
    ) as {
      isIgnoredPath: (path: string, patterns: string[]) => boolean;
    };
    expect(isIgnoredPath('src/.cache/file.txt', ['**/.cache/**'])).toBe(true);
    expect(isIgnoredPath('src/index.ts', ['**/.cache/**'])).toBe(false);
    expect(isIgnoredPath('src/keep.ts', ['src/**', '!src/keep.ts'])).toBe(false);
    expect(new minimatch.Minimatch('**/*.ts', { dot: true }).match('src/.hidden/test.ts')).toBe(
      true,
    );
  });
});
