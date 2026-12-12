import { describe, expect, it } from 'vitest';
import { cataloguePageSize, catalogueResults } from '../apps/explorer/src/catalogue-results';
import { seriesDefinitions } from '../packages/core/src/catalog';

const fixture = seriesDefinitions[0];
const item = (id: string, title: string, keywords = 'economy') => ({
  ...fixture,
  id,
  title,
  subtitle: '',
  keywords,
});
const entries = [
  item('c', 'Charlie'),
  item('u', 'Unmatched'),
  item('a', 'Alpha'),
  item('b', 'Bravo'),
  item('v', 'Invalid'),
];
const ids = (result: ReturnType<typeof catalogueResults>) => result.items.map(({ id }) => id);

describe('catalogue ordering', () => {
  it('sorts by displayed title in either direction without changing the catalogue', () => {
    expect(ids(catalogueResults(entries, '', 'name-asc', {}, 1))).toEqual([
      'a',
      'b',
      'c',
      'v',
      'u',
    ]);
    expect(ids(catalogueResults(entries, '', 'name-desc', {}, 1))).toEqual([
      'u',
      'v',
      'c',
      'b',
      'a',
    ]);
    expect(entries[0].id).toBe('c');
    expect(
      ids(catalogueResults([item('z', 'Same'), item('a', 'Same')], '', 'name-asc', {}, 1)),
    ).toEqual(['a', 'z']);
  });

  it('reverses matched calendar positions but keeps unranked entries last and ties stable', () => {
    const ranks = { a: 25, b: 25, c: 3, v: -1 };
    expect(ids(catalogueResults(entries, '', 'release-newest', ranks, 1))).toEqual([
      'c',
      'a',
      'b',
      'v',
      'u',
    ]);
    expect(ids(catalogueResults(entries, '', 'release-oldest', ranks, 1))).toEqual([
      'a',
      'b',
      'c',
      'v',
      'u',
    ]);
    expect(
      ids(
        catalogueResults(
          [item('constructor', 'First'), item('b', 'Ranked')],
          '',
          'release-newest',
          { b: 0 },
          1,
        ),
      ),
    ).toEqual(['b', 'constructor']);
  });
});

describe('catalogue pages', () => {
  const many = Array.from({ length: 9 }, (_, i) =>
    item(`id-${i}`, `Series ${i}`, i > 0 ? 'group' : 'other'),
  ).reverse();

  it('applies search and ordering before slicing and clamps page boundaries', () => {
    const ranks = Object.fromEntries(many.map(({ id }, index) => [id, index]));
    const first = catalogueResults(many, ' GROUP ', 'release-oldest', ranks, 0);
    const last = catalogueResults(many, ' GROUP ', 'release-oldest', ranks, 99);
    expect(first).toMatchObject({ total: 8, page: 1, pageCount: 2, offset: 0 });
    expect(first.items).toHaveLength(cataloguePageSize);
    expect(last).toMatchObject({ total: 8, page: 2, pageCount: 2, offset: 6 });
    expect([...ids(first), ...ids(last)]).toEqual([
      'id-1',
      'id-2',
      'id-3',
      'id-4',
      'id-5',
      'id-6',
      'id-7',
      'id-8',
    ]);
  });

  it('handles empty searches and exact page-size boundaries', () => {
    expect(catalogueResults(many, 'no matches here', 'name-asc', {}, 2)).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageCount: 0,
      offset: 0,
    });
    expect(catalogueResults(many.slice(0, cataloguePageSize), '', 'name-asc', {}, 2)).toMatchObject(
      { page: 1, pageCount: 1, total: cataloguePageSize },
    );
  });
});
