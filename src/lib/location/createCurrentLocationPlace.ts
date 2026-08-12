import type { GeolocationFix } from "@/lib/providers/geolocation/types";
import type { Place } from "@/types/place";

/**
 * Build a Place for Planning origin from a GPS fix.
 * Optional reverse Place supplies human-readable context (never invents POIs).
 */
export function createCurrentLocationPlace(
  fix: GeolocationFix,
  reversePlace?: Place | null,
): Place {
  const { lon, lat } = fix.coordinates;
  const contextParts = [
    reversePlace?.label && reversePlace.label !== "Your current location"
      ? reversePlace.label
      : null,
    reversePlace?.context ?? null,
  ].filter((part): part is string => Boolean(part && part.trim()));

  const uniqueContext = [...new Set(contextParts.map((part) => part.trim()))].join(", ");

  return {
    id: `geolocation:${lat.toFixed(5)},${lon.toFixed(5)}`,
    label: "Your current location",
    coordinates: { lat, lng: lon },
    context: uniqueContext || undefined,
    country: reversePlace?.country,
    region: reversePlace?.region,
    bbox: reversePlace?.bbox,
    source: "geolocation",
  };
}

export function formatGeolocationUserMessage(error: { kind: string; message: string }): string {
  switch (error.kind) {
    case "permission_denied":
      return "Location permission denied. You can still search for a starting point manually.";
    case "unavailable":
      return "Could not find your location. Try again, or search for a starting point.";
    case "timeout":
      return "Finding your location took too long. Try again, or search manually.";
    case "unsupported":
      return "This browser cannot share your location. Search for a starting point instead.";
    default:
      return error.message || "Could not use your current location.";
  }
}
