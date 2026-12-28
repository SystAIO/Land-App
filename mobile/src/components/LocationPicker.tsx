import { MAP_PROVIDER } from "../constants/mapStyle";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import MapView, { Marker, Polygon, Polyline } from "react-native-maps";
import { Check, LocateFixed, MapPin, Satellite, Search, Undo2, X } from "lucide-react-native";

import { colors, radii, shadow } from "../constants/theme";
import { boundaryCentroid } from "../utils/geo";
import type { LatLng } from "../types";

export type PickedPlace = {
  address?: string;
  locality?: string;
  city?: string;
  state?: string;
  pincode?: string;
};

const EARTH_METERS_PER_LAT = 111320;

/** Approximate boundary area (shoelace formula, equirectangular projection). */
function boundaryAreaM2(points: LatLng[]): number {
  if (points.length < 3) return 0;
  const originLat = points.reduce((sum, point) => sum + point.latitude, 0) / points.length;
  const cosLat = Math.cos((originLat * Math.PI) / 180);
  const originLng = points[0].longitude;
  const projected = points.map((point) => ({
    x: (point.longitude - originLng) * cosLat * EARTH_METERS_PER_LAT,
    y: point.latitude * EARTH_METERS_PER_LAT,
  }));
  let twice = 0;
  for (let i = 0; i < projected.length; i += 1) {
    const current = projected[i];
    const next = projected[(i + 1) % projected.length];
    twice += current.x * next.y - next.x * current.y;
  }
  return Math.abs(twice) / 2;
}

type NominatimAddress = {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  village?: string;
  town?: string;
  city?: string;
  city_district?: string;
  county?: string;
  state?: string;
  postcode?: string;
};

type NominatimResult = {
  display_name: string;
  lat: string;
  lon: string;
  address?: NominatimAddress;
};

type Props = {
  latitude: number | null;
  longitude: number | null;
  boundary: LatLng[];
  defaultCenter: LatLng;
  onPinChange: (latitude: number, longitude: number, place?: PickedPlace) => void;
  /** Search fills address text and moves the camera; it never places a pin. */
  onAddressFound: (place: PickedPlace) => void;
  onBoundaryChange: (points: LatLng[]) => void;
};

/**
 * The map is isolated from search state. Re-rendering a MapView while a
 * TextInput is focused makes Android drop keyboard focus, so typing in the
 * nearby-landmark search used to close the keyboard. Memoizing this subtree
 * keeps the map untouched while the query/suggestions change.
 */
