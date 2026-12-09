import React from "react";
import { Dimensions, Image, StyleSheet, Text, View } from "react-native";
import { Circle, Polyline, Svg } from "react-native-svg";

import { shadow } from "../constants/theme";
import type { Property } from "../types";

// The bundled image is stitched from OSM tiles at zoom 5, x=21..24, y=12..15.
const ZOOM = 5;
const MIN_X = 21;
const MIN_Y = 12;
const TILE = 256;
const IMAGE_SIZE = 1024;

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

function toPixel(latitude: number, longitude: number) {
  const n = Math.pow(2, ZOOM);
  const x = ((longitude + 180) / 360) * n * TILE - MIN_X * TILE;
  const latRad = (latitude * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * TILE -
    MIN_Y * TILE;
  return { x, y };
}

function insideIndia(lat: number, lng: number) {
  let inside = false;
  for (let i = 0, j = INDIA_OUTLINE.length - 1; i < INDIA_OUTLINE.length; j = i++) {
    const [yi, xi] = INDIA_OUTLINE[i];
    const [yj, xj] = INDIA_OUTLINE[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// Deterministic seeded scatter so pins stay put across re-renders.
function makeDemoPins(count: number) {
  let seed = 20261209;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const pins: { latitude: number; longitude: number }[] = [];
  let attempts = 0;
  while (pins.length < count && attempts < 2000) {
    attempts += 1;
    const latitude = 8 + random() * 27;
    const longitude = 68 + random() * 29;
    if (insideIndia(latitude, longitude)) pins.push({ latitude, longitude });
  }
  return pins;
}

const DEMO_PINS = makeDemoPins(36);

const screen = Dimensions.get("window");
const displaySize = Math.max(screen.width, screen.height);
const offsetX = (screen.width - displaySize) / 2;
const scale = displaySize / IMAGE_SIZE;

const PRICE_LABELS = [
  { index: 0, text: "₹2 Cr / Acre" },
  { index: 4, text: "₹16,071 / Sq Yd" },
  { index: 9, text: "₹60,001 / Sq Yd" },
  { index: 14, text: "₹1.8 Cr / Acre" },
  { index: 20, text: "₹85 L" },
];

export function CustomExploreMap({
  properties,
  selectedId: _selectedId,
  onSelect: _onSelect,
}: {
  properties: Property[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        source={require("../../assets/india-satellite.jpg")}
        style={[
          styles.mapImage,
          { width: displaySize, height: displaySize, left: offsetX, top: 0 },
        ]}
        resizeMode="cover"
      />
      <Svg
        viewBox={`0 0 ${IMAGE_SIZE} ${IMAGE_SIZE}`}
        style={[
          styles.svg,
          { width: displaySize, height: displaySize, left: offsetX, top: 0 },
        ]}
      >
        {properties.map((property) =>
          property.boundary.length >= 2 ? (
            <Polyline
              key={`boundary-${property.id}`}
              points={[...property.boundary, property.boundary[0]]
                .map((point) => {
                  const p = toPixel(point.latitude, point.longitude);
                  return `${p.x},${p.y}`;
                })
                .join(" ")}
              fill="none"
              stroke="#173A5E"
              strokeWidth={5}
              strokeDasharray="12 9"
            />
          ) : null
        )}
        {DEMO_PINS.map((pin, index) => {
          const p = toPixel(pin.latitude, pin.longitude);
          return (
            <Circle
              key={`demo-${index}`}
              cx={p.x}
              cy={p.y}
              r={13}
              fill="#E5484D"
              stroke="#FFFFFF"
              strokeWidth={4}
            />
          );
        })}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {PRICE_LABELS.map((label) => {
          const pin = DEMO_PINS[label.index];
          if (!pin) return null;
          const p = toPixel(pin.latitude, pin.longitude);
          return (
            <View
              key={label.text}
              style={[
                styles.priceChip,
                { left: offsetX + p.x * scale + 14, top: p.y * scale - 14 },
              ]}
            >
              <Text style={styles.priceText}>{label.text}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapImage: {
    position: "absolute",
  },
  svg: {
    position: "absolute",
  },
  priceChip: {
    position: "absolute",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    ...shadow.soft,
  },
  priceText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#173A5E",
  },
});
