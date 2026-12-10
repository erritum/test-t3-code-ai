import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { seriesDefinitions } from '../packages/core/src/catalog';
import { fetchAbsCsv, MAX_RESPONSE_BYTES } from '../tools/abs-fetch';
import { ingestSeries } from '../tools/ingest-series';

const url = 'https://data.api.abs.gov.au/rest/data/example';
const cpi = seriesDefinitions.find((item) => item.id === '1.10001.10.50.Q')!;
const header =
  'DATAFLOW,MEASURE: Measure,INDEX: Index,TSEST: Adjustment Type,REGION: Region,FREQ: Frequency,TIME_PERIOD: Time Period,OBS_VALUE,UNIT_MEASURE: Unit of Measure,OBS_STATUS: Observation Status,DECIMALS: Decimals,OBS_COMMENT: Observation Comment,BASE_PERIOD: Reference Base Period';
const row = (period: string) =>
  `ABS:CPI(2.0.0),1: Index numbers,10001: All groups CPI,10: Original,50: Australia,Q: Quarterly,${period},3.7,IN: Index Numbers,,,,25: Sep 2025 = 100.0`;
const csv = (...periods: string[]) => [header, ...periods.map(row)].join('\n');
const mockFetch = (response: Response) => vi.fn(async () => response) as unknown as typeof fetch;

describe('bounded ABS fetch', () => {
  it('rejects non-ABS URLs before making any request', async () => {
    const fetcher = vi.fn();
    for (const bad of [
      'http://data.api.abs.gov.au/x',
      'https://data.api.abs.gov.au.example.com/x',
      'https://user@data.api.abs.gov.au/x',
      'https://data.api.abs.gov.au:444/x',
    ]) {
      await expect(fetchAbsCsv(bad, fetcher as unknown as typeof fetch)).rejects.toThrow(
        'Invalid ABS source URL',
      );
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('requests redirects to be rejected and preserves exact response bytes', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response('hello'));
    expect((await fetchAbsCsv(url, fetcher)).toString()).toBe('hello');
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });
  });
  it('rejects redirect and upstream error responses', async () => {
    await expect(
      fetchAbsCsv(
        url,
        mockFetch(
          new Response(null, { status: 302, headers: { Location: 'https://example.com' } }),
        ),
      ),
    ).rejects.toThrow('redirects');
    await expect(fetchAbsCsv(url, mockFetch(new Response(null, { status: 503 })))).rejects.toThrow(
      'HTTP 503',
    );
  });
  it('accepts a response exactly at the byte limit', async () => {
    const bytes = await fetchAbsCsv(
      url,
      mockFetch(new Response(new Uint8Array(MAX_RESPONSE_BYTES))),
    );
    expect(bytes.byteLength).toBe(MAX_RESPONSE_BYTES);
  });
  it('cancels a stream after the limit even if Content-Length lies', async () => {
    const cancel = vi.fn();
    let n = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (n++ === 0) controller.enqueue(new Uint8Array(MAX_RESPONSE_BYTES));
        else controller.enqueue(new Uint8Array(1));
      },
      cancel,
    });
    const response = new Response(stream, { headers: { 'Content-Length': '1' } });
    await expect(fetchAbsCsv(url, mockFetch(response))).rejects.toThrow('10 MB');
    expect(cancel).toHaveBeenCalled();
  });
});

