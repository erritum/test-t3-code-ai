import type { SeriesDefinition } from '../../../packages/core/src/catalog';

export const catalogueSortOptions = [
  { value: 'name-asc', label: 'Name A–Z' },
  { value: 'name-desc', label: 'Name Z–A' },
  { value: 'release-newest', label: 'Newest ABS release first' },
  { value: 'release-oldest', label: 'Oldest ABS release first' },
] as const;

export type CatalogueSort = (typeof catalogueSortOptions)[number]['value'];
export const cataloguePageSize = 6;

const names = new Intl.Collator('en-AU');
function compareName(a: SeriesDefinition, b: SeriesDefinition) {
  return names.compare(a.title, b.title) || (a.id < b.id ? -1 : Number(a.id > b.id));
}

export function catalogueResults(
  definitions: readonly SeriesDefinition[],
  query: string,
  sort: CatalogueSort,
  ranks: Readonly<Record<string, number>>,
  requestedPage: number,
) {
  const term = query.trim().toLowerCase();
  const results = definitions.filter((item) =>
    `${item.title} ${item.subtitle} ${item.topic} ${item.keywords} ${item.frequency} ${item.unit}`
      .toLowerCase()
      .includes(term),
  );
  const rank = (id: string) => {
    if (!Object.hasOwn(ranks, id)) return undefined;
    const value = ranks[id];
    return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  };
  results.sort((a, b) => {
    if (sort === 'name-asc') return compareName(a, b);
    if (sort === 'name-desc') return compareName(b, a);
    const aRank = rank(a.id);
    const bRank = rank(b.id);
    if (aRank === undefined) return bRank === undefined ? compareName(a, b) : 1;
    if (bRank === undefined) return -1;
    return (sort === 'release-oldest' ? bRank - aRank : aRank - bRank) || compareName(a, b);
  });
  const pageCount = Math.ceil(results.length / cataloguePageSize);
  const page = Math.min(Math.max(1, requestedPage), Math.max(1, pageCount));
  const offset = (page - 1) * cataloguePageSize;
  return {
    items: results.slice(offset, offset + cataloguePageSize),
    total: results.length,
    page,
    pageCount,
    offset,
  };
}
