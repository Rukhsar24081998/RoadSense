import type { LonLat } from "@/types/geo";

const EARTH_RADIUS_M = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Great-circle distance between two WGS84 points (meters).
 */
export function haversineMeters(a: LonLat, b: LonLat): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLat = lat2 - lat1;
  const dLon = toRadians(b.lon - a.lon);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function interpolateLonLat(a: LonLat, b: LonLat, t: number): LonLat {
  const clamped = Math.min(1, Math.max(0, t));
  return {
    lon: a.lon + (b.lon - a.lon) * clamped,
    lat: a.lat + (b.lat - a.lat) * clamped,
  };
}

export type CumulativeRoute = {
  points: LonLat[];
  /** Cumulative distance at each vertex; cum[0] === 0. */
  cumulativeMeters: number[];
  totalMeters: number;
};

/**
 * Build cumulative arc-length along a polyline.
 * Degenerate / zero-length edges are skipped for distance but points are kept.
 */
export function buildCumulativeRoute(geometry: LonLat[]): CumulativeRoute | null {
  if (!geometry || geometry.length < 2) {
    return null;
  }

  const points: LonLat[] = [];
  const cumulativeMeters: number[] = [];
  let total = 0;

  for (let i = 0; i < geometry.length; i += 1) {
    const point = geometry[i];
    if (!point || !Number.isFinite(point.lon) || !Number.isFinite(point.lat)) {
      continue;
    }

    if (points.length === 0) {
      points.push(point);
      cumulativeMeters.push(0);
      continue;
    }

    const prev = points[points.length - 1]!;
    const step = haversineMeters(prev, point);
    if (step === 0) {
      // Keep coincident points out of the distance ladder.
      continue;
    }

    total += step;
    points.push(point);
    cumulativeMeters.push(total);
  }

  if (points.length < 2 || total <= 0) {
    return null;
  }

  return { points, cumulativeMeters, totalMeters: total };
}

/**
 * Point at `distanceMeters` along the cumulative polyline (clamped to ends).
 */
export function pointAtDistance(route: CumulativeRoute, distanceMeters: number): LonLat {
  const { points, cumulativeMeters, totalMeters } = route;
  const target = Math.min(Math.max(0, distanceMeters), totalMeters);

  if (target <= 0) {
    return points[0]!;
  }
  if (target >= totalMeters) {
    return points[points.length - 1]!;
  }

  for (let i = 1; i < cumulativeMeters.length; i += 1) {
    const startCum = cumulativeMeters[i - 1]!;
    const endCum = cumulativeMeters[i]!;
    if (target <= endCum) {
      const span = endCum - startCum;
      const t = span > 0 ? (target - startCum) / span : 0;
      return interpolateLonLat(points[i - 1]!, points[i]!, t);
    }
  }

  return points[points.length - 1]!;
}

export type NearestPointOnRoute = {
  /** Closest point on the polyline. */
  point: LonLat;
  /** Arc-length meters from route start to the closest point. */
  meters: number;
  /** Great-circle distance from query point to the polyline (meters). */
  distanceMeters: number;
};

/**
 * Nearest point on a cumulative route polyline (equirectangular segment projection).
 */
export function nearestPointOnRoute(route: CumulativeRoute, point: LonLat): NearestPointOnRoute {
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestPoint = route.points[0]!;
  let bestMeters = 0;

  for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1]!;
    const b = route.points[i]!;
    const projected = projectPointOntoSegment(point, a, b);
    const distance = haversineMeters(point, projected.point);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestPoint = projected.point;
      const segStart = route.cumulativeMeters[i - 1]!;
      const segEnd = route.cumulativeMeters[i]!;
      bestMeters = segStart + projected.t * (segEnd - segStart);
    }
  }

  return {
    point: bestPoint,
    meters: bestMeters,
    distanceMeters: bestDistance,
  };
}

function projectPointOntoSegment(
  point: LonLat,
  a: LonLat,
  b: LonLat,
): { point: LonLat; t: number } {
  const lat0 = ((a.lat + b.lat + point.lat) / 3) * (Math.PI / 180);
  const cosLat = Math.cos(lat0);
  const metersPerDegLat = 111_320;
  const metersPerDegLon = 111_320 * cosLat;

  const ax = a.lon * metersPerDegLon;
  const ay = a.lat * metersPerDegLat;
  const bx = b.lon * metersPerDegLon;
  const by = b.lat * metersPerDegLat;
  const px = point.lon * metersPerDegLon;
  const py = point.lat * metersPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq <= 0) {
    return { point: a, t: 0 };
  }

  let t = ((px - ax) * dx + (py - ay) * dy) / lengthSq;
  t = Math.min(1, Math.max(0, t));

  return {
    point: {
      lon: a.lon + (b.lon - a.lon) * t,
      lat: a.lat + (b.lat - a.lat) * t,
    },
    t,
  };
}

/**
 * Slice polyline geometry between fromMeters and toMeters, interpolating ends.
 */
export function sliceGeometryByMeters(
  route: CumulativeRoute,
  fromMeters: number,
  toMeters: number,
): LonLat[] {
  const from = Math.min(Math.max(0, fromMeters), route.totalMeters);
  const to = Math.min(Math.max(from, toMeters), route.totalMeters);

  if (to - from <= 0) {
    const point = pointAtDistance(route, from);
    return [point, point];
  }

  const result: LonLat[] = [pointAtDistance(route, from)];

  for (let i = 1; i < route.cumulativeMeters.length - 1; i += 1) {
    const cum = route.cumulativeMeters[i]!;
    if (cum > from && cum < to) {
      result.push(route.points[i]!);
    }
  }

  const end = pointAtDistance(route, to);
  const last = result[result.length - 1]!;
  if (last.lon !== end.lon || last.lat !== end.lat) {
    result.push(end);
  }

  if (result.length < 2) {
    result.push(end);
  }

  return result;
}
