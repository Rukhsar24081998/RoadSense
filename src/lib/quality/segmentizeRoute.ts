import {
  buildCumulativeRoute,
  sliceGeometryByMeters,
  type CumulativeRoute,
} from "@/lib/quality/geoDistance";
import type { LonLat } from "@/types/geo";
import type { RoadSegment } from "@/types/roadQuality";

export type SegmentizeRouteOptions = {
  routeId: string;
  /**
   * Tessellation length in meters.
   * Affects how many segments are produced — not the identity key.
   * Identity remains fromMeters → toMeters.
   */
  targetLengthMeters?: number;
};

export const DEFAULT_SEGMENT_LENGTH_METERS = 500;

/**
 * Build a stable segment id from linear reference (not chunk index).
 */
export function buildSegmentId(routeId: string, fromMeters: number, toMeters: number): string {
  return `${routeId}:${Math.round(fromMeters)}-${Math.round(toMeters)}`;
}

/**
 * Split a route polyline into RoadSegments using cumulative arc-length.
 *
 * Boundaries are interpolated when they fall between vertices.
 * The final segment may be shorter than `targetLengthMeters`.
 */
export function segmentizeRoute(
  geometry: LonLat[],
  options: SegmentizeRouteOptions,
): RoadSegment[] {
  const targetLength = options.targetLengthMeters ?? DEFAULT_SEGMENT_LENGTH_METERS;
  if (!Number.isFinite(targetLength) || targetLength <= 0) {
    return [];
  }

  const cumulative = buildCumulativeRoute(geometry);
  if (!cumulative) {
    return [];
  }

  return segmentizeCumulativeRoute(cumulative, options.routeId, targetLength);
}

export function segmentizeCumulativeRoute(
  cumulative: CumulativeRoute,
  routeId: string,
  targetLengthMeters: number,
): RoadSegment[] {
  const { totalMeters } = cumulative;
  if (totalMeters <= 0 || targetLengthMeters <= 0) {
    return [];
  }

  const segments: RoadSegment[] = [];
  let from = 0;

  while (from < totalMeters - 1e-9) {
    const to = Math.min(totalMeters, from + targetLengthMeters);
    if (to <= from) {
      break;
    }

    const geometry = sliceGeometryByMeters(cumulative, from, to);
    const lengthMeters = to - from;

    if (geometry.length >= 2 && lengthMeters > 0) {
      segments.push({
        id: buildSegmentId(routeId, from, to),
        routeId,
        fromMeters: from,
        toMeters: to,
        geometry,
        lengthMeters,
        source: "route_derived",
      });
    }

    from = to;
  }

  return segments;
}

/**
 * Convert a fraction of route length into meters using a known total.
 */
export function fractionToMeters(fraction: number, totalMeters: number): number {
  if (!Number.isFinite(fraction) || !Number.isFinite(totalMeters) || totalMeters < 0) {
    return 0;
  }
  return Math.min(Math.max(0, fraction), 1) * totalMeters;
}
