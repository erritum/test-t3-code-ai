import { describe, expect, it } from 'vitest';
import { chartSegments, csvCell, missingQuarters, observationsCsv, quarterIndex, selectRange, type Observation } from '../packages/core/src/domain';
import { parseCpi } from '../tools/parse-cpi';
import snapshot from '../apps/explorer/data/cpi.json';

const header = 'DATAFLOW,MEASURE: Measure,INDEX: Index,TSEST: Adjustment Type,REGION: Region,FREQ: Frequency,TIME_PERIOD: Time Period,OBS_VALUE,UNIT_MEASURE: Unit of Measure,OBS_STATUS: Observation Status,DECIMALS: Decimals,OBS_COMMENT: Observation Comment,BASE_PERIOD: Reference Base Period';
const row = (period: string, value = '3.7', status = '', comment = '') => `ABS:CPI(2.0.0),1: Index numbers,10001: All groups CPI,10: Original,50: Australia,Q: Quarterly,${period},${value},IN: Index Numbers,${status},,${comment},25: Sep 2025 = 100.0`;
const provenance = { retrievedAt: '2026-12-10T00:00:00Z', requestUrl: 'https://example.com', checksum: 'abc' };
const observation = (period: string, value: number | null = 1, status = ''): Observation => ({ period, value, valueText: String(value ?? ''), status, comment: '', attributes: {} });

describe('quarter and chart semantics', () => {
  it('checks quarter boundaries and orders year transitions', () => {
    expect(quarterIndex('2024-Q4')! + 1).toBe(quarterIndex('2025-Q1'));
    expect(quarterIndex('2025-Q5')).toBeNull();
    expect(quarterIndex('2025-01')).toBeNull();
  });
  it('never connects gaps, nulls or flagged observations', () => {
    const points = [observation('2023-Q4'), observation('2024-Q1'), observation('2024-Q3'), observation('2024-Q4', null), observation('2025-Q1', 4, 'P'), observation('2025-Q2')];
    expect(missingQuarters(points)).toBe(1);
    expect(chartSegments(points).map((part) => part.map((item) => item.period))).toEqual([['2023-Q4', '2024-Q1'], ['2024-Q3'], ['2025-Q2']]);
    expect(selectRange(points, '2024-Q1', '2024-Q3')).toHaveLength(2);
  });
});

describe('bounded CPI ingestion', () => {
  it('sorts, preserves flags and attributes, and is deterministic', () => {
    const csv = [header, row('2023-Q2', '133.7', 'P: Provisional', '"revised, quoted"'), row('2023-Q1', '132.6')].join('\n');
    const parsed = parseCpi(csv, provenance);
    expect(parsed.observations.map((item) => item.period)).toEqual(['2023-Q1', '2023-Q2']);
    expect(parsed.observations[1]).toMatchObject({ value: 133.7, status: 'P: Provisional', comment: 'revised, quoted', attributes: { BASE_PERIOD: '25: Sep 2025 = 100.0' } });
    expect(parseCpi(csv, provenance)).toEqual(parsed);
  });
  it('rejects duplicate periods, unknown columns, nonnumeric values and wrong dimensions', () => {
    expect(() => parseCpi([header, row('2023-Q1'), row('2023-Q1')].join('\n'), provenance)).toThrow(/duplicate/);
    expect(() => parseCpi([header + ',NEW', row('2023-Q1') + ',x'].join('\n'), provenance)).toThrow(/columns/);
    expect(() => parseCpi([header, row('2023-Q1', 'NaN')].join('\n'), provenance)).toThrow(/value/);
    expect(() => parseCpi([header, row('2023-Q1').replace('50: Australia', '51: Other')].join('\n'), provenance)).toThrow(/dimension/);
  });
  it('retains source missing values rather than making them zero', () => {
    expect(parseCpi([header, row('2023-Q1', '')].join('\n'), provenance).observations[0].value).toBeNull();
  });
  it('retains independently sampled source values in the committed snapshot', () => {
    expect(snapshot.observations.find((item) => item.period === '2024-Q1')?.value).toBe(95.41);
    expect(snapshot.observations.find((item) => item.period === '2026-Q3')?.value).toBe(103.64);
    expect(snapshot.observations[0].period).toBe('1948-Q3');
  });
});

describe('CSV export', () => {
  it('quotes source data and neutralises spreadsheet formulas', () => {
    expect(csvCell('=1+1')).toBe('"\'=1+1"');
    expect(csvCell('"quoted", text')).toBe('"""quoted"", text"');
    const result = observationsCsv(snapshot, snapshot.observations.slice(0, 1));
    expect(result).toContain('Australian Bureau of Statistics');
    expect(result).toContain('1948-Q3');
    expect(result).not.toContain('1948-Q4","2.63');
  });
});
