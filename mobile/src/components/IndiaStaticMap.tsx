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

/** 36 real Indian cities/state capitals spread across every state and UT. */
const DEMO_PINS = [
  { city: "Srinagar", latitude: 34.0837, longitude: 74.7973, price: "₹58 L" },
  { city: "Shimla", latitude: 31.1048, longitude: 77.1734, price: "₹85 L" },
  { city: "Amritsar", latitude: 31.6340, longitude: 74.8723, price: "₹55 L" },
  { city: "Dehradun", latitude: 30.3165, longitude: 78.0322, price: "₹72 L" },
  { city: "Delhi", latitude: 28.6139, longitude: 77.2090, price: "₹2.4 Cr" },
  { city: "Jaipur", latitude: 26.9124, longitude: 75.7873, price: "₹92 L" },
  { city: "Jodhpur", latitude: 26.2389, longitude: 73.0243, price: "₹48 L" },
  { city: "Jaisalmer", latitude: 26.9157, longitude: 70.9322, price: "₹42 L" },
  { city: "Lucknow", latitude: 26.8467, longitude: 80.9462, price: "₹78 L" },
  { city: "Varanasi", latitude: 25.3176, longitude: 82.9739, price: "₹62 L" },
  { city: "Patna", latitude: 25.5941, longitude: 85.1376, price: "₹55 L" },
  { city: "Siliguri", latitude: 26.7271, longitude: 88.3953, price: "₹45 L" },
  { city: "Gangtok", latitude: 27.3389, longitude: 88.6065, price: "₹68 L" },
  { city: "Guwahati", latitude: 26.1445, longitude: 91.7362, price: "₹75 L" },
  { city: "Shillong", latitude: 25.5788, longitude: 91.8933, price: "₹52 L" },
  { city: "Imphal", latitude: 24.8170, longitude: 93.9368, price: "₹42 L" },
  { city: "Aizawl", latitude: 23.7271, longitude: 92.7176, price: "₹38 L" },
  { city: "Dhanbad", latitude: 23.8103, longitude: 86.4312, price: "₹45 L" },
  { city: "Ranchi", latitude: 23.3441, longitude: 85.3096, price: "₹58 L" },
  { city: "Kolkata", latitude: 22.5726, longitude: 88.3639, price: "₹1.6 Cr" },
  { city: "Bhubaneswar", latitude: 20.2961, longitude: 85.8245, price: "₹68 L" },
  { city: "Raipur", latitude: 21.2514, longitude: 81.6296, price: "₹48 L" },
  { city: "Jabalpur", latitude: 23.1815, longitude: 79.9864, price: "₹52 L" },
  { city: "Indore", latitude: 22.7196, longitude: 75.8577, price: "₹72 L" },
  { city: "Bhopal", latitude: 23.2599, longitude: 77.4126, price: "₹62 L" },
  { city: "Ahmedabad", latitude: 23.0225, longitude: 72.5714, price: "₹1.1 Cr" },
  { city: "Surat", latitude: 21.1702, longitude: 72.8311, price: "₹78 L" },
  { city: "Mumbai", latitude: 19.0760, longitude: 72.8777, price: "₹3.1 Cr" },
  { city: "Pune", latitude: 18.5204, longitude: 73.8567, price: "₹1.4 Cr" },
  { city: "Nagpur", latitude: 21.1458, longitude: 79.0882, price: "₹65 L" },
  { city: "Panaji", latitude: 15.4909, longitude: 73.8278, price: "₹92 L" },
  { city: "Hyderabad", latitude: 17.3850, longitude: 78.4867, price: "₹1.8 Cr" },
  { city: "Bengaluru", latitude: 12.9716, longitude: 77.5946, price: "₹1.9 Cr" },
  { city: "Chennai", latitude: 13.0827, longitude: 80.2707, price: "₹1.6 Cr" },
  { city: "Madurai", latitude: 9.9252, longitude: 78.1198, price: "₹48 L" },
  { city: "Kochi", latitude: 9.9312, longitude: 76.2673, price: "₹85 L" },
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
            key={`${pin.city}-${index}`}
            style={[
              styles.pinAnchor,
              {
                left: offsetX + p.x * fit - 55,
                top: offsetY + p.y * fit - 44,
              },
            ]}
          >
            <View style={styles.pricePill}>
              <Text style={styles.pricePillText}>{pin.price}</Text>
            </View>
            <View style={styles.pinHead}>
              <View style={styles.pinDot} />
            </View>
            <View style={styles.pinTip} />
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
    width: 110,
    alignItems: "center",
    zIndex: 2,
  },
  pricePill: {
    backgroundColor: "#C62828",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#FFFFFF",
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 2,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pricePillText: {
    fontSize: 9.5,
    fontWeight: "900",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  pinHead: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#E5484D",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  pinDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#FFFFFF",
  },
  pinTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 7,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "#E5484D",
    marginTop: -2,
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
