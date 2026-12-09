import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Circle, Polygon, Polyline, Svg, Text as SvgText } from "react-native-svg";

import type { Property } from "../types";
import { formatShortPrice } from "../utils/format";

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

const toX = (lng: number) => ((lng - 67) / 31) * 1000;
const toY = (lat: number) => ((36.5 - lat) / 29) * 1000;
const asPoints = (points: { latitude: number; longitude: number }[]) =>
  points.map((p) => `${toX(p.longitude)},${toY(p.latitude)}`).join(" ");

export function CustomExploreMap({
  properties,
  selectedId,
  onSelect,
}: {
  properties: Property[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const outline = INDIA_OUTLINE.map(([lat, lng]) => `${toX(lng)},${toY(lat)}`).join(" ");

  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
        <Polygon points={outline} fill="#E9F1F3" stroke="#173A5E" strokeWidth={5} />
        {properties.map((property) =>
          property.boundary.length >= 2 ? (
            <Polyline
              key={`line-${property.id}`}
              points={asPoints([...property.boundary, property.boundary[0]])}
              fill="none"
              stroke="#173A5E"
              strokeWidth={5}
              strokeDasharray="12 10"
            />
          ) : null
        )}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {properties.map((property) => {
          const active = property.id === selectedId;
          return (
            <Pressable
              key={`pin-${property.id}`}
              onPress={() => onSelect(property.id)}
              accessibilityRole="button"
              accessibilityLabel={`Show ${property.title}`}
              style={[
                styles.hit,
                {
                  left: `${(toX(property.longitude) / 1000) * 100}%`,
                  top: `${(toY(property.latitude) / 1000) * 100}%`,
                },
              ]}
            >
              <Svg width={150} height={60} viewBox="-75 -30 150 60">
                <Circle r={active ? 22 : 17} fill="#E5484D" stroke="#FFFFFF" strokeWidth={5} />
                <SvgText
                  y={-28}
                  textAnchor="middle"
                  fill="#173A5E"
                  fontSize={18}
                  fontWeight="900"
                >
                  {formatShortPrice(property.price)}
                </SvgText>
              </Svg>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hit: {
    position: "absolute",
    width: 150,
    height: 60,
    marginLeft: -75,
    marginTop: -30,
    alignItems: "center",
    justifyContent: "center",
  },
});
