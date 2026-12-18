const EARTH_RADIUS_KM = 6371;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates straight-line great-circle distance in kilometers using the Haversine formula.
 * Note: This is straight-line distance, not actual road travel distance.
 */
export function haversineDistanceKm(coordsA, coordsB) {
  if (!Array.isArray(coordsA) || !Array.isArray(coordsB) || coordsA.length !== 2 || coordsB.length !== 2) {
    return null;
  }

  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;
  if (![lng1, lat1, lng2, lat2].every(Number.isFinite)) {
    return null;
  }

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

export function normalizeLngLatInput({ longitude, latitude, lng, lat }) {
  const finalLng = lng ?? longitude;
  const finalLat = lat ?? latitude;
  if (finalLng === undefined || finalLat === undefined) return null;
  const numLng = Number(finalLng);
  const numLat = Number(finalLat);
  if (
    !Number.isFinite(numLng) ||
    !Number.isFinite(numLat) ||
    numLng < -180 ||
    numLng > 180 ||
    numLat < -90 ||
    numLat > 90
  ) {
    return null;
  }
  return [numLng, numLat];
}

export function getBoundingBox(coords, radiusKm = 150) {
  if (!Array.isArray(coords) || coords.length !== 2) return null;
  const [lng, lat] = coords;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  const latDelta = Number(radiusKm) / 111.0;
  const cosLat = Math.max(0.01, Math.cos(toRadians(lat)));
  const lngDelta = Number(radiusKm) / (111.0 * cosLat);
  return {
    minLat: Math.max(-90, lat - latDelta),
    maxLat: Math.min(90, lat + latDelta),
    minLng: Math.max(-180, lng - lngDelta),
    maxLng: Math.min(180, lng + lngDelta),
  };
}
