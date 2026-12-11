import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { open, readFile, rename, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { periodIndex } from '../packages/core/src/domain';
import { fetchAbsCsv } from './abs-fetch';
import { parseCpi } from './parse-cpi';
import { parseSeries } from './parse-series';
import type { SeriesDefinition } from '../packages/core/src/catalog';
import type { Snapshot } from '../packages/core/src/domain';

/** Ingest a single bounded series; a failed load must not replace last-good data. */
export async function ingestSeries(
  definition: SeriesDefinition,
  directory = resolve('apps/explorer/data'),
  fetchImpl: typeof fetch = fetch,
): Promise<Snapshot> {
  const match = /^ABS:([A-Z_]+)\((\d+\.\d+\.\d+)\)$/.exec(definition.dataflow);
  if (
    !match ||
    definition.seriesKey.length > 256 ||
    !definition.seriesKey.split('.').every((part) => /^[A-Za-z0-9]+$/.test(part))
  ) {
    throw new Error('Invalid configured dataflow or series key');
  }
  const file = definition.id === '1.10001.10.50.Q' ? 'cpi' : definition.id;
  if (!file || !file.split('-').every((part) => /^[a-z0-9]+$/.test(part)))
    throw new Error('Invalid configured series ID');
  const url = `https://data.api.abs.gov.au/rest/data/ABS,${match[1]},${match[2]}/${definition.seriesKey}?dimensionAtObservation=AllDimensions`;
  const destination = resolve(directory, `${file}.json`);
  const lockPath = `${destination}.lock`;
  const temporary = `${destination}.${randomUUID()}.new`;
  const lock = await open(lockPath, 'wx');
  let temporaryOwned = false;
  try {
    const bytes = await fetchAbsCsv(url, fetchImpl);
    const provenance = {
      retrievedAt: new Date().toISOString(),
      requestUrl: url,
      checksum: createHash('sha256').update(bytes).digest('hex'),
    };
    const snapshot =
      file === 'cpi'
        ? parseCpi(bytes.toString('utf8'), provenance)
        : parseSeries(bytes.toString('utf8'), definition, provenance);
    const previousSchema = z.object({
      dataflow: z.string(),
      seriesKey: z.string(),
      retrievedAt: z.string().min(1),
      requestUrl: z.string().min(1),
      checksum: z.string().regex(/^[a-f0-9]{64}$/),
      dimensions: z.record(z.string(), z.string()),
      observations: z
        .array(
          z.object({
            period: z.string(),
            value: z.number().nullable(),
            valueText: z.string(),
            status: z.string(),
            comment: z.string(),
            attributes: z.record(z.string(), z.string()),
          }),
        )
        .min(1),
    });
    let previous: z.infer<typeof previousSchema> | undefined;
    try {
      previous = previousSchema.parse(JSON.parse(await readFile(destination, 'utf8')));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    if (previous) {
      const previousPeriods = new Set(
        previous.observations.map((observation) => observation.period),
      );
      if (
        previous.dataflow !== snapshot.dataflow ||
        previous.seriesKey !== snapshot.seriesKey ||
        previousPeriods.size !== previous.observations.length ||
        previous.observations.some(
          (observation) =>
            periodIndex(observation.period, definition.frequency) === null ||
            (observation.value === null
              ? observation.valueText !== ''
              : observation.valueText === '' ||
                Number(observation.valueText) !== observation.value),
        )
      ) {
        throw new Error(
          'Last snapshot does not match the configured series; review before replacing it',
        );
      }
      const currentPeriods = new Set(
        snapshot.observations.map((observation) => observation.period),
      );
      if (previous.observations.some((observation) => !currentPeriods.has(observation.period))) {
        throw new Error(
          'Coverage dropped compared with the last snapshot; review the source before replacing it',
        );
      }
      // Preserve the existing file and timestamp when the validated content has not changed.
      if (
        previous.checksum === snapshot.checksum &&
        isDeepStrictEqual(previous.dimensions, snapshot.dimensions) &&
        isDeepStrictEqual(previous.observations, snapshot.observations)
      ) {
        return previous;
      }
    }
    const tempFile = await open(temporary, 'wx');
    temporaryOwned = true;
    try {
      await tempFile.writeFile(JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
    } finally {
      await tempFile.close();
    }
    await rename(temporary, destination);
    temporaryOwned = false;
    return snapshot;
  } finally {
    // Keep the lock until this run's own temporary file is removed.
    try {
      if (temporaryOwned)
        await unlink(temporary).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
    } finally {
      await lock.close();
      await unlink(lockPath);
    }
  }
}
