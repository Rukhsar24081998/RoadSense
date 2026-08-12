import type { Place } from "@/types/place";

export type TripValidationResult =
  { ok: true } | { ok: false; reason: "missing_origin" | "missing_destination" | "same_place" };

/**
 * Validate that origin and destination are ready for a route request.
 */
export function validateTripEndpoints(
  origin: Place | null,
  destination: Place | null,
): TripValidationResult {
  if (!origin) {
    return { ok: false, reason: "missing_origin" };
  }
  if (!destination) {
    return { ok: false, reason: "missing_destination" };
  }

  const sameId = origin.id === destination.id;
  const sameCoords =
    Math.abs(origin.coordinates.lat - destination.coordinates.lat) < 1e-6 &&
    Math.abs(origin.coordinates.lng - destination.coordinates.lng) < 1e-6;

  if (sameId || sameCoords) {
    return { ok: false, reason: "same_place" };
  }

  return { ok: true };
}

export function tripValidationMessage(
  reason: Exclude<TripValidationResult, { ok: true }>["reason"],
): string {
  switch (reason) {
    case "missing_origin":
      return "Select an origin to continue.";
    case "missing_destination":
      return "Select a destination to continue.";
    case "same_place":
      return "Origin and destination must be different places.";
  }
}
