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
  {
    id: 'balance-on-goods',
    dataflow: 'ABS:ITGS(1.2.0)',
    seriesKey: 'M1.170.20.AUS.M',
    dimensions: { MEASURE: 'M1', DATA_ITEM: '170', TSEST: '20', REGION: 'AUS', FREQ: 'M' },
    columns: [
      'DATAFLOW',
      'MEASURE',
      'DATA_ITEM',
      'TSEST',
      'REGION',
      'FREQ',
      'TIME_PERIOD',
      'OBS_VALUE',
      'UNIT_MEASURE',
      'UNIT_MULT',
      'OBS_STATUS',
      'OBS_COMMENT',
    ],
    unitCode: 'AUD',
    frequency: 'monthly',
    allowNegative: true,
    title: 'Balance on goods',
    subtitle: 'Australia · Current prices · Seasonally adjusted',
    topic: 'ECONOMY',
    unit: 'million Australian dollars',
    decimals: 0,
    keywords: 'international trade goods balance surplus deficit exports imports',
    explanation:
      'The balance on goods is the value of goods exported minus the value imported. A negative value indicates a deficit. Figures are seasonally adjusted and expressed in current prices.',
    sourcePage:
      'https://www.abs.gov.au/statistics/economy/international-trade/international-trade-goods',
  },
];
