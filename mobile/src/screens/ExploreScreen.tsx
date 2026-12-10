import { MAP_PROVIDER } from "../constants/mapStyle";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import MapView, { Marker, Polygon, Polyline } from "react-native-maps";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  ChevronDown,
  ChevronRight,
  Layers,
  List,
  LocateFixed,
  MapPin,
  RotateCcw,
  SearchX,
  X,
} from "lucide-react-native";

import { EmptyState } from "../components/EmptyState";
import { IndiaStaticMap } from "../components/IndiaStaticMap";
import { LocationSheet } from "../components/LocationSheet";
import { Chip } from "../components/Pills";
import { CITIES, PROPERTY_TYPES, propertyTypeShort } from "../constants/catalog";
import { colors, radii, shadow, spacing } from "../constants/theme";
import { useAuth } from "../context/AuthContext";
import { useListings } from "../context/ListingsContext";
import type { RootStackParamList, TabParamList } from "../navigation/types";
import type { Property, PropertyType } from "../types";
import { formatArea, formatPrice, formatShortPrice } from "../utils/format";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Explore">,
  NativeStackScreenProps<RootStackParamList>
>;

type IntroPhase = "globe" | "india" | "pins" | "reveal" | "done";

const WORLD_CAMERA = {
  center: { latitude: 22, longitude: 78 },
  zoom: 2,
  altitude: 1_200_000,
  pitch: 0,
  heading: 0,
};

const INDIA_CAMERA = {
  center: { latitude: 21.5, longitude: 79 },
  zoom: 4.2,
  altitude: 480_000,
  pitch: 0,
  heading: 0,
};

const INTRO_PINS = [
  { latitude: 28.61, longitude: 77.21 },
  { latitude: 26.91, longitude: 75.79 },
  { latitude: 26.85, longitude: 80.95 },
  { latitude: 25.59, longitude: 85.14 },
  { latitude: 25.24, longitude: 86.98 },
  { latitude: 22.57, longitude: 88.36 },
  { latitude: 21.15, longitude: 79.09 },
  { latitude: 23.26, longitude: 77.4 },
  { latitude: 19.08, longitude: 72.88 },
  { latitude: 18.52, longitude: 73.86 },
  { latitude: 23.02, longitude: 72.57 },
  { latitude: 17.39, longitude: 78.49 },
  { latitude: 13.08, longitude: 80.27 },
  { latitude: 12.97, longitude: 77.59 },
  { latitude: 9.93, longitude: 76.27 },
  { latitude: 26.14, longitude: 91.74 },
];

/** Set once per app launch so returning to the tab is fast. */
let introPlayedThisLaunch = false;

function IntroPin({ delay, opacity }: { delay: number; opacity: Animated.Value }) {
  const scale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(scale, {
      toValue: 1,
      duration: 260,
      delay,
      easing: Easing.out(Easing.back(1.5)),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, scale]);

  return (
    <Animated.View style={[styles.introPinWrap, { opacity, transform: [{ scale }] }]}>
      <View style={styles.introPinRing} />
      <View style={styles.introPinCore} />
    </Animated.View>
  );
}

