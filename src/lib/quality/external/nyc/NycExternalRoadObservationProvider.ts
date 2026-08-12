import {
  associateExternalEvidenceToRoute,
  type ExternalObservationsForRouteInput,
  type ExternalRoadObservationProvider,
} from "@/lib/quality/external/ExternalRoadObservationProvider";
import { routeIntersectsBbox, type BBox } from "@/lib/quality/external/bbox";
import { NYC_COVERAGE_BBOX, NYC_REGION_ID } from "@/lib/quality/external/nyc/constants";
import { loadNycSnapshotBundle } from "@/lib/quality/external/nyc/loadNycSnapshots";
import { normalizeNyc311Record } from "@/lib/quality/external/nyc/normalize311Pothole";
import { normalizeNycPavementRecord } from "@/lib/quality/external/nyc/normalizePavementRating";
import type { LineStringCoordinates } from "@/types/geo";
import type { RoadQualityObservation } from "@/types/roadQuality";

export type NycExternalProviderOptions = {
  /** Inject snapshots in tests. */
  bundle?: ReturnType<typeof loadNycSnapshotBundle>;
};

/**
 * NYC snapshot-backed external observation provider.
 * Returns [] outside the NYC coverage bbox — never invents coverage.
 */
export class NycExternalRoadObservationProvider implements ExternalRoadObservationProvider {
  readonly id = "nyc-open-data-snapshots";
  readonly displayName = "NYC Open Data road-condition snapshots";
  readonly regionId = NYC_REGION_ID;
  readonly coverageBbox: BBox;

  private readonly bundle: ReturnType<typeof loadNycSnapshotBundle>;

  constructor(options: NycExternalProviderOptions = {}) {
    this.bundle = options.bundle ?? loadNycSnapshotBundle();
    this.coverageBbox = this.bundle.coverageBbox ?? NYC_COVERAGE_BBOX;
  }

  coversRoute(geometry: LineStringCoordinates): boolean {
    return routeIntersectsBbox(geometry, this.coverageBbox);
  }

  observationsForRoute(input: ExternalObservationsForRouteInput): RoadQualityObservation[] {
    if (!this.coversRoute(input.geometry)) {
      return [];
    }

    const corridors: Parameters<typeof associateExternalEvidenceToRoute>[0]["corridors"] = [];
    const points: Parameters<typeof associateExternalEvidenceToRoute>[0]["points"] = [];

    for (const record of this.bundle.pavementRecords) {
      const normalized = normalizeNycPavementRecord(record);
      if (!normalized.ok) continue;
      const { lines, originalRating: _rating, ...base } = normalized.observation;
      void _rating;
      corridors.push({ lines, base });
    }

    for (const record of this.bundle.potholeRecords) {
      const normalized = normalizeNyc311Record(record);
      if (!normalized.ok) continue;
      const { point, ...base } = normalized.observation;
      points.push({ point, base });
    }

    return associateExternalEvidenceToRoute({
      geometry: input.geometry,
      coverageBbox: this.coverageBbox,
      corridors,
      points,
    });
  }
}

export function createNycExternalRoadObservationProvider(
  options: NycExternalProviderOptions = {},
): ExternalRoadObservationProvider {
  return new NycExternalRoadObservationProvider(options);
}
