import {
  buildCumulativeRoute,
  sliceGeometryByMeters,
  type CumulativeRoute,
} from "@/lib/quality/geoDistance";
import type { LonLat } from "@/types/geo";
import type { RouteSummary } from "@/types/route";

export type NavigationRouteSplit = {
  completed: LonLat[];
  remaining: LonLat[];
  /** Geometry meters corresponding to progressMeters on the OSRM axis. */
  geometryProgressMeters: number;
};

/**
 * Map OSRM-axis progressMeters onto the geometry cumulative ladder.
 */
export function routeMetersToGeometryMeters(
  progressMeters: number,
  routeDistanceMeters: number,
  geometryTotalMeters: number,
): number {
  if (!Number.isFinite(progressMeters) || progressMeters <= 0) {
    return 0;
  }
  if (!Number.isFinite(routeDistanceMeters) || routeDistanceMeters <= 0) {
    return Math.min(Math.max(0, progressMeters), geometryTotalMeters);
  }
  if (!Number.isFinite(geometryTotalMeters) || geometryTotalMeters <= 0) {
    return 0;
  }
  return Math.min(
    geometryTotalMeters,
    Math.max(0, (progressMeters / routeDistanceMeters) * geometryTotalMeters),
  );
}

/**
 * Split existing route geometry into completed (behind) and remaining (ahead)
 * for navigation presentation. Does not mutate RouteSummary.
 */
export function splitRouteGeometryByProgress(input: {
  route: RouteSummary;
  progressMeters: number;
  ladder?: CumulativeRoute | null;
}): NavigationRouteSplit | null {
  const { route, progressMeters } = input;
  const ladder = input.ladder ?? buildCumulativeRoute(route.geometry);
  if (!ladder) {
    return null;
  }

  const geometryProgressMeters = routeMetersToGeometryMeters(
    progressMeters,
    route.distanceMeters,
    ladder.totalMeters,
  );

  const completed = sliceGeometryByMeters(ladder, 0, geometryProgressMeters);
  const remaining = sliceGeometryByMeters(ladder, geometryProgressMeters, ladder.totalMeters);

  return {
    completed,
    remaining,
    geometryProgressMeters,
  };
}

/**
 * Build a short LineString from the live GPS fix to the snapped route point.
 * Used only for off-route presentation.
 */
export function buildOffRouteConnector(from: LonLat, to: LonLat): LonLat[] {
  return [from, to];
}
