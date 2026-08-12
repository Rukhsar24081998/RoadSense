import {
  NYC_PAVEMENT_DATASET_ID,
  NYC_PAVEMENT_SOURCE_LABEL,
  NYC_PAVEMENT_TRUST,
} from "@/lib/quality/external/nyc/constants";
import { parseNycTimestamp } from "@/lib/quality/external/nyc/parseNycTimestamp";
import type { LonLat } from "@/types/geo";
import type { ObservationSeverity, RoadQualityObservation } from "@/types/roadQuality";

export type NycPavementSnapshotRecord = {
  oftcode?: string;
  boroughname?: string;
  onstreetna?: string;
  fromstreet?: string;
  tostreetna?: string;
  systemrating?: number;
  inspection?: string;
  lines?: number[][][];
};

export type NycPavementNormalizeResult =
  | {
      ok: true;
      observation: Omit<RoadQualityObservation, "fromMeters" | "toMeters" | "segmentId"> & {
        lines: LonLat[][];
        originalRating: number;
      };
    }
  | { ok: false; reason: string };

/**
 * Map NYC DOT 1–10 pavement rating → RoadSense observation fields.
 * Does NOT produce a RoadSense 0–100 score.
 *
 * Fair (4–7.99) / Poor (1–3) → adverse rough_surface.
 * Good (≥ 8) and invalid ratings are omitted.
 */
export function mapPavementRatingToSeverity(
  rating: number,
): { severity: ObservationSeverity; bandLabel: "Poor" | "Fair" } | null {
  if (!Number.isFinite(rating) || rating < 1 || rating >= 8) {
    return null;
  }
  if (rating <= 3) {
    return { severity: "high", bandLabel: "Poor" };
  }
  return { severity: "medium", bandLabel: "Fair" };
}

export function normalizeNycPavementRecord(
  record: NycPavementSnapshotRecord,
): NycPavementNormalizeResult {
  const oftcode = typeof record.oftcode === "string" ? record.oftcode.trim() : "";
  if (!oftcode) {
    return { ok: false, reason: "missing oftcode" };
  }

  const rating = Number(record.systemrating);
  const mapped = mapPavementRatingToSeverity(rating);
  if (!mapped) {
    return { ok: false, reason: "invalid or non-adverse rating" };
  }

  const inspection = typeof record.inspection === "string" ? record.inspection.trim() : "";
  const observedAt = parseNycTimestamp(inspection);
  if (!observedAt) {
    return { ok: false, reason: "missing or invalid inspection date" };
  }

  const lines = parseLines(record.lines);
  if (lines.length === 0) {
    return { ok: false, reason: "missing coordinates" };
  }

  const street = record.onstreetna?.trim() || "street";
  const from = record.fromstreet?.trim();
  const to = record.tostreetna?.trim();
  const span = from && to ? ` (${from}–${to})` : "";
  const borough = record.boroughname?.trim();

  const summary = [
    `NYC DOT pavement rating ${rating.toFixed(2)} (${mapped.bandLabel}) on ${street}${span}`,
    borough ? borough : null,
    `inspected ${observedAt.slice(0, 10)}`,
    `oftcode=${oftcode}`,
    `dataset=${NYC_PAVEMENT_DATASET_ID}`,
    `originalRating=${rating}`,
  ]
    .filter(Boolean)
    .join("; ");

  return {
    ok: true,
    observation: {
      id: `nyc-pavement:${oftcode}:${observedAt.slice(0, 10)}`,
      kind: "rough_surface",
      severity: mapped.severity,
      summary,
      corridor: lines[0]?.map((p) => ({ lon: p.lon, lat: p.lat })),
      sourceKind: "dataset",
      sourceLabel: NYC_PAVEMENT_SOURCE_LABEL,
      observedAt,
      trust: NYC_PAVEMENT_TRUST,
      isPrototype: false,
      journeyId: `dataset:nyc-pavement:${oftcode}`,
      traceId: `nyc-pavement:${oftcode}`,
      lines,
      originalRating: rating,
    },
  };
}

function parseLines(raw: number[][][] | undefined): LonLat[][] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }
  const lines: LonLat[][] = [];
  for (const line of raw) {
    if (!Array.isArray(line)) continue;
    const points: LonLat[] = [];
    for (const coord of line) {
      if (!Array.isArray(coord) || coord.length < 2) continue;
      const lon = Number(coord[0]);
      const lat = Number(coord[1]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
      points.push({ lon, lat });
    }
    if (points.length >= 2) {
      lines.push(points);
    }
  }
  return lines;
}
