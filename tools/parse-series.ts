import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { periodIndex, type Observation, type Snapshot } from '../packages/core/src/domain';
import type { SeriesDefinition } from '../packages/core/src/catalog';

/** Parse one pinned SDMX-CSV selection. Reject schema drift rather than discarding fields. */
export function parseSeries(
  csv: string,
  definition: SeriesDefinition,
  provenance: Pick<Snapshot, 'retrievedAt' | 'requestUrl' | 'checksum'>,
): Snapshot {
  const rows: unknown = parse(csv, {
    bom: true,
    columns: (headers: string[]) => {
      const names = headers.map((header) => header.split(':')[0].trim());
      if (new Set(names).size !== names.length || names.join(',') !== definition.columns.join(','))
        throw new Error(`Unexpected CSV columns: ${names.join(',')}`);
      return names;
    },
    skip_empty_lines: true,
  });
  const parsed = z.array(z.record(z.string(), z.string())).min(1).parse(rows);
  const dimensions: Record<string, string> = {};
  const observations: Observation[] = [];
  const periods = new Set<string>();
  const dimensionNames = Object.keys(definition.dimensions);
  for (const row of parsed) {
    if (
      row.DATAFLOW !== definition.dataflow ||
      !row.UNIT_MEASURE.startsWith(`${definition.unitCode}: `)
    )
      throw new Error('Unexpected dataflow or unit');
    if (row.UNIT_MULT && !row.UNIT_MULT.startsWith(definition.unitCode === 'AUD' ? '6: ' : '0: '))
      throw new Error('Unexpected multiplier');
    for (const [name, code] of Object.entries(definition.dimensions)) {
      if (
        !row[name].startsWith(`${code}: `) ||
        (dimensions[name] && dimensions[name] !== row[name])
      )
        throw new Error(`Unexpected or inconsistent dimension ${name}`);
      dimensions[name] = row[name];
    }
    if (periodIndex(row.TIME_PERIOD, definition.frequency) === null || periods.has(row.TIME_PERIOD))
      throw new Error(`Invalid or duplicate period: ${row.TIME_PERIOD}`);
    periods.add(row.TIME_PERIOD);
    const value = row.OBS_VALUE === '' ? null : Number(row.OBS_VALUE);
    // The optional fractional group starts with a dot, so its digits cannot overlap the integer.
    // eslint-disable-next-line security/detect-unsafe-regex
    const validNumericText = /^-?\d+(?:\.\d+)?$/.test(row.OBS_VALUE);
    if (
      value !== null &&
      (!Number.isFinite(value) || (value < 0 && !definition.allowNegative) || !validNumericText)
    )
      throw new Error(`Invalid value at ${row.TIME_PERIOD}`);
    const attributeNames = definition.columns.filter(
      (key) =>
        ![
          'DATAFLOW',
          ...dimensionNames,
          'TIME_PERIOD',
          'OBS_VALUE',
          'OBS_STATUS',
          'OBS_COMMENT',
        ].includes(key),
    );
    observations.push({
      period: row.TIME_PERIOD,
      value,
      valueText: row.OBS_VALUE,
      status: row.OBS_STATUS,
      comment: row.OBS_COMMENT,
      attributes: Object.fromEntries(attributeNames.map((key) => [key, row[key]])),
    });
  }
  observations.sort((a, b) => a.period.localeCompare(b.period));
  return {
    dataflow: definition.dataflow,
    seriesKey: definition.seriesKey,
    ...provenance,
    dimensions,
    observations,
  };
}
