import type { LatLng, LineStringCoordinates, LonLat } from "@/types/geo";
import type { Place } from "@/types/place";

export type RouteSource = "osrm";

/**
 * One OSRM RouteStep mapped for Navigation Mode turn guidance.
 * Optional on RouteSummary — absence means no turn-by-turn (legacy / no steps).
 * Never invent steps; only retain fields needed for HUD guidance.
 */
export type NavigationStep = {
  /** Stable index within this route's flattened leg steps. */
  index: number;
  /** Travel distance from this maneuver to the next step (OSRM step.distance). */
  distanceMeters: number;
  durationSeconds: number;
  /** OSRM step.name (may be empty). */
  name: string;
  /** Prefer name / ref for display when present. */
  roadName?: string;
  /** OSRM StepManeuver.type (e.g. turn, depart, arrive, roundabout). */
  maneuverType: string;
  /** OSRM StepManeuver.modifier when present (e.g. left, slight right). */
  maneuverModifier?: string;
  /** Maneuver location [lon, lat] from OSRM. */
  location: LonLat;
  /** Roundabout/rotary exit number when OSRM provides it. */
  exit?: number;
  /** Named rotary when OSRM provides rotary_name. */
  rotaryName?: string;
};

/**
 * Provider-agnostic route model used by UI and analysis layers.
 * Open routing providers (e.g. OSRM) must map into this shape.
 * Geometry is preserved at full overview resolution for later road-quality analysis.
 */
export type RouteSummary = {
  id: string;
  distanceMeters: number;
  durationSeconds: number;
  geometry: LineStringCoordinates;
  origin: Place;
  destination: Place;
  source: RouteSource;
  /**
   * Turn-by-turn steps for this route only (same RouteSummary identity/geometry).
   * Alternatives must carry their own steps — never reuse another route's maneuvers.
   */
  steps?: NavigationStep[];
};

export type RouteRequest = {
  origin: LatLng;
  destination: LatLng;
  /** Request alternate routes when the provider supports them (later phase). */
  alternatives?: boolean;
};

export type RouteResult = {
  routes: RouteSummary[];
};

export type RouteRequestWithPlaces = {
  origin: Place;
  destination: Place;
  alternatives?: boolean;
};
