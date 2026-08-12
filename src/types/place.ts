import type { LatLng } from "@/types/geo";

/**
 * Normalized place result from geocoding / place search.
 * Mapping-provider-specific payloads must be adapted into this shape.
 */
export type PlaceSource = "nominatim" | "geolocation";

export type Place = {
  id: string;
  /** Primary display name (e.g. city or landmark). */
  label: string;
  coordinates: LatLng;
  /** Secondary human-readable context (region, country, etc.). */
  context?: string;
  country?: string;
  region?: string;
  /** Optional bounding box: [west, south, east, north] */
  bbox?: [number, number, number, number];
  source: PlaceSource;
};
