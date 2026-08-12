import {
  buildCumulativeRoute,
  nearestPointOnRoute,
  type CumulativeRoute,
} from "@/lib/quality/geoDistance";
import type { LonLat } from "@/types/geo";
import type { RoadSegment } from "@/types/roadQuality";
import type { RouteSummary } from "@/types/route";
import type { RouteProgress } from "@/lib/navigation/types";

/**
 * Build a cumulative geometry ladder for snapping.
 * Prefers RouteSummary.geometry; returns null if unusable.
 */
export function buildRouteLadder(route: RouteSummary): CumulativeRoute | null {
  return buildCumulativeRoute(route.geometry);
}

/**
 * Map geometry arc-length meters onto the OSRM distance axis.
 */
export function geometryMetersToRouteMeters(
  geometryMeters: number,
  geometryTotalMeters: number,
  routeDistanceMeters: number,
): number {
  if (!Number.isFinite(geometryMeters) || !Number.isFinite(geometryTotalMeters)) {
    return 0;
  }
  if (geometryTotalMeters <= 0 || routeDistanceMeters <= 0) {
    return Math.max(0, geometryMeters);
  }
  const scaled = (geometryMeters / geometryTotalMeters) * routeDistanceMeters;
  return Math.min(Math.max(0, scaled), routeDistanceMeters);
}

/**
 * Find the computational segment containing progressMeters.
 * Uses [from, to) except the last segment which is closed on the right.
 */
export function findCurrentSegment(
  segments: RoadSegment[],
  progressMeters: number,
): RoadSegment | null {
  if (segments.length === 0) {
    return null;
  }

  const ordered = [...segments].sort((a, b) => a.fromMeters - b.fromMeters);
  const last = ordered[ordered.length - 1]!;

  for (const segment of ordered) {
    if (segment === last) {
      if (progressMeters >= segment.fromMeters && progressMeters <= segment.toMeters) {
        return segment;
      }
      continue;
    }
    if (progressMeters >= segment.fromMeters && progressMeters < segment.toMeters) {
      return segment;
    }
  }

  if (progressMeters < ordered[0]!.fromMeters) {
    return ordered[0]!;
  }
  return last;
}

export type ComputeRouteProgressInput = {
  route: RouteSummary;
  ladder: CumulativeRoute;
  position: LonLat;
  segments: RoadSegment[];
};

/**
 * GPS → nearest route point → progressMeters / remaining / current segment.
 */
export function computeRouteProgress(input: ComputeRouteProgressInput): RouteProgress {
  const { route, ladder, position, segments } = input;
  const nearest = nearestPointOnRoute(ladder, position);
  const progressMeters = geometryMetersToRouteMeters(
    nearest.meters,
    ladder.totalMeters,
    route.distanceMeters,
  );
  const remainingMeters = Math.max(0, route.distanceMeters - progressMeters);
  const fraction =
    route.distanceMeters > 0 ? Math.min(1, Math.max(0, progressMeters / route.distanceMeters)) : 0;
  const currentSegment = findCurrentSegment(segments, progressMeters);

  return {
    progressMeters,
    remainingMeters,
    fraction,
    distanceToRouteMeters: nearest.distanceMeters,
    snappedPoint: nearest.point,
    currentSegment,
    currentSegmentId: currentSegment?.id ?? null,
  };
}
