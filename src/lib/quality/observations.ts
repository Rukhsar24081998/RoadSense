import type {
  ObservationKind,
  ObservationSeverity,
  RoadQualityObservation,
} from "@/types/roadQuality";
import type { LatLng, LineStringCoordinates } from "@/types/geo";

export type ObservationInput = {
  id: string;
  kind: ObservationKind;
  severity: ObservationSeverity;
  summary: string;
  location?: LatLng;
  corridor?: LineStringCoordinates;
  fromMeters?: number;
  toMeters?: number;
  sourceKind: RoadQualityObservation["sourceKind"];
  sourceLabel: string;
  observedAt: string;
  trust: number;
  isPrototype: boolean;
  segmentId?: string;
  journeyId?: string;
  traceId?: string;
  sessionId?: string;
};

export type ObservationValidationResult =
  { ok: true; observation: RoadQualityObservation } | { ok: false; reason: string };

/**
 * Validate and normalize a road-quality observation.
 * Meter ranges are optional; when both present, from must be <= to and non-negative.
 */
export function validateObservation(input: ObservationInput): ObservationValidationResult {
  if (!input.id.trim()) {
    return { ok: false, reason: "Observation id is required." };
  }

  if (!input.summary.trim()) {
    return { ok: false, reason: "Observation summary is required." };
  }

  if (!Number.isFinite(input.trust) || input.trust < 0 || input.trust > 1) {
    return { ok: false, reason: "Observation trust must be between 0 and 1." };
  }

  if (!isIsoTimestamp(input.observedAt)) {
    return { ok: false, reason: "Observation observedAt must be an ISO-8601 timestamp." };
  }

  const hasFrom = input.fromMeters !== undefined;
  const hasTo = input.toMeters !== undefined;

  if (hasFrom !== hasTo) {
    return {
      ok: false,
      reason: "Observation meter range requires both fromMeters and toMeters, or neither.",
    };
  }

  if (hasFrom && hasTo) {
    const from = input.fromMeters!;
    const to = input.toMeters!;
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      return { ok: false, reason: "Observation meter range must be finite." };
    }
    if (from < 0 || to < 0) {
      return { ok: false, reason: "Observation meter range must be non-negative." };
    }
    if (to < from) {
      return { ok: false, reason: "Observation toMeters must be >= fromMeters." };
    }
  }

  const observation: RoadQualityObservation = {
    id: input.id,
    kind: input.kind,
    severity: input.severity,
    summary: input.summary,
    sourceKind: input.sourceKind,
    sourceLabel: input.sourceLabel,
    observedAt: input.observedAt,
    trust: input.trust,
    isPrototype: input.isPrototype,
  };

  if (input.location) {
    observation.location = input.location;
  }
  if (input.corridor) {
    observation.corridor = input.corridor;
  }
  if (hasFrom && hasTo) {
    observation.fromMeters = input.fromMeters;
    observation.toMeters = input.toMeters;
  }
  if (input.segmentId) {
    observation.segmentId = input.segmentId;
  }
  if (input.journeyId) {
    observation.journeyId = input.journeyId;
  }
  if (input.traceId) {
    observation.traceId = input.traceId;
  }
  if (input.sessionId) {
    observation.sessionId = input.sessionId;
  }

  return { ok: true, observation };
}

export function isIsoTimestamp(value: string): boolean {
  if (!value || typeof value !== "string") {
    return false;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed);
}

/**
 * True when observation's optional meter range overlaps [fromMeters, toMeters).
 * Observations without a meter range do not match by linear reference.
 */
export function observationOverlapsMeters(
  observation: RoadQualityObservation,
  fromMeters: number,
  toMeters: number,
): boolean {
  if (observation.fromMeters === undefined || observation.toMeters === undefined) {
    return false;
  }
  return rangesOverlap(observation.fromMeters, observation.toMeters, fromMeters, toMeters);
}

export function rangesOverlap(aFrom: number, aTo: number, bFrom: number, bTo: number): boolean {
  return aFrom < bTo && bFrom < aTo;
}
