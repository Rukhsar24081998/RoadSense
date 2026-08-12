import {
  buildCumulativeRoute,
  nearestPointOnRoute,
  pointAtDistance,
  type CumulativeRoute,
} from "@/lib/quality/geoDistance";
import type { LatLng, LineStringCoordinates, LonLat } from "@/types/geo";

export type AssociatePointOptions = {
  maxSnapMeters: number;
  meterHalfWidth: number;
};

export type AssociateCorridorOptions = {
  maxSnapMeters: number;
  /** Minimum span when only one vertex snaps. */
  minSpanMeters: number;
};

export type RouteAssociation = {
  fromMeters: number;
  toMeters: number;
  location?: LatLng;
  corridor?: LineStringCoordinates;
};

const DEFAULT_POINT: AssociatePointOptions = {
  maxSnapMeters: 45,
  meterHalfWidth: 25,
};

const DEFAULT_CORRIDOR: AssociateCorridorOptions = {
  maxSnapMeters: 55,
  minSpanMeters: 20,
};

/**
 * Associate a point observation to route-relative meters.
 * Returns null when farther than maxSnapMeters (never force-associates).
 */
export function associatePointToRoute(
  point: LonLat,
  geometry: LineStringCoordinates,
  options: Partial<AssociatePointOptions> = {},
): RouteAssociation | null {
  const cumulative = buildCumulativeRoute(geometry);
  if (!cumulative) {
    return null;
  }
  return associatePointToCumulative(point, cumulative, options);
}

export function associatePointToCumulative(
  point: LonLat,
  cumulative: CumulativeRoute,
  options: Partial<AssociatePointOptions> = {},
): RouteAssociation | null {
  const opts = { ...DEFAULT_POINT, ...options };
  const nearest = nearestPointOnRoute(cumulative, point);
  if (nearest.distanceMeters > opts.maxSnapMeters) {
    return null;
  }
  const fromMeters = Math.max(0, nearest.meters - opts.meterHalfWidth);
  const toMeters = Math.min(cumulative.totalMeters, nearest.meters + opts.meterHalfWidth);
  if (toMeters < fromMeters) {
    return null;
  }
  return {
    fromMeters,
    toMeters,
    location: { lat: point.lat, lng: point.lon },
  };
}

/**
 * Associate a multi-line corridor to the portion of the active route it overlaps.
 * Projects vertices onto the route; uses min–max snapped meters within snap distance.
 */
export function associateCorridorToRoute(
  lines: LonLat[][],
  geometry: LineStringCoordinates,
  options: Partial<AssociateCorridorOptions> = {},
): RouteAssociation | null {
  const cumulative = buildCumulativeRoute(geometry);
  if (!cumulative) {
    return null;
  }
  return associateCorridorToCumulative(lines, cumulative, options);
}

export function associateCorridorToCumulative(
  lines: LonLat[][],
  cumulative: CumulativeRoute,
  options: Partial<AssociateCorridorOptions> = {},
): RouteAssociation | null {
  const opts = { ...DEFAULT_CORRIDOR, ...options };
  const snappedMeters: number[] = [];
  const snappedCorridor: LineStringCoordinates = [];

  for (const line of lines) {
    for (const vertex of line) {
      if (!vertex || !Number.isFinite(vertex.lon) || !Number.isFinite(vertex.lat)) {
        continue;
      }
      const nearest = nearestPointOnRoute(cumulative, vertex);
      if (nearest.distanceMeters <= opts.maxSnapMeters) {
        snappedMeters.push(nearest.meters);
        snappedCorridor.push({ lon: vertex.lon, lat: vertex.lat });
      }
    }
  }

  if (snappedMeters.length === 0) {
    return null;
  }

  let fromMeters = Math.min(...snappedMeters);
  let toMeters = Math.max(...snappedMeters);
  if (toMeters - fromMeters < opts.minSpanMeters) {
    const mid = (fromMeters + toMeters) / 2;
    fromMeters = Math.max(0, mid - opts.minSpanMeters / 2);
    toMeters = Math.min(cumulative.totalMeters, mid + opts.minSpanMeters / 2);
  }

  const midMeters = (fromMeters + toMeters) / 2;
  const midPoint = pointAtDistance(cumulative, midMeters);

  return {
    fromMeters,
    toMeters,
    location: { lat: midPoint.lat, lng: midPoint.lon },
    corridor: snappedCorridor.length >= 2 ? snappedCorridor : undefined,
  };
}
