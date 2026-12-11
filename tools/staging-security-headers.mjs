import { readFileSync } from 'node:fs';

export function configuredAssetHeaders() {
  const [rule, ...lines] = readFileSync('apps/explorer/public/_headers', 'utf8')
    .trimEnd()
    .split(/\r?\n/);
  if (rule !== '/*') throw new Error('Expected a single all-assets header policy.');
  return Object.fromEntries(
    lines.map((line) => {
      const index = line.indexOf(':');
      if (index < 1 || !line.startsWith('  ')) throw new Error('Invalid asset header rule.');
      return [line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim()];
    }),
  );
}

export function unexpectedHeaders(actual) {
  return Object.entries(configuredAssetHeaders())
    .filter(([name, expected]) => actual[name]?.trim() !== expected)
    .map(([name]) => name);
}
