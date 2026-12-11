import React, { useState } from 'react';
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
  const [width, setWidth] = useState(0);
  const chart = chartModel(props);
  if (!chart) return <Text>No observations in this range.</Text>;

  const scale = Math.min(width / chartWidth, displayHeight / chartHeight);
  const fontSize = Math.max(9, 12 * scale);
  const stroke = Math.max(1.5, 3 * scale);
  const dot = Math.max(3, 6 * scale);

  return (
    <View
      accessible
      accessibilityLabel={chart.label}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      style={{ height: displayHeight, alignItems: 'center', justifyContent: 'center' }}
    >
      {scale > 0 && (
        <View
          importantForAccessibility="no-hide-descendants"
          style={{ width: chartWidth * scale, height: chartHeight * scale }}
        >
          {chart.ticks.map(({ y, label }) => (
            <React.Fragment key={y}>
              <View
                style={{
                  position: 'absolute',
                  left: plotLeft * scale,
                  top: y * scale,
                  width: (plotRight - plotLeft) * scale,
                  height: 1,
                  backgroundColor: colours.border,
                }}
              />
              <Text
                numberOfLines={1}
                style={{
                  position: 'absolute',
                  left: 0,
                  width: 52 * scale,
                  top: y * scale - fontSize / 2,
                  textAlign: 'right',
                  color: colours.muted,
                  fontSize,
                }}
              >
                {label}
              </Text>
            </React.Fragment>
          ))}
          {chart.segments.flatMap((segment) =>
            segment.map((point, index) => {
              const previous = segment[index - 1];
              if (!previous) {
                return segment.length === 1 ? (
                  <View
                    key={point.period}
                    style={{
                      position: 'absolute',
                      left: point.x * scale - dot / 2,
                      top: point.y * scale - dot / 2,
                      width: dot,
                      height: dot,
                      borderRadius: dot / 2,
                      backgroundColor: colours.primary,
                    }}
                  />
                ) : null;
              }
              const length = Math.hypot(point.x - previous.x, point.y - previous.y) * scale;
              const angle = Math.atan2(point.y - previous.y, point.x - previous.x);
              return (
                <View
                  key={point.period}
                  style={{
                    position: 'absolute',
                    left: ((point.x + previous.x) / 2) * scale - (length + stroke) / 2,
                    top: ((point.y + previous.y) / 2) * scale - stroke / 2,
                    width: length + stroke,
                    height: stroke,
                    borderRadius: stroke / 2,
                    backgroundColor: colours.primary,
                    transform: [{ rotate: `${angle}rad` }],
                  }}
                />
              );
            }),
          )}
          <View
            style={{
              position: 'absolute',
              left: plotLeft * scale,
              right: (chartWidth - plotRight) * scale,
              top: periodLabelY * scale - fontSize,
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ color: colours.muted, fontSize }}>{chart.start}</Text>
            <Text style={{ color: colours.muted, fontSize }}>{chart.end}</Text>
          </View>
        </View>
      )}
    </View>
  );
}
