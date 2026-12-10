import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { quarterIndex, type Observation, type Snapshot } from '../packages/core/src/domain';

const expected = [
  'DATAFLOW',
  'MEASURE',
  'INDEX',
  'TSEST',
  'REGION',
  'FREQ',
  'TIME_PERIOD',
  'OBS_VALUE',
  'UNIT_MEASURE',
  'OBS_STATUS',
  'DECIMALS',
  'OBS_COMMENT',
  'BASE_PERIOD',
];
const rowSchema = z.record(z.string(), z.string());

export function parseCpi(
  csv: string,
  provenance: Pick<Snapshot, 'retrievedAt' | 'requestUrl' | 'checksum'>,
): Snapshot {
  const rows: unknown = parse(csv, {
    bom: true,
    columns: (headers: string[]) => {
      const names = headers.map((header) => header.split(':')[0].trim());
      if (new Set(names).size !== names.length || names.join(',') !== expected.join(',')) {
        throw new Error(`Unexpected CPI CSV columns: ${names.join(',')}`);
      }
      return names;
    },
    skip_empty_lines: true,
  });
  const parsed = z.array(rowSchema).min(1).parse(rows);
  const dimensions: Record<string, string> = {};
  const observations: Observation[] = [];
  const periods = new Set<string>();
  for (const row of parsed) {
    if (
      row.DATAFLOW !== 'ABS:CPI(2.0.0)' ||
      !row.MEASURE.startsWith('1: ') ||
      !row.INDEX.startsWith('10001: ') ||
      !row.TSEST.startsWith('10: ') ||
      !row.REGION.startsWith('50: ') ||
      !row.FREQ.startsWith('Q: ') ||
      !row.UNIT_MEASURE.startsWith('IN: ')
    ) {
      throw new Error('Unexpected dataflow, dimension or unit in source row');
    }
    if (quarterIndex(row.TIME_PERIOD) === null || periods.has(row.TIME_PERIOD)) {
      throw new Error(`Invalid or duplicate period: ${row.TIME_PERIOD}`);
    }
    periods.add(row.TIME_PERIOD);
    const value = row.OBS_VALUE === '' ? null : Number(row.OBS_VALUE);
    // The optional fractional group starts with a dot, so its digits cannot overlap the integer.
    // eslint-disable-next-line security/detect-unsafe-regex
    const validNumericText = /^\d+(?:\.\d+)?$/.test(row.OBS_VALUE);
    if (value !== null && (!Number.isFinite(value) || value < 0 || !validNumericText)) {
      throw new Error(`Invalid CPI value at ${row.TIME_PERIOD}`);
    }
    for (const name of ['MEASURE', 'INDEX', 'TSEST', 'REGION', 'FREQ']) {
      if (dimensions[name] && dimensions[name] !== row[name])
        throw new Error(`Inconsistent ${name}`);
      dimensions[name] = row[name];
    }
    observations.push({
      period: row.TIME_PERIOD,
      value,
      valueText: row.OBS_VALUE,
      status: row.OBS_STATUS,
      comment: row.OBS_COMMENT,
      attributes: Object.fromEntries(
        ['UNIT_MEASURE', 'DECIMALS', 'BASE_PERIOD'].map((key) => [key, row[key]]),
      ),
    });
  }
  observations.sort((a, b) => a.period.localeCompare(b.period));
  return {
    dataflow: 'ABS:CPI(2.0.0)',
    seriesKey: '1.10001.10.50.Q',
    ...provenance,
    dimensions,
    observations,
  };
}
