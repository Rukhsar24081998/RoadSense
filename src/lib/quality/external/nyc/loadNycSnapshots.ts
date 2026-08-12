import type { Nyc311SnapshotRecord } from "@/lib/quality/external/nyc/normalize311Pothole";
import type { NycPavementSnapshotRecord } from "@/lib/quality/external/nyc/normalizePavementRating";
import type { BBox } from "@/lib/quality/external/bbox";
import { NYC_COVERAGE_BBOX } from "@/lib/quality/external/nyc/constants";

import pavementSnapshot from "../../../../../data/datasets/nyc/pavement-ratings.snapshot.json";
import potholeSnapshot from "../../../../../data/datasets/nyc/street-condition-potholes.snapshot.json";
import nycManifest from "../../../../../data/datasets/nyc/manifest.json";

export type NycSnapshotBundle = {
  regionId: string;
  coverageBbox: BBox;
  retrievedAt: string;
  attribution: string;
  pavementRecords: NycPavementSnapshotRecord[];
  potholeRecords: Nyc311SnapshotRecord[];
};

type SnapshotFile<T> = {
  records?: T[];
  retrievedAt?: string;
};

type ManifestFile = {
  regionId?: string;
  coverageBbox?: number[];
  retrievedAt?: string;
  attribution?: string;
};

/**
 * Load bundled NYC snapshots (static import — no runtime SODA).
 * Returns empty arrays on malformed snapshots rather than throwing into the UI.
 */
export function loadNycSnapshotBundle(): NycSnapshotBundle {
  const manifest = nycManifest as ManifestFile;
  const pavement = pavementSnapshot as SnapshotFile<NycPavementSnapshotRecord>;
  const potholes = potholeSnapshot as SnapshotFile<Nyc311SnapshotRecord>;

  const bbox = parseBbox(manifest.coverageBbox) ?? NYC_COVERAGE_BBOX;

  return {
    regionId: typeof manifest.regionId === "string" ? manifest.regionId : "nyc",
    coverageBbox: bbox,
    retrievedAt:
      (typeof manifest.retrievedAt === "string" && manifest.retrievedAt) ||
      (typeof pavement.retrievedAt === "string" && pavement.retrievedAt) ||
      new Date(0).toISOString(),
    attribution:
      typeof manifest.attribution === "string"
        ? manifest.attribution
        : "NYC Open Data (Street Pavement Ratings, 311 Service Requests)",
    pavementRecords: Array.isArray(pavement.records) ? pavement.records : [],
    potholeRecords: Array.isArray(potholes.records) ? potholes.records : [],
  };
}

function parseBbox(raw: number[] | undefined): BBox | null {
  if (!Array.isArray(raw) || raw.length !== 4) {
    return null;
  }
  const nums = raw.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) {
    return null;
  }
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}
