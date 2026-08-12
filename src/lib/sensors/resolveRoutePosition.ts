import { buildCumulativeRoute, nearestPointOnRoute } from "@/lib/quality/geoDistance";
import type { LineStringCoordinates } from "@/types/geo";
import type { RoughnessEvent, SensorPipelineOptions } from "@/types/sensor";
import { DEFAULT_SENSOR_PIPELINE_OPTIONS } from "@/types/sensor";

export type RouteAssociationResult = {
  events: RoughnessEvent[];
  associatedCount: number;
  unassociatedCount: number;
};

/**
 * Associate clustered events to route-relative meters.
 * Events farther than maxSnapMeters remain unassociated (not forced onto the route).
 */
export function resolveRoutePositions(
  events: RoughnessEvent[],
  geometry: LineStringCoordinates,
  options: Partial<SensorPipelineOptions> = {},
): RouteAssociationResult {
  const opts = { ...DEFAULT_SENSOR_PIPELINE_OPTIONS, ...options };
  const cumulative = buildCumulativeRoute(geometry);

  if (!cumulative) {
    return {
      events: events.map((event) => ({
        ...event,
        associated: false,
        routeMeters: null,
        fromMeters: null,
        toMeters: null,
        snapDistanceMeters: null,
      })),
      associatedCount: 0,
      unassociatedCount: events.length,
    };
  }

  let associatedCount = 0;
  let unassociatedCount = 0;

  const resolved = events.map((event) => {
    const nearest = nearestPointOnRoute(cumulative, { lon: event.lon, lat: event.lat });
    if (nearest.distanceMeters > opts.maxSnapMeters) {
      unassociatedCount += 1;
      return {
        ...event,
        associated: false,
        routeMeters: null,
        fromMeters: null,
        toMeters: null,
        snapDistanceMeters: nearest.distanceMeters,
      };
    }

    let halfWidth = opts.meterHalfWidth;
    if (event.accuracyM !== null && event.accuracyM > opts.poorAccuracyMeters) {
      halfWidth += opts.poorAccuracyHalfWidthExtra;
    }

    associatedCount += 1;
    return {
      ...event,
      associated: true,
      routeMeters: nearest.meters,
      fromMeters: Math.max(0, nearest.meters - halfWidth),
      toMeters: Math.min(cumulative.totalMeters, nearest.meters + halfWidth),
      snapDistanceMeters: nearest.distanceMeters,
    };
  });

  return { events: resolved, associatedCount, unassociatedCount };
}
