import { createHash } from 'node:crypto';
import { open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseCpi } from './parse-cpi';
import type { Snapshot } from '../packages/core/src/domain';

const url = 'https://data.api.abs.gov.au/rest/data/ABS,CPI,2.0.0/1.10001.10.50.Q?dimensionAtObservation=AllDimensions';
const destination = resolve('apps/explorer/data/cpi.json');
const lockPath = `${destination}.lock`;
const temporary = `${destination}.new`;

async function main(): Promise<void> {
  // Exclusive file prevents overlapping local refreshes; a crash may require manual lock removal.
  const lock = await open(lockPath, 'wx');
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.sdmx.data+csv;version=1.0.0;labels=both', 'User-Agent': 'ABS-Statistics-Explorer/0.1' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`ABS returned HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 10_000_000) throw new Error('Source response exceeds the 10 MB safety limit');
    const snapshot = parseCpi(bytes.toString('utf8'), {
      retrievedAt: new Date().toISOString(),
      requestUrl: url,
      checksum: createHash('sha256').update(bytes).digest('hex'),
    });
    let previous: Snapshot | undefined;
    try {
      previous = JSON.parse(await readFile(destination, 'utf8')) as Snapshot;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (previous && (snapshot.observations.length < previous.observations.length ||
        snapshot.observations[0].period > previous.observations[0].period ||
        snapshot.observations.at(-1)!.period < previous.observations.at(-1)!.period)) {
      throw new Error('Coverage dropped compared with the last snapshot; review the source before replacing it');
    }
    await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
    await rename(temporary, destination);
    console.log(JSON.stringify({ status: 'success', dataflow: snapshot.dataflow, request: url, retrievedAt: snapshot.retrievedAt, count: snapshot.observations.length, checksum: snapshot.checksum }));
  } finally {
    await lock.close();
    await unlink(lockPath);
    await unlink(temporary).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; });
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({ status: 'failed', message: error instanceof Error ? error.message : 'Unknown error', request: url }));
  process.exitCode = 1;
});