export function ExploreScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { properties, myProperties, loading } = useListings();
  const mapRef = useRef<MapView | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [city, setCity] = useState(route.params?.city ?? "Pune");
  const [citySheet, setCitySheet] = useState(false);
  const [type, setType] = useState<PropertyType | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [satellite, setSatellite] = useState(false);

  const [introActive, setIntroActive] = useState(false);
  // A remount after the first launch must not hide the pins forever.
  const [introPhase, setIntroPhase] = useState<IntroPhase>(introPlayedThisLaunch ? "done" : "globe");
  const [sheetOpen, setSheetOpen] = useState(false);

  const introStarted = useRef(introPlayedThisLaunch);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const globeOpacity = useRef(new Animated.Value(1)).current;
  const globeScale = useRef(new Animated.Value(1.35)).current;
  const globeSpin = useRef(new Animated.Value(0)).current;
  const introPinsOpacity = useRef(new Animated.Value(0)).current;
  const indiaMapOpacity = useRef(new Animated.Value(0)).current;
  const realPinsOpacity = useRef(new Animated.Value(introPlayedThisLaunch ? 1 : 0)).current;
  const uiOpacity = useRef(new Animated.Value(1)).current;
  const globeRotation = globeSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "12deg"],
  });

  useEffect(() => {
    if (route.params?.city) setCity(route.params.city);
  }, [route.params?.city]);

  const cityEntry = CITIES.find((entry) => entry.city === city) ?? CITIES[0];

  // The seller sees their own draft/pending listings immediately, with the
  // boundaries they drew. Other users still only see admin-approved listings.
  const ownUnpublished = useMemo(() => {
    if (!profile || profile.role === "admin") return [] as Property[];
    return myProperties.filter((property) => property.status !== "approved");
  }, [myProperties, profile]);

  const ownDraftIds = useMemo(
    () => new Set(ownUnpublished.map((property) => property.id)),
    [ownUnpublished]
  );

  const visible = useMemo(() => {
    const merged = [...properties];
    const seen = new Set(merged.map((property) => property.id));
    for (const property of ownUnpublished) {
      if (!seen.has(property.id)) merged.push(property);
    }
    let list = merged;
    if (city !== "All cities") list = list.filter((property) => property.city === city);
    if (type !== "all") list = list.filter((property) => property.property_type === type);
    return list;
  }, [city, ownUnpublished, properties, type]);

  const selected = visible.find((property) => property.id === selectedId) ?? null;

  // runIntro captures these refs so a late data load never changes the sequence.
  const cityRef = useRef(city);
  cityRef.current = city;
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  const regionForCity = (targetCity = city) => {
    if (targetCity === "All cities") {
      return { latitude: 21.5, longitude: 79, latitudeDelta: 18, longitudeDelta: 18 };
    }
    const entry = CITIES.find((item) => item.city === targetCity);
    if (entry) {
      return {
        latitude: entry.latitude,
        longitude: entry.longitude,
        latitudeDelta: 0.1,
        longitudeDelta: 0.1,
      };
    }
    // Any seller-defined location: derive the region from its actual listings.
    const cityProperties = properties.filter(
      (property) => property.city === targetCity && property.latitude && property.longitude
    );
    if (cityProperties.length) {
      const lats = cityProperties.map((property) => property.latitude);
      const lngs = cityProperties.map((property) => property.longitude);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      return {
        latitude: (minLat + maxLat) / 2,
        longitude: (minLng + maxLng) / 2,
        latitudeDelta: Math.max(0.02, maxLat - minLat + 0.02),
        longitudeDelta: Math.max(0.02, maxLng - minLng + 0.02),
      };
    }
    const fallback = CITIES[0];
    return {
      latitude: fallback.latitude,
      longitude: fallback.longitude,
      latitudeDelta: 0.1,
      longitudeDelta: 0.1,
    };
  };

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const finishIntro = () => {
    clearTimers();
    globeOpacity.setValue(0);
    introPinsOpacity.setValue(0);
    indiaMapOpacity.setValue(0);
    realPinsOpacity.setValue(1);
    uiOpacity.setValue(1);
    mapRef.current?.animateToRegion(regionForCity(cityRef.current), 400);
    setIntroPhase("done");
    setIntroActive(false);
  };

  const runIntro = () => {
    clearTimers();
    introStarted.current = true;
    introPlayedThisLaunch = true;
    setIntroActive(true);
    setIntroPhase("globe");
    setSelectedId(null);

    globeOpacity.setValue(0);
    globeScale.setValue(0.85);
    globeSpin.setValue(0);
    introPinsOpacity.setValue(0);
    indiaMapOpacity.setValue(0);
    realPinsOpacity.setValue(0);
    uiOpacity.setValue(0);
    mapRef.current?.setCamera(WORLD_CAMERA);

    Animated.parallel([
      Animated.timing(globeOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(globeScale, {
        toValue: 1,
        duration: 600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();

    // Earth → India almost immediately.
    later(() => {
      setIntroPhase("india");
      Animated.parallel([
        Animated.timing(globeOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(indiaMapOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
      mapRef.current?.animateCamera(INDIA_CAMERA, { duration: 500 });
    }, 600);

    // Red pins pop in as soon as India appears.
    later(() => {
      setIntroPhase("pins");
      Animated.timing(introPinsOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start();
    }, 900);

    // Hold India + demo pins for 2 seconds, then hand over to the Google map.
    later(() => {
      setIntroPhase("reveal");
      Animated.parallel([
        Animated.timing(introPinsOpacity, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(indiaMapOpacity, {
          toValue: 0,
          duration: 320,
          useNativeDriver: true,
        }),
      ]).start();
      const targetCity = cityRef.current;
      // animateToRegion is the most reliable way to settle the camera on all devices.
      mapRef.current?.animateToRegion(regionForCity(targetCity), 500);
      if (targetCity === "All cities" && visibleRef.current.length > 0) {
        later(() => {
          mapRef.current?.fitToCoordinates(
            visibleRef.current.map((property) => ({
              latitude: property.latitude,
              longitude: property.longitude,
            })),
            {
              edgePadding: { top: 170, right: 60, bottom: 250, left: 60 },
              animated: true,
            }
          );
        }, 120);
      }
      Animated.timing(realPinsOpacity, {
        toValue: 1,
        duration: 350,
        delay: 100,
        useNativeDriver: true,
      }).start();
      Animated.timing(uiOpacity, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }).start();
    }, 2900);

    later(finishIntro, 3300);
  };

  useEffect(() => {
    if (!mapReady || introStarted.current || introPlayedThisLaunch) return;
    runIntro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady]);

  // Some devices never report onMapReady (Google tiles can be black in Expo Go).
  // Never leave the pins hidden waiting for an intro that cannot start.
  useEffect(() => {
    const guard = setTimeout(() => {
      if (!introStarted.current) {
        introStarted.current = true;
        introPlayedThisLaunch = true;
        finishIntro();
      }
    }, 6000);
    return () => clearTimeout(guard);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () => () => {
      clearTimers();
    },
    []
  );

  useEffect(() => {
    mapRef.current?.animateToRegion(regionForCity(), 350);
    setSelectedId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  const focusProperty = (id: string) => {
    const property = visible.find((entry) => entry.id === id);
    if (!property) return;
    setSelectedId(id);
    mapRef.current?.animateToRegion(
      {
        latitude: property.latitude,
        longitude: property.longitude,
        latitudeDelta: 0.025,
        longitudeDelta: 0.025,
      },
      300
    );
  };

  const showRealPins = introPhase === "reveal" || introPhase === "done";

  return (
    <View style={styles.root}>
      <StatusBar style={satellite ? "light" : "dark"} />
      <MapView
        provider={MAP_PROVIDER}
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={regionForCity()}
        mapType={introActive || satellite ? "satellite" : "standard"}
        showsCompass={false}
        showsMyLocationButton={false}
        showsUserLocation={false}
        toolbarEnabled={false}
        scrollEnabled={!introActive}
        zoomEnabled={!introActive}
        onMapReady={() => setMapReady(true)}
        onPress={() => setSelectedId(null)}
      >
        {introPhase === "pins" || introPhase === "reveal"
          ? INTRO_PINS.map((pin, index) => (
              <Marker
                key={`intro-pin-${index}`}
                coordinate={pin}
                anchor={{ x: 0.5, y: 1 }}
                tracksViewChanges
              >
                <IntroPin delay={index * 55} opacity={introPinsOpacity} />
              </Marker>
            ))
          : null}
        {showRealPins
          ? visible.map((property) => {
              const active = property.id === selectedId;
              const own = ownDraftIds.has(property.id);
              return (
                <Marker
                  key={property.id}
                  coordinate={{
                    latitude: property.latitude,
                    longitude: property.longitude,
                  }}
                  onPress={() => focusProperty(property.id)}
                  anchor={{ x: 0.5, y: 1 }}
                  tracksViewChanges
                >
                  <Animated.View style={{ opacity: realPinsOpacity }}>
                    <View style={styles.pinWrap}>
                      <View style={[styles.pin, active && styles.pinActive, own && styles.pinOwn]}>
                        <Text
                          style={[
                            styles.pinText,
                            active && styles.pinTextActive,
                            own && styles.pinOwnText,
                          ]}
                        >
                          {own
                            ? `${formatShortPrice(property.price)} · ${
                                property.status === "draft" ? "Draft" : "Pending"
                              }`
                            : formatShortPrice(property.price)}
                        </Text>
                        {property.listing_type === "rent" ? (
                          <Text style={[styles.pinRent, active && styles.pinTextActive]}>/mo</Text>
                        ) : null}
                      </View>
                      <View
                        style={[
                          styles.pinCaret,
                          active && styles.pinCaretActive,
                          own && styles.pinCaretOwn,
                        ]}
                      />
                    </View>
                  </Animated.View>
                </Marker>
              );
            })
          : null}
        {showRealPins
          ? visible.map((property) =>
              property.boundary.length >= 3 ? (
                <Polygon
                  key={`polygon-${property.id}`}
                  coordinates={property.boundary}
                  strokeColor="transparent"
                  strokeWidth={0}
                  fillColor={
                    property.id === selectedId
                      ? "rgba(229,72,77,0.20)"
                      : "rgba(229,72,77,0.10)"
                  }
                />
              ) : null
            )
          : null}
        {showRealPins
          ? visible.map((property) =>
              property.boundary.length >= 2 ? (
                <Polyline
                  key={`boundary-${property.id}`}
                  coordinates={[...property.boundary, property.boundary[0]]}
                  strokeColor="#E5484D"
                  strokeWidth={property.id === selectedId ? 3 : 2}
                  lineDashPattern={[8, 6]}
                />
              ) : null
            )
          : null}
      </MapView>

      {introActive ? (
        <View style={styles.introLayer} pointerEvents="auto">
          {/* NASA public-domain Earth imagery, bundled locally so the intro
              works offline and never consumes Google Maps API calls. */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Animated.Image
              source={require("../../assets/earth-globe.png")}
              resizeMode="contain"
              style={[
                StyleSheet.absoluteFill,
                styles.globe,
                {
                  opacity: globeOpacity,
                  transform: [{ scale: globeScale }, { rotate: globeRotation }],
                },
              ]}
            />
          </View>
          {(introPhase === "india" || introPhase === "pins" || introPhase === "reveal") ? (
            <IndiaStaticMap
              opacity={indiaMapOpacity}
              properties={visible}
              onOpenProperty={(id) => {
                finishIntro();
                navigation.navigate("PropertyDetail", { id });
              }}
            />
          ) : null}
          <Animated.View style={[styles.introCaption, { opacity: globeOpacity }]}>
            <Text style={styles.introCaptionText}>EXPLORE INDIA</Text>
            <Text style={styles.introCaptionSub}>Finding properties near you… · v17</Text>
          </Animated.View>
          <Pressable
            onPress={finishIntro}
            style={[styles.skipButton, { top: insets.top + 12 }]}
            accessibilityRole="button"
            accessibilityLabel="Skip intro"
          >
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>
      ) : null}

      <Animated.View
        style={[styles.top, { top: insets.top + 8, opacity: uiOpacity }]}
        pointerEvents={introActive ? "none" : "box-none"}
      >
        <View style={styles.topRow}>
          <Pressable
            onPress={() => setCitySheet(true)}
            style={styles.locationPill}
            accessibilityRole="button"
            accessibilityLabel="Choose city on map"
          >
            <MapPin size={15} color={colors.primary} strokeWidth={2.5} />
            <Text style={styles.locationText} numberOfLines={1}>
              {city === "All cities" ? "All cities" : city}
            </Text>
            <ChevronDown size={14} color={colors.ink} />
          </Pressable>
          <View style={styles.countPill}>
            <Text style={styles.countNumber}>{visible.length}</Text>
            <Text style={styles.countLabel}>
              {visible.length === 1 ? "listing" : "listings"}
            </Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Chip label="All" active={type === "all"} onPress={() => setType("all")} />
          {PROPERTY_TYPES.map((entry) => (
            <Chip
              key={entry.id}
              label={entry.short}
              active={type === entry.id}
              onPress={() => setType((current) => (current === entry.id ? "all" : entry.id))}
            />
          ))}
        </ScrollView>
      </Animated.View>

      <Animated.View
        style={[styles.controls, { top: insets.top + 126, opacity: uiOpacity }]}
        pointerEvents={introActive ? "none" : "auto"}
      >
        <Pressable
          onPress={() => {
            mapRef.current?.animateToRegion(regionForCity(), 350);
            setSelectedId(null);
          }}
          style={styles.control}
          accessibilityRole="button"
          accessibilityLabel="Recenter map"
        >
          <LocateFixed size={19} color={colors.ink} strokeWidth={2.1} />
        </Pressable>
        <Pressable
          onPress={() => setSatellite((current) => !current)}
          style={styles.control}
          accessibilityRole="button"
          accessibilityLabel="Toggle satellite view"
        >
          <Layers size={19} color={satellite ? colors.primary : colors.ink} strokeWidth={2.1} />
        </Pressable>
        <Pressable
          onPress={runIntro}
          style={styles.control}
          accessibilityRole="button"
          accessibilityLabel="Replay the map intro"
        >
          <RotateCcw size={18} color={colors.ink} strokeWidth={2.1} />
        </Pressable>
        <Pressable
          onPress={() => {
            setSelectedId(null);
            setSheetOpen((current) => !current);
          }}
          style={[styles.control, sheetOpen && styles.controlActive]}
          accessibilityRole="button"
          accessibilityLabel={sheetOpen ? "Close listings" : "Open listings sheet"}
        >
          <List size={19} color={sheetOpen ? colors.white : colors.ink} strokeWidth={2.1} />
        </Pressable>
      </Animated.View>

      {!introActive && !loading && visible.length === 0 ? (
        <View style={styles.emptyOverlay}>
          <View style={styles.emptyCard}>
            <EmptyState
              compact
              icon={<SearchX size={26} color={colors.primary} />}
              title="No pins in this view"
              body="Try another city or property type. You can also be the first to list here."
              actionLabel="All cities"
              onAction={() => {
                setCity("All cities");
                setType("all");
              }}
            />
          </View>
        </View>
      ) : null}

      {selected ? (
        <Pressable
          onPress={() => navigation.navigate("PropertyDetail", { id: selected.id })}
          style={styles.selectedCard}
          accessibilityRole="button"
          accessibilityLabel={`Open ${selected.title}`}
        >
          <Image source={{ uri: selected.images[0] }} style={styles.selectedImage} />
          <View style={styles.selectedBody}>
            <View style={styles.selectedTitleRow}>
              <Text style={styles.selectedTitle} numberOfLines={2}>
                {selected.title}
              </Text>
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  setSelectedId(null);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close preview"
              >
                <X size={15} color={colors.faint} />
              </Pressable>
            </View>
            <View style={styles.selectedLocation}>
              <MapPin size={11} color={colors.muted} />
              <Text style={styles.selectedLocationText} numberOfLines={1}>
                {selected.locality}, {selected.city}
              </Text>
            </View>
            <View style={styles.selectedMeta}>
              <Text style={styles.selectedPrice}>
                {formatPrice(selected.price, selected.listing_type)}
              </Text>
              <Text style={styles.selectedArea}>
                {formatArea(selected.area_value, selected.area_unit)}
              </Text>
            </View>
            <View style={styles.selectedFooter}>
              <Text style={styles.selectedType}>
                {propertyTypeShort(selected.property_type)} · {selected.owner_name}
              </Text>
              <View style={styles.openArrow}>
                <ChevronRight size={13} color={colors.white} strokeWidth={2.7} />
              </View>
            </View>
          </View>
        </Pressable>
      ) : null}

      {!introActive && !selected && !sheetOpen ? (
        <Pressable
          onPress={() => navigation.navigate("ListProperty")}
          style={styles.promoBanner}
          accessibilityRole="button"
          accessibilityLabel="List your land on SystIO Land"
        >
          <Text style={styles.promoTitle}>
            Sell Land Faster, on <Text style={styles.promoBrand}>SystIO.land</Text>
          </Text>
          <Text style={styles.promoPoints}>
            Free to list  •  Higher visibility  •  Direct calls
          </Text>
        </Pressable>
      ) : null}

      {!introActive && sheetOpen ? (
        <View style={[styles.sheet, { bottom: insets.bottom + 12 }]}>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleRow}>
              <View style={styles.sheetDot} />
              <Text style={styles.sheetTitle}>Properties in {city}</Text>
            </View>
            <Text style={styles.sheetCount}>{visible.length}</Text>
            <Pressable
              onPress={() => setSheetOpen(false)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close listings sheet"
            >
              <X size={16} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
            {visible.map((property) => (
              <Pressable
                key={property.id}
                onPress={() => navigation.navigate("PropertyDetail", { id: property.id })}
                style={styles.sheetRow}
                accessibilityRole="button"
                accessibilityLabel={`Open ${property.title}`}
              >
                <Image source={{ uri: property.images[0] }} style={styles.sheetThumb} />
                <View style={styles.sheetRowBody}>
                  <Text style={styles.sheetRowTitle} numberOfLines={1}>
                    {property.title}
                  </Text>
                  <Text style={styles.sheetRowMeta} numberOfLines={1}>
                    {property.locality}, {property.city}
                  </Text>
                  <Text style={styles.sheetRowPrice}>
                    {formatShortPrice(property.price)}
                    {property.listing_type === "rent" ? " /mo" : ""}
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.faint} />
              </Pressable>
            ))}
            {visible.length === 0 ? (
              <Text style={styles.sheetEmpty}>No listings in this view yet.</Text>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      <LocationSheet
        visible={citySheet}
        selectedCity={city}
        onSelect={(next) => {
          setCity(next);
          setSelectedId(null);
        }}
        onClose={() => setCitySheet(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.primaryDeep,
  },
  introLayer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.primaryDeep,
    zIndex: 10,
  },
  globe: {
    backgroundColor: colors.primaryDeep,
  },
  introCaption: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 68,
    alignItems: "center",
    gap: 5,
  },
  introCaptionText: {
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: 4,
    color: colors.white,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 8,
  },
  introCaptionSub: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.4,
    color: "rgba(255,255,255,0.82)",
  },
  skipButton: {
    position: "absolute",
    right: spacing.lg,
    backgroundColor: "rgba(10,27,46,0.55)",
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  skipText: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.white,
  },
  introPinWrap: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  introPinCore: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#E5484D",
    borderWidth: 2,
    borderColor: colors.white,
    ...shadow.raised,
  },
  introPinRing: {
    position: "absolute",
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "rgba(229,72,77,0.55)",
  },
  top: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    gap: 10,
    zIndex: 4,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 10,
    maxWidth: 230,
    ...shadow.raised,
  },
  locationText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: colors.ink,
    flexShrink: 1,
  },
  countPill: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
    backgroundColor: "rgba(24,25,28,0.88)",
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 9,
    ...shadow.soft,
  },
  countNumber: {
    fontSize: 12.5,
    fontWeight: "900",
    color: colors.white,
  },
  countLabel: {
    fontSize: 9,
    fontWeight: "600",
    color: "rgba(255,255,255,0.72)",
  },
  chipRow: {
    gap: 7,
    paddingRight: 8,
  },
  controls: {
    position: "absolute",
    right: spacing.lg,
    gap: 9,
    zIndex: 4,
  },
  control: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.raised,
  },
  controlActive: {
    backgroundColor: "#E5484D",
  },
  pinWrap: {
    alignItems: "center",
  },
  pin: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 1,
    backgroundColor: "#E5484D",
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  pinActive: {
    backgroundColor: "#B93A3E",
    borderColor: "#FFFFFF",
  },
  pinOwn: {
    backgroundColor: colors.goldSoft,
    borderColor: colors.goldDeep,
  },
  pinOwnText: {
    color: colors.goldDeep,
  },
  pinText: {
    fontSize: 11,
    fontWeight: "900",
    color: colors.white,
    letterSpacing: -0.2,
  },
  pinTextActive: {
    color: colors.white,
  },
  pinRent: {
    fontSize: 7.5,
    fontWeight: "700",
    color: "rgba(255,255,255,0.85)",
  },
  pinCaret: {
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
  pinCaretActive: {
    borderTopColor: "#B93A3E",
  },
  pinCaretOwn: {
    borderTopColor: colors.goldSoft,
  },
  emptyOverlay: {
    position: "absolute",
    left: spacing.xl,
    right: spacing.xl,
    top: "32%",
    alignItems: "center",
    zIndex: 4,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.md,
    ...shadow.raised,
    width: "100%",
  },
  promoBanner: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: 84,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    paddingVertical: 13,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    gap: 6,
    zIndex: 7,
    ...shadow.raised,
  },
  promoTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: colors.ink,
    textAlign: "center",
  },
  promoBrand: {
    color: colors.primary,
    textDecorationLine: "underline",
  },
  promoPoints: {
    fontSize: 10.5,
    fontWeight: "700",
    color: colors.body,
    textAlign: "center",
  },

  selectedCard: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
    flexDirection: "row",
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    overflow: "hidden",
    minHeight: 122,
    zIndex: 5,
    ...shadow.raised,
  },
  selectedImage: {
    width: 112,
    height: "100%",
    backgroundColor: colors.canvasDeep,
  },
  selectedBody: {
    flex: 1,
    padding: spacing.md,
    gap: 5,
  },
  selectedTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  selectedTitle: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 18,
    fontWeight: "800",
    color: colors.ink,
    letterSpacing: -0.3,
  },
  selectedLocation: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  selectedLocationText: {
    fontSize: 10.5,
    color: colors.muted,
    flexShrink: 1,
  },
  selectedMeta: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 1,
  },
  selectedPrice: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.ink,
    letterSpacing: -0.4,
  },
  selectedArea: {
    fontSize: 9.5,
    color: colors.faint,
    fontWeight: "600",
  },
  selectedFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
    paddingTop: 6,
    marginTop: 1,
    gap: 6,
  },
  selectedType: {
    fontSize: 9.5,
    color: colors.muted,
    fontWeight: "600",
    flex: 1,
  },
  openArrow: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sheet: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    height: 250,
    borderRadius: 18,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingTop: 12,
    zIndex: 8,
    ...shadow.raised,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
  },
  sheetTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flex: 1,
  },
  sheetDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#E5484D",
  },
  sheetTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.ink,
  },
  sheetCount: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.muted,
  },
  sheetList: {
    flex: 1,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(24,25,28,0.07)",
  },
  sheetThumb: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: colors.goldSoft,
  },
  sheetRowBody: {
    flex: 1,
    gap: 2,
  },
  sheetRowTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.ink,
  },
  sheetRowMeta: {
    fontSize: 10,
    color: colors.muted,
  },
  sheetRowPrice: {
    fontSize: 11,
    fontWeight: "900",
    color: "#E5484D",
  },
  sheetEmpty: {
    fontSize: 12,
    color: colors.muted,
    textAlign: "center",
    paddingTop: 24,
  },
});
