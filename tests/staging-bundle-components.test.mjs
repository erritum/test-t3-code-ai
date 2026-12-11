import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { extractBundleComponents, packageLocation } from '../tools/staging-bundle-components.mjs';

it('recognizes hashed pnpm store paths without guessing versions from their folder names', () => {
  expect(
    packageLocation('/node_modules/.pnpm/@scope+library_0123/node_modules/@scope/library/index.js'),
  ).toEqual({
    store: '@scope+library_0123',
    name: '@scope/library',
  });
  expect(packageLocation('/apps/explorer/src/App.tsx')).toBeNull();
  expect(() => packageLocation('/node_modules/unsupported/package.js')).toThrow('Cannot attribute');
});

it('extracts actual package versions and strips maps only when they match the bundle', () => {
  const workspace = mkdtempSync(join(tmpdir(), 'stage-bundle-'));
  try {
    const root = join(workspace, 'dist');
    const bundleDirectory = join(root, '_expo', 'static', 'js', 'web');
    const packageDirectory = join(
      workspace,
      'node_modules',
      '.pnpm',
      '@scope+library_0123',
      'node_modules',
      '@scope',
      'library',
    );
    mkdirSync(bundleDirectory, { recursive: true });
    mkdirSync(packageDirectory, { recursive: true });
    writeFileSync(
      join(packageDirectory, 'package.json'),
      JSON.stringify({ name: '@scope/library', version: '3.2.1' }),
    );
    const debugId = '68147dd8-d42a-4847-96d7-7427b1952e17';
    const bundlePath = join(bundleDirectory, 'app.js');
    const mapPath = `${bundlePath}.map`;
    const map = {
      version: 3,
      debugId,
      sections: [
        {
          map: {
            version: 3,
            sources: [
              '/node_modules/.pnpm/@scope+library_0123/node_modules/@scope/library/index.js',
            ],
          },
        },
      ],
    };
    writeFileSync(mapPath, JSON.stringify(map));
    writeFileSync(bundlePath, 'not the matched bundle');
    expect(() => extractBundleComponents(root, workspace)).toThrow('does not match');
    expect(existsSync(mapPath)).toBe(true);
    writeFileSync(
      bundlePath,
      `moduleCode();\n//# sourceMappingURL=/_expo/static/js/web/app.js.map\n//# debugId=${debugId}\n`,
    );
    expect(extractBundleComponents(root, workspace)).toEqual([
      {
        type: 'library',
        group: '@scope',
        name: 'library',
        version: '3.2.1',
        purl: 'pkg:npm/%40scope/library@3.2.1',
      },
    ]);
    expect(existsSync(mapPath)).toBe(false);
    expect(readFileSync(bundlePath, 'utf8')).toBe(`moduleCode();\n//# debugId=${debugId}\n`);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});