describe('safe publication', () => {
  it('keeps the last snapshot after oversized, malformed or missing-period loads', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-ingest-'));
    const path = join(folder, 'cpi.json');
    try {
      const first = await ingestSeries(
        cpi,
        folder,
        mockFetch(new Response(csv('2024-Q1', '2024-Q2', '2024-Q3'))),
      );
      const saved = readFileSync(path, 'utf8');
      expect(first.observations).toHaveLength(3);
      await expect(
        ingestSeries(cpi, folder, mockFetch(new Response(new Uint8Array(MAX_RESPONSE_BYTES + 1)))),
      ).rejects.toThrow('10 MB');
      expect(readFileSync(path, 'utf8')).toBe(saved);
      await expect(
        ingestSeries(cpi, folder, mockFetch(new Response('malformed'))),
      ).rejects.toThrow();
      expect(readFileSync(path, 'utf8')).toBe(saved);
      const timedOut = vi.fn<typeof fetch>(async () => {
        throw new DOMException('Timed out', 'TimeoutError');
      });
      await expect(ingestSeries(cpi, folder, timedOut)).rejects.toThrow('Timed out');
      expect(readFileSync(path, 'utf8')).toBe(saved);
      await expect(
        ingestSeries(cpi, folder, mockFetch(new Response(csv('2024-Q1', '2024-Q3', '2024-Q4')))),
      ).rejects.toThrow('Coverage dropped');
      expect(readFileSync(path, 'utf8')).toBe(saved);
      expect(existsSync(`${path}.lock`)).toBe(false);
      expect(readdirSync(folder).filter((file) => file.endsWith('.new'))).toEqual([]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('preserves a pre-existing temporary file and unrelated data', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-ingest-'));
    try {
      const unrelated = join(folder, 'cpi.json.new');
      writeFileSync(unrelated, 'do not overwrite');
      await ingestSeries(cpi, folder, mockFetch(new Response(csv('2024-Q1'))));
      expect(readFileSync(unrelated, 'utf8')).toBe('do not overwrite');
      expect(readdirSync(folder).filter((name) => name.endsWith('.new'))).toEqual(['cpi.json.new']);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('publishes a non-CPI series with its own key and unit', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-ingest-'));
    try {
      const definition = seriesDefinitions.find((item) => item.id === 'unemployment-rate')!;
      const header =
        'DATAFLOW,MEASURE: Measure,SEX: Sex,AGE: Age,TSEST: Adjustment Type,REGION: Region,FREQ: Frequency,TIME_PERIOD: Time Period,OBS_VALUE,UNIT_MEASURE: Unit of Measure,UNIT_MULT: Unit of Multiplier,OBS_STATUS: Observation Status,OBS_COMMENT: Observation Comment,DECIMALS: Decimals';
      const row =
        'ABS:LF(1.0.0),M13: Unemployment rate,3: Persons,1599: Total (age),20: Seasonally Adjusted,AUS: Australia,M: Monthly,2024-01,4.08967041,PCT: Percent,0: Units,,,1: One';
      const result = await ingestSeries(
        definition,
        folder,
        mockFetch(new Response(`${header}\n${row}`)),
      );
      expect(result.observations[0]).toMatchObject({
        period: '2024-01',
        value: 4.08967041,
        attributes: { UNIT_MEASURE: 'PCT: Percent' },
      });
      expect(existsSync(join(folder, 'unemployment-rate.json'))).toBe(true);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('does not replace a corrupted or mismatched previous snapshot', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-ingest-'));
    const path = join(folder, 'cpi.json');
    try {
      const valid = await ingestSeries(cpi, folder, mockFetch(new Response(csv('2024-Q1'))));
      const missingValue = JSON.stringify({ ...valid, observations: [{ period: '2024-Q1' }] });
      const wrongValue = JSON.stringify({
        ...valid,
        observations: [{ ...valid.observations[0], value: 999 }],
      });
      for (const previous of [
        'not json',
        JSON.stringify({ ...valid, dataflow: 'ABS:OTHER(1.0.0)' }),
        JSON.stringify({ ...valid, observations: [] }),
        missingValue,
        wrongValue,
      ]) {
        writeFileSync(path, previous);
        await expect(
          ingestSeries(cpi, folder, mockFetch(new Response(csv('2024-Q1')))),
        ).rejects.toThrow();
        expect(readFileSync(path, 'utf8')).toBe(previous);
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('does not alter a lock held by another refresh', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-ingest-'));
    try {
      const lock = join(folder, 'cpi.json.lock');
      writeFileSync(lock, 'another run');
      await expect(ingestSeries(cpi, folder, mockFetch(new Response('')))).rejects.toMatchObject({
        code: 'EEXIST',
      });
      expect(readFileSync(lock, 'utf8')).toBe('another run');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
  it('rejects unsafe series identifiers without writing outside the destination', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'abs-ingest-'));
    try {
      await expect(
        ingestSeries({ ...cpi, id: '../outside' }, folder, mockFetch(new Response(''))),
      ).rejects.toThrow('series ID');
      await expect(
        ingestSeries({ ...cpi, seriesKey: '../outside' }, folder, mockFetch(new Response(''))),
      ).rejects.toThrow('series key');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
