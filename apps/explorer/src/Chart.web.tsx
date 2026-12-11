import React from 'react';
import { Text, View } from 'react-native';
import {
  chartHeight,
  chartModel,
  chartWidth,
  displayHeight,
  periodLabelY,
  plotLeft,
  plotRight,
  type ChartProps,
} from './chart-model';
import { colours } from './tokens';

export function Chart(props: ChartProps) {
  const chart = chartModel(props);
  if (!chart) return <Text>No observations in this range.</Text>;

  return (
    <View accessible accessibilityLabel={chart.label}>
      <svg
        aria-hidden="true"
        width="100%"
        height={displayHeight}
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
      >
        {chart.ticks.map(({ y, label }) => (
          <React.Fragment key={y}>
            <line x1={plotLeft} y1={y} x2={plotRight} y2={y} stroke={colours.border} />
            <text x={48} y={y + 4} textAnchor="end" fill={colours.muted} fontSize={12}>
              {label}
            </text>
          </React.Fragment>
        ))}
        {chart.segments.map((segment) =>
          segment.length === 1 ? (
            <circle
              key={segment[0].period}
              cx={segment[0].x}
              cy={segment[0].y}
              r={3}
              fill={colours.primary}
            />
          ) : (
            <polyline
              key={segment[0].period}
              points={segment.map(({ x, y }) => `${x},${y}`).join(' ')}
              fill="none"
              stroke={colours.primary}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          ),
        )}
        <text x={plotLeft} y={periodLabelY} fill={colours.muted} fontSize={12}>
          {chart.start}
        </text>
        <text x={plotRight} y={periodLabelY} textAnchor="end" fill={colours.muted} fontSize={12}>
          {chart.end}
        </text>
      </svg>
    </View>
  );
}
