import type { LatLng } from "../types";

/** Approximate centre of a drawn plot. Used to keep pins and boundaries together. */
export function boundaryCentroid(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  const sum = points.reduce(
    (acc, point) => ({ latitude: acc.latitude + point.latitude, longitude: acc.longitude + point.longitude }),
    { latitude: 0, longitude: 0 }
  );
  return {
    latitude: sum.latitude / points.length,
    longitude: sum.longitude / points.length,
  };
}

/** A drawn boundary wins over a separately placed pin when showing a price tag. */
export function markerCoordinate(property: {
  latitude: number;
  longitude: number;
  boundary: LatLng[];
}): LatLng {
  if (property.boundary.length < 3) {
    return { latitude: property.latitude, longitude: property.longitude };
  }
  return boundaryCentroid(property.boundary) ?? {
    latitude: property.latitude,
    longitude: property.longitude,
  };
}
