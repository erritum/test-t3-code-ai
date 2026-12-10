import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const eslint = resolve(dirname(require.resolve('eslint/package.json')), 'bin/eslint.js');
const prettier = resolve(dirname(require.resolve('prettier/package.json')), 'bin/prettier.cjs');
const configUrl = pathToFileURL(resolve('eslint.config.mjs')).href;

describe('coding standards', () => {
  it('fails formatting checks for bad code and accepts corrected code', () => {
    const check = (input: string) =>
      spawnSync(process.execPath, [prettier, '--check', '--stdin-filepath', 'example.ts'], {
        input,
        encoding: 'utf8',
      });
    expect(check('const value=1\n').status).toBe(1);
    expect(check('const value = 1;\n').status).toBe(0);
  });

  it('rejects floating promises and accepts an explicitly handled promise', () => {
    const dir = mkdtempSync(join(tmpdir(), 'abs-style-'));
    try {
      writeFileSync(
        join(dir, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: { strict: true, module: 'ESNext', target: 'ES2022' },
          include: ['*.ts'],
        }),
      );
      writeFileSync(
        join(dir, 'eslint.config.mjs'),
        `import config from ${JSON.stringify(configUrl)};\nexport default [...config, {files: ['**/*.ts'], languageOptions: {parserOptions: {project: './tsconfig.json', tsconfigRootDir: ${JSON.stringify(dir)}}}}];\n`,
      );
      const source = join(dir, 'sample.ts');
      writeFileSync(source, 'Promise.resolve(1);\n');
      const bad = spawnSync(process.execPath, [eslint, source], { cwd: dir, encoding: 'utf8' });
      expect(bad.status).toBe(1);
      expect(bad.stdout).toContain('@typescript-eslint/no-floating-promises');
      writeFileSync(
        source,
        'async function check() { return true; }\nif (check()) { console.log("yes"); }\n',
      );
      const misuse = spawnSync(process.execPath, [eslint, source], { cwd: dir, encoding: 'utf8' });
      expect(misuse.status).toBe(1);
      expect(misuse.stdout).toContain('@typescript-eslint/no-misused-promises');
      writeFileSync(source, 'Promise.resolve(1).catch(() => undefined);\n');
      const good = spawnSync(process.execPath, [eslint, source], { cwd: dir, encoding: 'utf8' });
      expect(good.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
