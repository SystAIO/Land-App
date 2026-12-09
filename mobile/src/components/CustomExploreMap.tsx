import React from "react";
import { Dimensions, Image, Pressable, StyleSheet, View } from "react-native";
import { Circle, Polyline, Svg, Text as SvgText } from "react-native-svg";

import type { Property } from "../types";
import { formatShortPrice } from "../utils/format";

// The bundled image is stitched from OSM tiles at zoom 5, x=21..24, y=12..15.
const ZOOM = 5;
const MIN_X = 21;
const MIN_Y = 12;
const TILE = 256;
const IMAGE_SIZE = 1024;

function toPixel(latitude: number, longitude: number) {
  const n = Math.pow(2, ZOOM);
  const x = ((longitude + 180) / 360) * n * TILE - MIN_X * TILE;
  const latRad = (latitude * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * TILE -
    MIN_Y * TILE;
  return { x, y };
}

const screen = Dimensions.get("window");
const displaySize = Math.max(screen.width, screen.height);
const offsetX = (screen.width - displaySize) / 2;
const scale = displaySize / IMAGE_SIZE;

export function CustomExploreMap({
  properties,
  selectedId,
  onSelect,
}: {
  properties: Property[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        source={require("../../assets/india-map.png")}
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
              strokeWidth={6}
              strokeDasharray="14 10"
            />
          ) : null
        )}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {properties.map((property, index) => {
          const active = property.id === selectedId;
          const p = toPixel(property.latitude, property.longitude);
          return (
            <Pressable
              key={`pin-${property.id}`}
              onPress={() => onSelect(property.id)}
              accessibilityRole="button"
              accessibilityLabel={`Show ${property.title}`}
              style={[
                styles.hit,
                {
                  left: offsetX + p.x * scale,
                  // Spread Pune's clustered pins so all five can be tapped.
                  top: p.y * scale + (index % 3) * 18,
                },
              ]}
            >
              <Svg width={150} height={64} viewBox="-75 -32 150 64">
                <SvgText
                  y={-24}
                  textAnchor="middle"
                  fill="#173A5E"
                  fontSize={22}
                  fontWeight="900"
                >
                  {formatShortPrice(property.price)}
                </SvgText>
                <Circle
                  r={active ? 24 : 18}
                  fill="#E5484D"
                  stroke="#FFFFFF"
                  strokeWidth={5}
                />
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
  hit: {
    position: "absolute",
    width: 150,
    height: 64,
    marginLeft: -75,
    marginTop: -32,
    alignItems: "center",
    justifyContent: "center",
  },
});
