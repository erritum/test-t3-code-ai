import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractBundleComponents } from './staging-bundle-components.mjs';

export function fileComponents(root) {
  if (!lstatSync(root).isDirectory()) throw new Error('Expected a real export directory.');
  const components = [];
  function visit(directory, prefix) {
    const entries = readdirSync(directory, { withFileTypes: true });
    for (const entry of entries) {
      const diskPath = join(directory, entry.name);
      const name = `${prefix}${entry.name}`;
      if (entry.isDirectory()) {
        visit(diskPath, `${name}/`);
      } else if (entry.isFile()) {
        const digest = createHash('sha256').update(readFileSync(diskPath)).digest('hex');
        components.push({ type: 'file', name, hashes: [{ alg: 'SHA-256', content: digest }] });
      } else {
        throw new Error('Unexpected non-file entry in the web export.');
      }
    }
  }
  visit(root, '');
  components.sort((a, b) => (a.name < b.name ? -1 : Number(a.name > b.name)));
  if (!components.some(({ name }) => name === 'index.html')) {
    throw new Error('The web export does not contain index.html.');
  }
  return components;
}

function shippableFiles(root) {
  const components = fileComponents(root);
  if (components.some(({ name }) => name.endsWith('.map'))) {
    throw new Error('Source maps must not be shipped in the staging archive.');
  }
  return components;
}

export function verifyFileInventory(root, inventory) {
  const components = shippableFiles(root);
  if (
    inventory.bomFormat !== 'CycloneDX' ||
    !inventory.components.some(({ type }) => type === 'library') ||
    JSON.stringify(inventory.components.filter(({ type }) => type === 'file')) !==
      JSON.stringify(components)
  ) {
    throw new Error('The extracted files do not match the signed inventory.');
  }
  return components.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, path] = process.argv.slice(2);
  const root = 'apps/explorer/dist';
  if (mode === 'generate') {
    const libraries = extractBundleComponents(root, process.cwd());
    const components = shippableFiles(root);
    console.log(
      JSON.stringify(
        {
          bomFormat: 'CycloneDX',
          specVersion: '1.6',
          serialNumber: `urn:uuid:${randomUUID()}`,
          version: 1,
          metadata: {
            component: { type: 'application', name: 'ABS Statistics Explorer web export' },
          },
          components: [...components, ...libraries],
        },
        null,
        2,
      ),
    );
  } else if (mode === 'verify' && path) {
    const inventory = JSON.parse(readFileSync(path, 'utf8'));
    const count = verifyFileInventory(root, inventory);
    console.log(`Verified ${count} exported files against the inventory.`);
  } else {
    throw new Error('Expected generate or verify <inventory>.');
  }
}
