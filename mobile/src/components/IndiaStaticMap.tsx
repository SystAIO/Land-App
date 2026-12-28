import React from "react";
import { Animated, Dimensions, Image, StyleSheet, Text, View } from "react-native";

/**
 * Demo-only intro layer: the fixed "Google Earth" India image with red price-tag pins.
 * It is purely decorative — no pins are tappable. Real, city-wise listings are
 * shown afterwards on the live Explore map.
 *
 * Coordinates use Web Mercator at zoom 5 (tiles 21..24 / 12..15), the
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

/** Stable seeded scatter so the demo pins stay put across re-renders. */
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

/** Price labels in lakhs / crores for the red price-tag pins. */
const PRICE_LABELS = [
  "₹45 L", "₹1.2 Cr", "₹68 L", "₹35 L", "₹2.4 Cr", "₹85 L",
  "₹62 L", "₹48 L", "₹1.1 Cr", "₹55 L", "₹38 L", "₹92 L",
  "₹1.6 Cr", "₹72 L", "₹42 L", "₹1.9 Cr", "₹58 L", "₹3.1 Cr",
];

const screen = Dimensions.get("window");
const fit = Math.max(screen.width / IMAGE_SIZE, screen.height / IMAGE_SIZE);
const width = IMAGE_SIZE * fit;
const height = IMAGE_SIZE * fit;
const offsetX = (screen.width - width) / 2;
const offsetY = (screen.height - height) / 2;

export function IndiaStaticMap({ opacity }: { opacity: Animated.Value }) {
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity }]}
      pointerEvents="none"
    >
      <Image
        source={require("../../assets/india-satellite.jpg")}
        resizeMode="cover"
        style={[styles.mapImage, { width, height, left: offsetX, top: offsetY }]}
      />
      {DEMO_PINS.map((pin, index) => {
        const p = toPixel(pin.latitude, pin.longitude);
        return (
          <View
            key={`demo-${index}`}
            style={[
              styles.pinAnchor,
              { left: offsetX + p.x - 60, top: offsetY + p.y - 36 },
            ]}
          >
            <View style={styles.pricePin}>
              <Text style={styles.pricePinText}>
                {PRICE_LABELS[index % PRICE_LABELS.length]}
              </Text>
            </View>
            <View style={styles.pricePinCaret} />
          </View>
        );
      })}
      <View style={[styles.caption, { bottom: 28 }]}>
        <Text style={styles.captionMain}>INDIA</Text>
        <Text style={styles.captionSub}>{DEMO_PINS.length} locations across India</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mapImage: { position: "absolute" },
  pinAnchor: {
    position: "absolute",
    width: 120,
    alignItems: "center",
    zIndex: 2,
  },
  pricePin: {
    backgroundColor: "#E5484D",
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  pricePinText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  pricePinCaret: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 6,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "#E5484D",
    marginTop: -1,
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
