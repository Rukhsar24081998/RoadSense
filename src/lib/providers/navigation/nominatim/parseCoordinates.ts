/**
 * Parse and validate latitude / longitude values from provider payloads.
 */

export function parseCoordinate(value: string | number): number | null {
  const numeric = typeof value === "number" ? value : Number.parseFloat(value);
  if (!Number.isFinite(numeric)) {
    return null;
  }
  return numeric;
}

export function parseLatLng(
  latRaw: string | number,
  lonRaw: string | number,
): { lat: number; lng: number } | null {
  const lat = parseCoordinate(latRaw);
  const lng = parseCoordinate(lonRaw);

  if (lat === null || lng === null) {
    return null;
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }

  return { lat, lng };
}