const MapCanvas = React.memo(function MapCanvas({
  mapRef,
  region,
  boundary,
  satellite,
  onMapPress,
}: {
  mapRef: React.MutableRefObject<MapView | null>;
  region: { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
  boundary: LatLng[];
  satellite: boolean;
  onMapPress: (latitude: number, longitude: number) => void;
}) {
  return (
    <MapView
      provider={MAP_PROVIDER}
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={region}
      mapType={satellite ? "satellite" : "standard"}
      toolbarEnabled={false}
      showsCompass={false}
      showsMyLocationButton={false}
      showsUserLocation={false}
      onPress={(event) => {
        const coordinate = event.nativeEvent.coordinate;
        onMapPress(coordinate.latitude, coordinate.longitude);
      }}
    >
      {boundary.length >= 3 ? (
        <Polygon
          coordinates={boundary}
          strokeColor="transparent"
          strokeWidth={0}
          fillColor="rgba(229,72,77,0.14)"
        />
      ) : null}
      {boundary.length >= 2 ? (
        <Polyline
          coordinates={[...boundary, boundary[0]]}
          strokeColor="#E5484D"
          strokeWidth={2.5}
          lineDashPattern={[9, 7]}
        />
      ) : null}
      {boundary.map((point, index) => (
        <Marker
          key={index}
          coordinate={point}
          anchor={{ x: 0.5, y: 1 }}
          tracksViewChanges={false}
        >
          <Text style={styles.cornerPin}>📍</Text>
        </Marker>
      ))}
    </MapView>
  );
});

export function LocationPicker({
  latitude,
  longitude,
  boundary,
  defaultCenter,
  onPinChange,
  onAddressFound,
  onBoundaryChange,
}: Props) {
  const mapRef = useRef<MapView | null>(null);
  const lastSearchAt = useRef(0);
  const lastReverseAt = useRef(0);
  const lastSearchCoord = useRef<{ lat: number; lng: number } | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const onPinChangeRef = useRef(onPinChange);
  onPinChangeRef.current = onPinChange;
  const onAddressFoundRef = useRef(onAddressFound);
  onAddressFoundRef.current = onAddressFound;
  const onBoundaryChangeRef = useRef(onBoundaryChange);
  onBoundaryChangeRef.current = onBoundaryChange;

  const region = useMemo(
    () => ({
      latitude: latitude ?? defaultCenter.latitude,
      longitude: longitude ?? defaultCenter.longitude,
      latitudeDelta: 0.03,
      longitudeDelta: 0.03,
    }),
    [defaultCenter.latitude, defaultCenter.longitude, latitude, longitude]
  );

  const boundaryArea = useMemo(() => boundaryAreaM2(boundary), [boundary]);

  // The drawn plot is the location. Keep the stored pin in sync with its centre
  // and reverse-geocode that centre for the address fields.
  useEffect(() => {
    if (boundary.length < 3) return;
    const centre = boundaryCentroid(boundary);
    if (centre) onPinChangeRef.current(centre.latitude, centre.longitude);
  }, [boundary]);

  const placeFromAddress = useCallback(
    (address: NominatimAddress, displayName?: string): PickedPlace => {
      const street = [address.house_number, address.road, address.neighbourhood]
        .filter(Boolean)
        .join(", ");
      const locality =
        address.suburb ??
        address.neighbourhood ??
        address.village ??
        address.town ??
        address.city_district ??
        address.city ??
        "";
      const city = address.city ?? address.town ?? address.village ?? address.county ?? "";
      return {
        address: street || displayName?.split(",").slice(0, 2).join(", ") || "",
        locality,
        city,
        state: address.state ?? "",
        pincode: address.postcode?.replace(/\D/g, "").slice(0, 6) ?? "",
      };
    },
    []
  );

  const reverseGeocode = useCallback(
    async (lat: number, lng: number) => {
      const chosen = lastSearchCoord.current;
      if (chosen && Math.abs(chosen.lat - lat) < 0.0005 && Math.abs(chosen.lng - lng) < 0.0005) {
        return;
      }
      const sinceLast = Date.now() - lastReverseAt.current;
      if (sinceLast < 1200) return;
      lastReverseAt.current = Date.now();
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&countrycodes=in&accept-language=en&lat=${lat.toFixed(
            6
          )}&lon=${lng.toFixed(6)}`,
          {
            headers: {
              "User-Agent": "SystIO-Land/1.0 (contact@systio.land)",
              Referer: "https://systio.land/",
              "Accept-Language": "en",
            },
          }
        );
        if (!response.ok) return;
        const data = (await response.json()) as {
          address?: NominatimAddress;
          display_name?: string;
        };
        if (data.address) {
          onAddressFoundRef.current(placeFromAddress(data.address, data.display_name));
        }
      } catch {
        // Offline or rate-limited: the user can always type the PIN code manually.
      }
    },
    [placeFromAddress]
  );

  // Reverse-geocode the boundary centre to auto-fill PIN code, city and state.
  useEffect(() => {
    if (boundary.length < 3) return;
    const centre = boundaryCentroid(boundary);
    if (!centre) return;
    const timer = setTimeout(() => {
      void reverseGeocode(centre.latitude, centre.longitude);
    }, 650);
    return () => clearTimeout(timer);
  }, [boundary, reverseGeocode]);

  const mapTapped = useCallback((lat: number, lng: number) => {
    setNotice(null);
    onBoundaryChangeRef.current([...boundary, { latitude: lat, longitude: lng }]);
  }, [boundary]);

  const useCurrentLocation = useCallback(async () => {
    setLocating(true);
    setNotice(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setNotice("Location permission was denied. Pan the map to your plot and tap its corners.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      mapRef.current?.animateToRegion(
        {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        },
        320
      );
      setNotice("Map centred on your location. Tap the four corners of your plot.");
      void reverseGeocode(position.coords.latitude, position.coords.longitude);
    } catch {
      setNotice("Could not get your current location. Pan the map and tap the plot corners.");
    } finally {
      setLocating(false);
    }
  }, [reverseGeocode]);

  const searchPlace = async () => {
    const term = query.trim();
    if (!term) {
      setNotice("Type a locality, landmark or city to search.");
      return;
    }
    const sinceLast = Date.now() - lastSearchAt.current;
    if (sinceLast < 1000) {
      setNotice("Please wait a moment before searching again.");
      return;
    }
    lastSearchAt.current = Date.now();
    setSearching(true);
    setNotice(null);
    setResults([]);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=5&q=${encodeURIComponent(
          term
        )}`,
        {
          headers: {
            "User-Agent": "SystIO-Land/1.0 (contact@systio.land)",
            Referer: "https://systio.land/",
            "Accept-Language": "en",
          },
        }
      );
      if (response.status === 429) {
        setNotice("Search is busy right now. Wait a moment and try again.");
        return;
      }
      if (!response.ok) {
        setNotice(`Place search failed (HTTP ${response.status}). Pan the map to pin manually.`);
        return;
      }
      const data: unknown = await response.json();
      if (!Array.isArray(data)) {
        setNotice("Place search returned an unexpected response. Pan the map to pin manually.");
        return;
      }
      const places = data.filter(
        (item): item is NominatimResult =>
          Boolean(item) && typeof item === "object" && "lat" in item && "lon" in item
      );
      if (!places.length) {
        setNotice("No places matched. Try a nearby landmark or pan the map manually.");
      }
      setResults(places);
    } catch {
      setNotice("Place search is unavailable right now. Pan the map to pin your property.");
    } finally {
      setSearching(false);
    }
  };

  const chooseResult = (result: NominatimResult) => {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    lastSearchCoord.current = { lat, lng };
    setQuery(result.display_name.split(",").slice(0, 2).join(", "));
    setResults([]);
    setNotice(null);
    onAddressFoundRef.current(placeFromAddress(result.address ?? {}, result.display_name));
    mapRef.current?.animateToRegion(
      { latitude: lat, longitude: lng, latitudeDelta: 0.012, longitudeDelta: 0.012 },
      320
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.mapBox}>
        <MapCanvas
          mapRef={mapRef}
          region={region}
          boundary={boundary}
          satellite={satellite}
          onMapPress={mapTapped}
        />

        <View style={styles.searchArea}>
          <View style={styles.searchWrap}>
            <Search size={16} color={colors.faint} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search a locality or landmark"
              placeholderTextColor={colors.faint}
              style={styles.searchInput}
              returnKeyType="search"
              onSubmitEditing={searchPlace}
              autoCorrect={false}
              blurOnSubmit={false}
              accessibilityLabel="Nearby landmark search"
            />
            {query ? (
              <Pressable
                onPress={() => {
                  setQuery("");
                  setResults([]);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear place search"
              >
                <X size={15} color={colors.muted} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={searchPlace}
              style={styles.searchButton}
              accessibilityRole="button"
              accessibilityLabel="Search place"
            >
              {searching ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Search size={14} color={colors.white} strokeWidth={2.5} />
              )}
            </Pressable>
          </View>

          {results.length ? (
            <View style={styles.results}>
              {results.map((result, index) => (
                <Pressable
                  key={`${result.lat}-${result.lon}-${index}`}
                  onPress={() => chooseResult(result)}
                  style={[
                    styles.resultRow,
                    index === results.length - 1 && { borderBottomWidth: 0 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${result.display_name}`}
                >
                  <View style={styles.resultIcon}>
                    <MapPin size={13} color={colors.primary} />
                  </View>
                  <Text style={styles.resultText} numberOfLines={2}>
                    {result.display_name}
                  </Text>
                </Pressable>
              ))}
              <Text style={styles.attribution}>Search by OpenStreetMap</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.mapControls}>
          <Pressable
            onPress={useCurrentLocation}
            style={styles.mapControl}
            accessibilityRole="button"
            accessibilityLabel="Centre map on my location"
          >
            {locating ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <LocateFixed size={18} color={colors.ink} strokeWidth={2.1} />
            )}
          </Pressable>
          <Pressable
            onPress={() => setSatellite((current) => !current)}
            style={styles.mapControl}
            accessibilityRole="button"
            accessibilityLabel="Toggle satellite view"
          >
            <Satellite size={18} color={satellite ? colors.primary : colors.ink} strokeWidth={2.1} />
          </Pressable>
        </View>

        <View style={styles.boundaryPanel}>
          <View style={{ flex: 1 }}>
            <Text style={styles.boundaryTitle}>
              {boundary.length < 3
                ? `Add ${3 - boundary.length} more corner${boundary.length === 2 ? "" : "s"}`
                : `${boundary.length} corners marked`}
            </Text>
            <Text style={styles.boundaryHint}>
              Tap the map at each plot corner. The area is calculated automatically.
            </Text>
            {boundary.length >= 3 ? (
              <Text style={styles.boundaryArea}>
                ≈ {Math.round(boundaryArea).toLocaleString()} m² ·{" "}
                {(boundaryArea / 4046.86).toFixed(2)} acres
              </Text>
            ) : null}
          </View>
          {boundary.length ? (
            <>
              <Pressable
                onPress={() => onBoundaryChangeRef.current(boundary.slice(0, -1))}
                style={styles.smallButton}
                accessibilityRole="button"
                accessibilityLabel="Undo boundary point"
              >
                <Undo2 size={13} color={colors.ink} />
              </Pressable>
              <Pressable
                onPress={() => onBoundaryChangeRef.current([])}
                style={styles.smallButton}
                accessibilityRole="button"
                accessibilityLabel="Clear boundary"
              >
                <X size={13} color={colors.danger} />
              </Pressable>
            </>
          ) : (
            <View style={styles.smallButton}>
              <Check size={14} color={colors.success} />
            </View>
          )}
        </View>
      </View>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  mapBox: {
    height: 356,
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: colors.canvasDeep,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchArea: {
    position: "absolute",
    left: 10,
    right: 10,
    top: 10,
    zIndex: 20,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingLeft: 11,
    paddingRight: 4,
    height: 46,
    ...shadow.raised,
  },
  searchInput: {
    flex: 1,
    fontSize: 12.5,
    color: colors.ink,
    fontWeight: "500",
    paddingVertical: 0,
  },
  searchButton: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  results: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    marginTop: 6,
    maxHeight: 220,
    overflow: "hidden",
    paddingBottom: 4,
    ...shadow.raised,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  resultIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  resultText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 14,
    color: colors.body,
    fontWeight: "500",
  },
  attribution: {
    fontSize: 8,
    color: colors.faint,
    textAlign: "right",
    paddingRight: 9,
    paddingTop: 3,
  },
  mapControls: {
    position: "absolute",
    right: 10,
    top: 66,
    gap: 8,
    zIndex: 10,
  },
  mapControl: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.raised,
  },
  boundaryPanel: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 9,
    zIndex: 10,
    ...shadow.raised,
  },
  boundaryArea: {
    fontSize: 9.5,
    fontWeight: "800",
    color: colors.primary,
    marginTop: 3,
  },
  boundaryTitle: {
    fontSize: 10.5,
    fontWeight: "800",
    color: colors.ink,
  },
  boundaryHint: {
    fontSize: 8.5,
    color: colors.muted,
    marginTop: 1,
  },
  smallButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
  cornerPin: {
    fontSize: 26,
    lineHeight: 26,
  },
  notice: {
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.warning,
    fontWeight: "600",
    backgroundColor: colors.warningSoft,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});
