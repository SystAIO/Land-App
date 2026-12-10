import React from "react";
import { Animated, Dimensions, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Circle, Polyline, Svg } from "react-native-svg";

import { formatShortPrice } from "../utils/format";
import type { Property } from "../types";

/**
 * The fixed "Google Earth" India image used for the intro. Coordinates are
 * projected with Web Mercator at zoom 5 (tiles 21..24 / 12..15), which is the
 * projection the bundled satellite image was cropped to.
 */
const IMAGE_SIZE = 1024;
const ZOOM = 5;
const MIN_X = 21;
const MIN_Y = 12;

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
  const x = ((longitude + 180) / 360) * n * 256 - MIN_X * 256;
  const latRad = (latitude * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * 256 -
    MIN_Y * 256;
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

/** Stable decorative pins so the India image always looks populated. */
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

const DEMO_PINS = makeDemoPins(30);
const screen = Dimensions.get("window");
const fit = Math.max(screen.width / IMAGE_SIZE, screen.height / IMAGE_SIZE);
const width = IMAGE_SIZE * fit;
const height = IMAGE_SIZE * fit;
const offsetX = (screen.width - width) / 2;
const offsetY = (screen.height - height) / 2;

type Props = {
  opacity: Animated.Value;
  properties: Property[];
  onOpenProperty?: (id: string) => void;
};

export function IndiaStaticMap({ opacity, properties, onOpenProperty }: Props) {
  const realPins = properties.slice(0, 40);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <Image
        source={require("../../assets/india-satellite.jpg")}
        resizeMode="cover"
        style={[styles.mapImage, { width, height, left: offsetX, top: offsetY }]}
      />
      <Svg
        viewBox={`0 0 ${IMAGE_SIZE} ${IMAGE_SIZE}`}
        style={[styles.svg, { width, height, left: offsetX, top: offsetY }]}
        pointerEvents="none"
      >
        {realPins.map((property) =>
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
              stroke="#E5484D"
              strokeWidth={4}
              strokeDasharray="9 7"
            />
          ) : null
        )}
        {realPins.length === 0
          ? DEMO_PINS.map((pin, index) => {
              const p = toPixel(pin.latitude, pin.longitude);
              return (
                <Circle
                  key={`demo-${index}`}
                  cx={p.x}
                  cy={p.y}
                  r={12}
                  fill="#E5484D"
                  stroke="#FFFFFF"
                  strokeWidth={4}
                />
              );
            })
          : null}
      </Svg>

      {/* Real listings are tappable and open their detail page. */}
      {realPins.map((property, index) => {
        const p = toPixel(property.latitude, property.longitude);
        return (
          <Pressable
            key={`pin-${property.id}`}
            onPress={() => onOpenProperty?.(property.id)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${property.title}`}
            style={[
              styles.pin,
              {
                left: offsetX + p.x * fit - 13,
                top: offsetY + p.y * fit - 13 + (index % 2) * 8,
              },
            ]}
          >
            <Svg width={34} height={34} viewBox="-17 -17 34 34">
              <Circle r={12} fill="#E5484D" stroke="#FFFFFF" strokeWidth={4} />
            </Svg>
            <View style={styles.priceChip}>
              <Text style={styles.priceText}>{formatShortPrice(property.price)}</Text>
            </View>
          </Pressable>
        );
      })}

      <View style={[styles.caption, { bottom: 28 }]} pointerEvents="none">
        <Text style={styles.captionMain}>INDIA</Text>
        <Text style={styles.captionSub}>
          {realPins.length ? `${realPins.length} live listings · tap a red pin` : "Properties across India"}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mapImage: { position: "absolute" },
  svg: { position: "absolute" },
  pin: { position: "absolute", alignItems: "center", justifyContent: "center" },
  priceChip: {
    position: "absolute",
    top: 30,
    backgroundColor: "rgba(10,27,46,0.86)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  priceText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  caption: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  captionMain: {
    color: "#FFFFFF",
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: 10,
    textShadowColor: "#000",
    textShadowRadius: 8,
  },
  captionSub: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    textShadowColor: "#000",
    textShadowRadius: 4,
  },
});
