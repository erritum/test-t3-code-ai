import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import {
  chartSegments,
  periodIndex,
  type Frequency,
  type Observation,
} from '../../../packages/core/src/domain';
import { colours } from './tokens';

export function Chart({
  observations,
  frequency,
  unit,
}: {
  observations: Observation[];
  frequency: Frequency;
  unit: string;
}) {
  const values = observations.flatMap((item) => (item.value === null ? [] : [item.value]));
  if (!values.length) return <Text>No observations in this range.</Text>;
  const first = periodIndex(observations[0].period, frequency)!;
  const last = periodIndex(observations[observations.length - 1].period, frequency)!;
  const maximum = Math.max(...values, 1) * 1.05;
  const x = (period: string) =>
    58 + ((periodIndex(period, frequency)! - first) / Math.max(last - first, 1)) * 714;
  const y = (value: number) => 230 - (value / maximum) * 200;
  const ticks = [0, 0.5, 1];
  const segments = chartSegments(observations, frequency);
  return (
    <View
      accessible
      accessibilityLabel={`Line chart. ${observations[0].period} to ${observations.at(-1)?.period}. ${unit}. The full observations are available in the table below.`}
    >
      <Svg viewBox="0 0 800 270" width="100%" height={260}>
        {ticks.map((tick) => (
          <React.Fragment key={tick}>
            <Line
              x1="58"
              y1={y(maximum * tick)}
              x2="772"
              y2={y(maximum * tick)}
              stroke={colours.border}
              strokeWidth="1"
            />
            <SvgText
              x="48"
              y={y(maximum * tick) + 4}
              textAnchor="end"
              fill={colours.muted}
              fontSize="12"
            >
              {(maximum * tick).toFixed(0)}
            </SvgText>
          </React.Fragment>
        ))}
        {segments.map((segment) =>
          segment.length === 1 ? (
            <Circle
              key={segment[0].period}
              cx={x(segment[0].period)}
              cy={y(segment[0].value!)}
              r="3"
              fill={colours.primary}
            />
          ) : (
            <Polyline
              key={segment[0].period}
              points={segment.map((item) => `${x(item.period)},${y(item.value!)}`).join(' ')}
              fill="none"
              stroke={colours.primary}
              strokeWidth="3"
              strokeLinejoin="round"
            />
          ),
        )}
        <SvgText x="58" y="255" fill={colours.muted} fontSize="12">
          {observations[0].period}
        </SvgText>
        <SvgText x="772" y="255" textAnchor="end" fill={colours.muted} fontSize="12">
          {observations.at(-1)?.period}
        </SvgText>
      </Svg>
    </View>
  );
}
