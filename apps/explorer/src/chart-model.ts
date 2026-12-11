import {
  chartSegments,
  periodIndex,
  type Frequency,
  type Observation,
} from '../../../packages/core/src/domain';

export const chartWidth = 800;
export const chartHeight = 270;
export const displayHeight = 260;
export const plotLeft = 58;
export const plotRight = 772;
export const periodLabelY = 255;

export type ChartProps = { observations: Observation[]; frequency: Frequency; unit: string };

/** Describe the same zero-inclusive scale used by chartModel for the visible range. */
export function chartAxisDescription(observations: Observation[]): string {
  return observations.some(({ value }) => value !== null && value < 0)
    ? 'vertical axis includes negative values'
    : 'vertical axis starts at zero';
}

export function chartModel({ observations, frequency, unit }: ChartProps) {
  const values = observations.flatMap(({ value }) => (value === null ? [] : [value]));
  if (!values.length) return null;
  const start = observations[0].period;
  const end = observations.at(-1)!.period;
  const first = periodIndex(start, frequency)!;
  const last = periodIndex(end, frequency)!;
  const span = Math.max(last - first, 1);
  const minimum = Math.min(...values, 0) * 1.05;
  const maximum = Math.max(...values, 1) * 1.05;
  const range = maximum - minimum;
  const y = (value: number) => 230 - ((value - minimum) / range) * 200;
  return {
    start,
    end,
    label: `Line chart. ${start} to ${end}. ${unit}. The full observations are available in the table below.`,
    ticks: [0, 0.5, 1].map((fraction) => {
      const value = minimum + range * fraction;
      return { y: y(value), label: value.toFixed(0) };
    }),
    segments: chartSegments(observations, frequency).map((segment) =>
      segment.map(({ period, value }) => ({
        period,
        x: plotLeft + ((periodIndex(period, frequency)! - first) / span) * (plotRight - plotLeft),
        y: y(value!),
      })),
    ),
  };
}
