import type { LonLat } from "@/types/geo";

/** [west, south, east, north] in WGS84 degrees. */
export type BBox = readonly [number, number, number, number];

export function bboxContainsPoint(bbox: BBox, point: LonLat): boolean {
  const [west, south, east, north] = bbox;
  return point.lon >= west && point.lon <= east && point.lat >= south && point.lat <= north;
}

/**
 * True when any route vertex falls inside the bbox.
 *
 * Intentionally does NOT use whole-route AABB overlap: a US→India (or similar)
 * long-haul AABB can span NYC without any vertex (or road segment) being there,
 * which would incorrectly force the NYC-only quality path and blank out prototype.
 */
export function routeIntersectsBbox(geometry: LonLat[], bbox: BBox): boolean {
  if (!geometry || geometry.length === 0) {
    return false;
  }

  for (const point of geometry) {
    if (!point || !Number.isFinite(point.lon) || !Number.isFinite(point.lat)) {
      continue;
    }
    if (bboxContainsPoint(bbox, point)) {
      return true;
    }
  }

  return false;
}
