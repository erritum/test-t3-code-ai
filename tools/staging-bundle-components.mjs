import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const storeFolder = /^[@a-zA-Z0-9][@a-zA-Z0-9+_.-]*$/;
const packagePart = /^[a-z0-9][a-z0-9._-]*$/;
const versionPrefix = /^\d+\.\d+\.\d+/;
const versionCharacters = /^[a-zA-Z0-9.+-]+$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function sourcesFromMap(map) {
  if (map?.version !== 3) throw new Error('Unsupported Metro source map version.');
  if (Array.isArray(map.sources)) return map.sources;
  if (!Array.isArray(map.sections)) throw new Error('Metro source map has no sources.');
  return map.sections.flatMap(({ map: section }) => sourcesFromMap(section));
}

export function packageLocation(source) {
  if (typeof source !== 'string') throw new Error('Invalid Metro source path.');
  const path = source.replaceAll('\\', '/');
  const parts = (path.startsWith('/') ? path.slice(1) : path).split('/');
  const [modules, pm, store, innerModules, first, second] = parts;
  if (
    modules !== 'node_modules' ||
    pm !== '.pnpm' ||
    innerModules !== 'node_modules' ||
    !storeFolder.test(store)
  ) {
    if (parts.includes('node_modules')) {
      throw new Error('Cannot attribute an unexpected dependency source path to a package.');
    }
    return null;
  }
  const scoped = first?.startsWith('@');
  const valid = scoped
    ? packagePart.test(first.slice(1)) && typeof second === 'string' && packagePart.test(second)
    : typeof first === 'string' && packagePart.test(first);
  if (!valid) throw new Error('Invalid dependency package name in Metro source map.');
  return { store, name: scoped ? `${first}/${second}` : first };
}

export function extractBundleComponents(root, workspace) {
  const directory = join(root, '_expo', 'static', 'js', 'web');
  const entries = readdirSync(directory, { withFileTypes: true });
  const bundles = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.js'));
  if (!bundles.length) throw new Error('No Expo web bundles found.');
  const resolved = new Map();
  const components = new Map();
  const outputs = [];

  for (const { name } of bundles) {
    const path = join(directory, name);
    const mapPath = `${path}.map`;
    const map = JSON.parse(readFileSync(mapPath, 'utf8'));
    const bundle = readFileSync(path, 'utf8').trimEnd();
    const suffix = `//# sourceMappingURL=/_expo/static/js/web/${name}.map\n//# debugId=${map.debugId}`;
    if (!uuid.test(map.debugId) || !bundle.endsWith(suffix)) {
      throw new Error('Metro source map does not match the emitted web bundle.');
    }
    for (const source of sourcesFromMap(map)) {
      const entry = packageLocation(source);
      if (!entry) continue;
      const key = `${entry.store}/${entry.name}`;
      if (resolved.has(key)) continue;
      const manifest = JSON.parse(
        readFileSync(
          join(
            workspace,
            'node_modules',
            '.pnpm',
            entry.store,
            'node_modules',
            entry.name,
            'package.json',
          ),
          'utf8',
        ),
      );
      const version = manifest.version;
      if (
        manifest.name !== entry.name ||
        typeof version !== 'string' ||
        !versionPrefix.test(version) ||
        versionCharacters.exec(version)?.[0] !== version
      ) {
        throw new Error('Bundled dependency could not be matched to an installed package version.');
      }
      resolved.set(key, manifest.version);
      const [scope, name] = entry.name.includes('/') ? entry.name.split('/') : ['', entry.name];
      const purl = `pkg:npm/${scope ? `${encodeURIComponent(scope)}/` : ''}${name}@${encodeURIComponent(manifest.version)}`;
      components.set(purl, {
        type: 'library',
        ...(scope ? { group: scope } : {}),
        name,
        version: manifest.version,
        purl,
      });
    }
    // Keep the build debug ID but remove the browser's reference to the private map.
    outputs.push({
      path,
      mapPath,
      text: `${bundle.slice(0, -suffix.length)}//# debugId=${map.debugId}\n`,
    });
  }
  if (!components.size)
    throw new Error('No installed package versions were attributed to the web bundles.');
  for (const { path, mapPath, text } of outputs) {
    writeFileSync(path, text);
    unlinkSync(mapPath);
  }
  return [...components.keys()].sort().map((key) => components.get(key));
}
