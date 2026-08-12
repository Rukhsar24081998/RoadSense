import {
  buildCumulativeRoute,
  haversineMeters,
  pointAtDistance,
  type CumulativeRoute,
} from "@/lib/quality/geoDistance";
import type { LonLat } from "@/types/geo";
import type { RouteSummary } from "@/types/route";

export type RouteDiversityOptions = {
  minDurationDeltaSeconds: number;
  minDurationDeltaRatio: number;
  minDistanceDeltaMeters: number;
  minDistanceDeltaRatio: number;
  sampleCount: number;
  proximityMeters: number;
  maxOverlapFraction: number;
};

export const DEFAULT_ROUTE_DIVERSITY_OPTIONS = {
  minDurationDeltaSeconds: 3 * 60,
  minDurationDeltaRatio: 0.05,
  minDistanceDeltaMeters: 2000,
  minDistanceDeltaRatio: 0.03,
  sampleCount: 75,
  proximityMeters: 100,
  maxOverlapFraction: 0.85,
} as const satisfies RouteDiversityOptions;

/**
 * Keep the fastest route and alternatives that are meaningfully different.
 * Near-duplicates (high overlap + small metric deltas) are dropped.
 */
export function filterDiverseRoutes(
  routes: RouteSummary[],
  options: Partial<RouteDiversityOptions> = {},
): RouteSummary[] {
  if (routes.length === 0) {
    return [];
  }

  const opts = { ...DEFAULT_ROUTE_DIVERSITY_OPTIONS, ...options };
  const sorted = [...routes].sort((a, b) => a.durationSeconds - b.durationSeconds);
  const fastest = sorted[0]!;
  const kept: RouteSummary[] = [fastest];

  for (let i = 1; i < sorted.length; i += 1) {
    const candidate = sorted[i]!;
    if (isMeaningfullyDifferent(fastest, candidate, opts)) {
      kept.push(candidate);
    }
  }

  return kept;
}

export function isMeaningfullyDifferent(
  primary: RouteSummary,
  candidate: RouteSummary,
  options: Partial<RouteDiversityOptions> = {},
): boolean {
  const opts = { ...DEFAULT_ROUTE_DIVERSITY_OPTIONS, ...options };

  const durationDiverse = hasDurationDiversity(primary, candidate, opts);
  const distanceDiverse = hasDistanceDiversity(primary, candidate, opts);

  if (durationDiverse || distanceDiverse) {
    return true;
  }

  const overlap = estimateOverlapFraction(primary.geometry, candidate.geometry, opts);
  // Reject when overlap is high and metric deltas are small.
  return overlap <= opts.maxOverlapFraction;
}

function hasDurationDiversity(
  primary: RouteSummary,
  candidate: RouteSummary,
  opts: RouteDiversityOptions,
): boolean {
  const delta = Math.abs(candidate.durationSeconds - primary.durationSeconds);
  const threshold = Math.max(
    opts.minDurationDeltaSeconds,
    primary.durationSeconds * opts.minDurationDeltaRatio,
  );
  return delta >= threshold;
}

function hasDistanceDiversity(
  primary: RouteSummary,
  candidate: RouteSummary,
  opts: RouteDiversityOptions,
): boolean {
  const delta = Math.abs(candidate.distanceMeters - primary.distanceMeters);
  const threshold = Math.max(
    opts.minDistanceDeltaMeters,
    primary.distanceMeters * opts.minDistanceDeltaRatio,
  );
  return delta >= threshold;
}

/**
 * Fraction of candidate samples within proximityMeters of the primary polyline.
 */
export function estimateOverlapFraction(
  primaryGeometry: LonLat[],
  candidateGeometry: LonLat[],
  options: Partial<RouteDiversityOptions> = {},
): number {
  const opts = { ...DEFAULT_ROUTE_DIVERSITY_OPTIONS, ...options };
  const primary = buildCumulativeRoute(primaryGeometry);
  const candidate = buildCumulativeRoute(candidateGeometry);

  if (!primary || !candidate) {
    return 1;
  }

  const samples = sampleAlongRoute(candidate, opts.sampleCount);
  if (samples.length === 0) {
    return 1;
  }

  let nearCount = 0;
  for (const sample of samples) {
    if (distanceToPolylineMeters(sample, primary) <= opts.proximityMeters) {
      nearCount += 1;
    }
  }

  return nearCount / samples.length;
}

function sampleAlongRoute(route: CumulativeRoute, sampleCount: number): LonLat[] {
  const count = Math.max(2, Math.min(100, Math.round(sampleCount)));
  const samples: LonLat[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1);
    samples.push(pointAtDistance(route, t * route.totalMeters));
  }
  return samples;
}

function distanceToPolylineMeters(point: LonLat, route: CumulativeRoute): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < route.points.length; i += 1) {
    const a = route.points[i - 1]!;
    const b = route.points[i]!;
    best = Math.min(best, distanceToSegmentMeters(point, a, b));
  }
  return best;
}

/**
 * Approximate point-to-segment distance using local equirectangular projection.
 */
function distanceToSegmentMeters(point: LonLat, a: LonLat, b: LonLat): number {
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
    return haversineMeters(point, a);
  }

  let t = ((px - ax) * dx + (py - ay) * dy) / lengthSq;
  t = Math.min(1, Math.max(0, t));

  const closest: LonLat = {
    lon: a.lon + (b.lon - a.lon) * t,
    lat: a.lat + (b.lat - a.lat) * t,
  };

  return haversineMeters(point, closest);
}
