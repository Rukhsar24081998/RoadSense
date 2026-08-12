import {
  NYC_311_DATASET_ID,
  NYC_311_SOURCE_LABEL,
  NYC_311_TRUST_OPEN,
  NYC_311_TRUST_PENDING,
} from "@/lib/quality/external/nyc/constants";
import { parseNycTimestamp } from "@/lib/quality/external/nyc/parseNycTimestamp";
import type { RoadQualityObservation } from "@/types/roadQuality";

export type Nyc311SnapshotRecord = {
  unique_key?: string;
  created_date?: string;
  closed_date?: string | null;
  complaint_type?: string;
  descriptor?: string;
  status?: string;
  borough?: string;
  latitude?: number;
  longitude?: number;
  incident_address?: string | null;
  street_name?: string | null;
};

export type Nyc311NormalizeResult =
  | {
      ok: true;
      observation: Omit<RoadQualityObservation, "fromMeters" | "toMeters" | "segmentId"> & {
        point: { lat: number; lon: number };
      };
    }
  | { ok: false; reason: string };

const ALLOWED_DESCRIPTORS = new Set(["pothole", "failed street repair", "cave-in"]);

/**
 * Normalize NYC 311 street-condition / pothole reports into evidence.
 * Lower trust than surveyed pavement ratings. Not confirmed pavement truth.
 */
export function normalizeNyc311Record(record: Nyc311SnapshotRecord): Nyc311NormalizeResult {
  const uniqueKey = typeof record.unique_key === "string" ? record.unique_key.trim() : "";
  if (!uniqueKey) {
    return { ok: false, reason: "missing unique_key" };
  }

  const complaintType = (record.complaint_type || "").trim();
  const descriptor = (record.descriptor || "").trim();
  if (!complaintType || !descriptor) {
    return { ok: false, reason: "invalid category" };
  }
  if (!ALLOWED_DESCRIPTORS.has(descriptor.toLowerCase()) && complaintType !== "Street Condition") {
    return { ok: false, reason: "invalid category" };
  }
  // Require Street Condition + known road-defect descriptor for this snapshot filter.
  if (complaintType !== "Street Condition" || !ALLOWED_DESCRIPTORS.has(descriptor.toLowerCase())) {
    return { ok: false, reason: "invalid category" };
  }

  const status = (record.status || "").trim();
  if (status.toLowerCase() === "closed") {
    return { ok: false, reason: "closed report excluded" };
  }

  const lat = Number(record.latitude);
  const lon = Number(record.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { ok: false, reason: "missing coordinates" };
  }

  const created = typeof record.created_date === "string" ? record.created_date.trim() : "";
  const observedAt = parseNycTimestamp(created);
  if (!observedAt) {
    return { ok: false, reason: "missing or invalid created_date" };
  }

  const trust = status.toLowerCase() === "open" ? NYC_311_TRUST_OPEN : NYC_311_TRUST_PENDING;

  const place =
    record.incident_address?.trim() ||
    record.street_name?.trim() ||
    record.borough?.trim() ||
    "reported location";

  const summary = [
    `Reported road-condition issue (${descriptor})`,
    place,
    `status=${status || "unknown"}`,
    `reported ${observedAt.slice(0, 10)}`,
    `unique_key=${uniqueKey}`,
    `dataset=${NYC_311_DATASET_ID}`,
  ].join("; ");

  return {
    ok: true,
    observation: {
      id: `nyc-311:${uniqueKey}`,
      kind: "other",
      severity: "medium",
      summary,
      location: { lat, lng: lon },
      sourceKind: "dataset",
      sourceLabel: NYC_311_SOURCE_LABEL,
      observedAt,
      trust,
      isPrototype: false,
      journeyId: `dataset:nyc-311:${uniqueKey}`,
      traceId: `nyc-311:${uniqueKey}`,
      point: { lat, lon },
    },
  };
}
