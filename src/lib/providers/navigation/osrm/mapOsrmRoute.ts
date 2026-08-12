import type { LonLat } from "@/types/geo";
import type { Place } from "@/types/place";
import type { NavigationStep, RouteSummary } from "@/types/route";

export type OsrmStepManeuver = {
  type?: string;
  modifier?: string;
  location?: [number, number];
  exit?: number;
  bearing_before?: number;
  bearing_after?: number;
};

export type OsrmRouteStep = {
  distance?: number;
  duration?: number;
  name?: string;
  ref?: string;
  rotary_name?: string;
  maneuver?: OsrmStepManeuver;
};

export type OsrmRouteLeg = {
  steps?: OsrmRouteStep[];
};

export type OsrmRouteResponse = {
  code: string;
  message?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry?: {
      type: string;
      coordinates: [number, number][];
    };
    legs?: OsrmRouteLeg[];
  }>;
};

/**
 * Convert GeoJSON [lon, lat] pairs into RoadSense line coordinates.
 */
export function mapOsrmGeometry(coordinates: [number, number][] | undefined): LonLat[] {
  if (!coordinates || coordinates.length < 2) {
    return [];
  }

  const points: LonLat[] = [];
  for (const pair of coordinates) {
    if (!Array.isArray(pair) || pair.length < 2) {
      continue;
    }
    const lon = pair[0];
    const lat = pair[1];
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      continue;
    }
    points.push({ lon, lat });
  }

  return points.length >= 2 ? points : [];
}

/**
 * Flatten OSRM legs[].steps into NavigationStep[].
 * Returns undefined when steps were not requested / not present — never invents maneuvers.
 */
export function mapOsrmNavigationSteps(
  legs: OsrmRouteLeg[] | undefined,
): NavigationStep[] | undefined {
  if (!legs || legs.length === 0) {
    return undefined;
  }

  const steps: NavigationStep[] = [];
  let index = 0;

  for (const leg of legs) {
    for (const raw of leg.steps ?? []) {
      const mapped = mapOneOsrmStep(raw, index);
      if (!mapped) {
        continue;
      }
      steps.push(mapped);
      index += 1;
    }
  }

  return steps.length > 0 ? steps : undefined;
}

function mapOneOsrmStep(raw: OsrmRouteStep, index: number): NavigationStep | null {
  const type = raw.maneuver?.type?.trim();
  if (!type) {
    return null;
  }

  const locationPair = raw.maneuver?.location;
  if (!locationPair || locationPair.length < 2) {
    return null;
  }
  const lon = locationPair[0];
  const lat = locationPair[1];
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    return null;
  }

  const distanceMeters = Number.isFinite(raw.distance) ? Number(raw.distance) : 0;
  const durationSeconds = Number.isFinite(raw.duration) ? Number(raw.duration) : 0;
  const name = typeof raw.name === "string" ? raw.name : "";
  const ref = typeof raw.ref === "string" && raw.ref.trim() ? raw.ref.trim() : undefined;
  const roadName = (name.trim() || ref) ?? undefined;
  const modifier = raw.maneuver?.modifier?.trim();
  const exit =
    typeof raw.maneuver?.exit === "number" && Number.isFinite(raw.maneuver.exit)
      ? raw.maneuver.exit
      : undefined;
  const rotaryName =
    typeof raw.rotary_name === "string" && raw.rotary_name.trim()
      ? raw.rotary_name.trim()
      : undefined;

  return {
    index,
    distanceMeters,
    durationSeconds,
    name,
    ...(roadName ? { roadName } : {}),
    maneuverType: type,
    ...(modifier ? { maneuverModifier: modifier } : {}),
    location: { lon, lat },
    ...(exit != null ? { exit } : {}),
    ...(rotaryName ? { rotaryName } : {}),
  };
}

function buildRouteId(
  origin: Place,
  destination: Place,
  distance: number,
  duration: number,
  index: number,
): string {
  return `osrm:${origin.id}:${destination.id}:${Math.round(distance)}:${Math.round(duration)}:${index}`;
}

function mapSingleOsrmRoute(params: {
  raw: NonNullable<OsrmRouteResponse["routes"]>[number];
  origin: Place;
  destination: Place;
  index: number;
}): RouteSummary | null {
  const { raw, origin, destination, index } = params;

  const geometry = mapOsrmGeometry(raw.geometry?.coordinates);
  if (geometry.length < 2) {
    return null;
  }

  if (!Number.isFinite(raw.distance) || !Number.isFinite(raw.duration)) {
    return null;
  }

  const steps = mapOsrmNavigationSteps(raw.legs);

  return {
    id: buildRouteId(origin, destination, raw.distance, raw.duration, index),
    distanceMeters: raw.distance,
    durationSeconds: raw.duration,
    geometry,
    origin,
    destination,
    source: "osrm",
    ...(steps ? { steps } : {}),
  };
}

/**
 * Map all valid OSRM routes. Skips malformed alternatives when at least one valid route exists.
 * Sorted by ascending duration (RoadSense "fastest" label).
 */
export function mapOsrmRoutes(params: {
  response: OsrmRouteResponse;
  origin: Place;
  destination: Place;
}): RouteSummary[] {
  const { response, origin, destination } = params;

  if (response.code === "NoRoute") {
    throw new OsrmNoRouteError(response.message ?? "No route found between these places.");
  }

  if (response.code !== "Ok") {
    throw new OsrmProviderError(
      response.message ?? `OSRM routing failed (${response.code}).`,
      response.code,
    );
  }

  if (!response.routes || response.routes.length === 0) {
    throw new OsrmNoRouteError("No route found between these places.");
  }

  const routes: RouteSummary[] = [];
  response.routes.forEach((raw, index) => {
    const mapped = mapSingleOsrmRoute({ raw, origin, destination, index });
    if (mapped) {
      routes.push(mapped);
    }
  });

  if (routes.length === 0) {
    throw new OsrmProviderError("OSRM returned incomplete route geometry.", "InvalidGeometry");
  }

  return [...routes].sort((a, b) => a.durationSeconds - b.durationSeconds);
}

/**
 * Map the primary (fastest after sort) OSRM route — Phase 3 compatibility.
 */
export function mapOsrmRoute(params: {
  response: OsrmRouteResponse;
  origin: Place;
  destination: Place;
}): RouteSummary {
  const routes = mapOsrmRoutes(params);
  const route = routes[0];
  if (!route) {
    throw new OsrmNoRouteError("No route found between these places.");
  }
  return route;
}

export class OsrmNoRouteError extends Error {
  readonly code = "NoRoute" as const;

  constructor(message: string) {
    super(message);
    this.name = "OsrmNoRouteError";
  }
}

export class OsrmProviderError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = "OsrmProviderError";
    this.code = code;
  }
}
