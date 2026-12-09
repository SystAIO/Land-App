import React from "react";
import { Animated, StyleSheet, View } from "react-native";
import { Circle, Polygon, Svg, Text as SvgText } from "react-native-svg";

/** Coarse outline of India — enough to read as the country at intro scale. */
const INDIA_OUTLINE: [number, number][] = [
  [35.6, 74.5], [35.6, 78.5], [33.0, 79.5], [32.5, 80.5], [30.5, 80.0],
  [29.0, 81.5], [28.5, 83.5], [28.0, 86.0], [27.5, 88.5], [27.0, 91.0],
  [28.0, 94.0], [27.5, 96.5], [26.0, 97.0], [25.0, 95.0], [24.0, 92.5],
  [23.5, 90.0], [22.0, 89.0], [21.0, 88.5], [20.0, 87.0], [19.0, 85.0],
  [18.0, 83.0], [16.0, 81.0], [14.0, 80.0], [12.0, 79.5], [10.0, 78.5],
  [8.1, 77.5], [9.5, 76.0], [11.0, 75.5], [13.0, 74.5], [15.0, 73.5],
  [17.0, 73.0], [19.0, 72.5], [21.0, 71.0], [22.5, 70.0], [23.5, 68.5],
  [24.5, 69.5], [25.5, 71.5], [27.0, 73.0], [28.5, 74.0], [30.0, 74.5],
  [32.0, 74.5], [34.0, 74.0],
];

const PINS: [number, number][] = [
  [28.61, 77.21], [26.91, 75.79], [26.85, 80.95], [25.59, 85.14],
  [25.24, 86.98], [22.57, 88.36], [21.15, 79.09], [23.26, 77.40],
  [19.08, 72.88], [18.52, 73.86], [23.02, 72.57], [17.39, 78.49],
  [13.08, 80.27], [12.97, 77.59], [9.93, 76.27], [26.14, 91.74],
];

const toX = (lng: number) => ((lng - 67) / 31) * 1000;
const toY = (lat: number) => ((36.5 - lat) / 29) * 1000;

export function IndiaIntroMap({ opacity }: { opacity: Animated.Value }) {
  const outline = INDIA_OUTLINE.map(([lat, lng]) => `${toX(lng)},${toY(lat)}`).join(" ");

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      <View style={styles.backdrop} />
      <Svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet" style={StyleSheet.absoluteFill}>
        <Polygon points={outline} fill="#173A5E" stroke="#F6C46A" strokeWidth={4} />
        {PINS.map(([lat, lng], index) => (
          <Circle
            key={`pin-${index}`}
            cx={toX(lng)}
            cy={toY(lat)}
            r={13}
            fill="#E5484D"
            stroke="#FFFFFF"
            strokeWidth={4}
          />
        ))}
        <SvgText
          x={500}
          y={930}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={44}
          fontWeight="900"
          letterSpacing={8}
        >
          INDIA
        </SvgText>
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#0A1B2E",
  },
});
