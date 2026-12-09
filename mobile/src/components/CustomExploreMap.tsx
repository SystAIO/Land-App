import React from "react";
import { Dimensions, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Circle, Polyline, Svg, Text as SvgText } from "react-native-svg";

import { shadow } from "../constants/theme";
import type { Property } from "../types";
import { formatShortPrice } from "../utils/format";

type MapMode = "india" | "region";

const CONFIG = {
  india: {
    zoom: 5,
    minX: 21,
    minY: 12,
    width: 1024,
    height: 1024,
    source: require("../../assets/india-satellite.jpg"),
  },
  region: {
    zoom: 12,
    minX: 2886,
    minY: 1831,
    width: 1536,
    height: 1024,
    source: require("../../assets/pune-satellite.jpg"),
  },
} as const;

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

function makeScatter(count: number, mode: MapMode) {
  let seed = 20261209;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const pins: { latitude: number; longitude: number }[] = [];
  let attempts = 0;
  while (pins.length < count && attempts < 3000) {
    attempts += 1;
    const latitude = mode === "india" ? 8 + random() * 27 : 18.43 + random() * 0.26;
    const longitude = mode === "india" ? 68 + random() * 29 : 73.74 + random() * 0.34;
    if (mode === "region" || insideIndia(latitude, longitude)) {
      pins.push({ latitude, longitude });
    }
  }
  return pins;
}

const INDIA_PINS = makeScatter(36, "india");
const REGION_PINS = makeScatter(20, "region");
const PRICE_LABELS = [
  { index: 0, text: "₹2 Cr / Acre" },
  { index: 4, text: "₹16,071 / Sq Yd" },
  { index: 9, text: "₹60,001 / Sq Yd" },
  { index: 14, text: "₹1.8 Cr / Acre" },
  { index: 20, text: "₹85 L" },
];

function toPixel(lat: number, lng: number, mode: MapMode) {
  const c = CONFIG[mode];
  const n = Math.pow(2, c.zoom);
  const x = ((lng + 180) / 360) * n * 256 - c.minX * 256;
  const latRad = (lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * 256 -
    c.minY * 256;
  return { x, y };
}

const screen = Dimensions.get("window");

export function CustomExploreMap({
  properties,
  mode = "india",
  onOpenProperty,
}: {
  properties: Property[];
  mode?: MapMode;
  onOpenProperty?: (id: string) => void;
}) {
  const c = CONFIG[mode];
  const fit = Math.max(screen.width / c.width, screen.height / c.height);
  const displayWidth = c.width * fit;
  const displayHeight = c.height * fit;
  const offsetX = (screen.width - displayWidth) / 2;
  const offsetY = (screen.height - displayHeight) / 2;
  const scatter = mode === "india" ? INDIA_PINS : REGION_PINS;

  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        source={c.source}
        style={[
          styles.mapImage,
          { width: displayWidth, height: displayHeight, left: offsetX, top: offsetY },
        ]}
        resizeMode="cover"
      />
      <Svg
        viewBox={`0 0 ${c.width} ${c.height}`}
        style={[
          styles.svg,
          { width: displayWidth, height: displayHeight, left: offsetX, top: offsetY },
        ]}
      >
        {mode === "region"
          ? properties.map((property) =>
              property.boundary.length >= 2 ? (
                <Polyline
                  key={`boundary-${property.id}`}
                  points={[...property.boundary, property.boundary[0]]
                    .map((point) => {
                      const p = toPixel(point.latitude, point.longitude, mode);
                      return `${p.x},${p.y}`;
                    })
                    .join(" ")}
                  fill="none"
                  stroke="#173A5E"
                  strokeWidth={4}
                  strokeDasharray="10 8"
                />
              ) : null
            )
          : null}
        {scatter.map((pin, index) => {
          const p = toPixel(pin.latitude, pin.longitude, mode);
          return (
            <Circle
              key={`demo-${index}`}
              cx={p.x}
              cy={p.y}
              r={mode === "india" ? 12 : 7}
              fill={mode === "india" ? "#E5484D" : "#F6A623"}
              stroke="#FFFFFF"
              strokeWidth={mode === "india" ? 4 : 2}
            />
          );
        })}
      </Svg>

      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {mode === "india"
          ? PRICE_LABELS.map((label) => {
              const pin = INDIA_PINS[label.index];
              if (!pin) return null;
              const p = toPixel(pin.latitude, pin.longitude, mode);
              return (
                <View
                  key={label.text}
                  style={[
                    styles.priceChip,
                    {
                      left: offsetX + p.x * fit + 14,
                      top: offsetY + p.y * fit - 14,
                    },
                  ]}
                >
                  <Text style={styles.priceText}>{label.text}</Text>
                </View>
              );
            })
          : properties.map((property, index) => {
              const p = toPixel(property.latitude, property.longitude, mode);
              return (
                <Pressable
                  key={`real-${property.id}`}
                  onPress={() => onOpenProperty?.(property.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${property.title}`}
                  style={[
                    styles.realPin,
                    {
                      left: offsetX + p.x * fit,
                      top: offsetY + p.y * fit + (index % 2) * 14,
                    },
                  ]}
                >
                  <Svg width={150} height={58} viewBox="-75 -29 150 58">
                    <SvgText
                      y={-18}
                      textAnchor="middle"
                      fill="#173A5E"
                      fontSize={19}
                      fontWeight="900"
                    >
                      {formatShortPrice(property.price)}
                    </SvgText>
                    <Circle r={12} fill="#E5484D" stroke="#FFFFFF" strokeWidth={4} />
                  </Svg>
                </Pressable>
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
  realPin: {
    position: "absolute",
    width: 150,
    height: 58,
    marginLeft: -75,
    marginTop: -29,
    alignItems: "center",
    justifyContent: "center",
  },
});
