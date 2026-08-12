import {
  associateCorridorToCumulative,
  associatePointToCumulative,
} from "@/lib/quality/external/associateToRoute";
import { routeIntersectsBbox, type BBox } from "@/lib/quality/external/bbox";
import { buildCumulativeRoute } from "@/lib/quality/geoDistance";
import type { LineStringCoordinates } from "@/types/geo";
import type { RoadQualityObservation } from "@/types/roadQuality";

export type ExternalObservationsForRouteInput = {
  routeId: string;
  geometry: LineStringCoordinates;
  distanceMeters: number;
};

/**
 * Minimal provider contract: external data → RoadQualityObservation[].
 * Does not score roads. Phase 9 fusion remains responsible for assessments.
 */
export interface ExternalRoadObservationProvider {
  readonly id: string;
  readonly displayName: string;
  readonly regionId: string;
  readonly coverageBbox: BBox;
  /**
   * True when the route geometry intersects this provider's coverage.
   * Outside coverage, observationsForRoute must return [].
   */
  coversRoute(geometry: LineStringCoordinates): boolean;
  observationsForRoute(input: ExternalObservationsForRouteInput): RoadQualityObservation[];
}

export type BuildExternalObservationsParams = {
  geometry: LineStringCoordinates;
  coverageBbox: BBox;
  corridors: Array<{
    lines: { lon: number; lat: number }[][];
    base: Omit<RoadQualityObservation, "fromMeters" | "toMeters" | "segmentId" | "corridor"> & {
      corridor?: LineStringCoordinates;
    };
  }>;
  points: Array<{
    point: { lon: number; lat: number };
    base: Omit<RoadQualityObservation, "fromMeters" | "toMeters" | "segmentId">;
  }>;
};

/**
 * Shared association helper used by region providers.
 */
export function associateExternalEvidenceToRoute(
  params: BuildExternalObservationsParams,
): RoadQualityObservation[] {
  if (!routeIntersectsBbox(params.geometry, params.coverageBbox)) {
    return [];
  }

  const cumulative = buildCumulativeRoute(params.geometry);
  if (!cumulative) {
    return [];
  }

  const out: RoadQualityObservation[] = [];
  const seen = new Set<string>();

  for (const item of params.corridors) {
    const association = associateCorridorToCumulative(item.lines, cumulative);
    if (!association) continue;
    if (seen.has(item.base.id)) continue;
    seen.add(item.base.id);
    out.push({
      ...item.base,
      fromMeters: association.fromMeters,
      toMeters: association.toMeters,
      location: association.location ?? item.base.location,
      corridor: association.corridor ?? item.base.corridor,
    });
  }

  for (const item of params.points) {
    const association = associatePointToCumulative(item.point, cumulative);
    if (!association) continue;
    if (seen.has(item.base.id)) continue;
    seen.add(item.base.id);
    out.push({
      ...item.base,
      fromMeters: association.fromMeters,
      toMeters: association.toMeters,
      location: association.location ?? item.base.location,
    });
  }

  return out;
}
