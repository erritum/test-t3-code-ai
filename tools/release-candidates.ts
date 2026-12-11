import { seriesDefinitions, type SeriesDefinition } from '../packages/core/src/catalog';

// A maintainer reviews each mapping against the published ABS definition before
// adding it here. The release page alone cannot identify one unambiguous SDMX key.
const labour = seriesDefinitions.find((item) => item.id === 'unemployment-rate');
if (!labour) throw new Error('The reviewed labour series template is unavailable');

export const releaseCandidates: SeriesDefinition[] = [
  {
    ...labour,
    id: 'unemployment-rate-looking-for-full-time-work',
    seriesKey: 'M14.3.1599.20.AUS.M',
    dimensions: { ...labour.dimensions, MEASURE: 'M14' },
    title: 'Unemployment rate: looking for full-time work',
    keywords: 'unemployment unemployed full-time work labour labor percent',
    explanation:
      'The unemployment rate for people looking for full-time work. Seasonal adjustment reduces recurring seasonal effects.',
  },
];
