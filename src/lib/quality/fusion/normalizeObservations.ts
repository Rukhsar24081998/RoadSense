import {
  ADVERSE_KINDS,
  BENIGN_KINDS,
  DEFAULT_FUSION_CONFIG,
  type EvidencePolarity,
  type FusionConfig,
  type NormalizedObservation,
} from "@/types/evidenceFusion";
import type { RoadQualityObservation, RoadSegment } from "@/types/roadQuality";
import { rangesOverlap } from "@/lib/quality/observations";

export type NormalizeObservationsResult = {
  normalized: NormalizedObservation[];
  skipped: Array<{ id: string; reason: string }>;
};

/**
 * Normalize observations for fusion without mutating originals.
 * Filters to those that meaningfully overlap the segment.
 */
export function normalizeObservationsForSegment(
  segment: RoadSegment,
  observations: RoadQualityObservation[],
  config: FusionConfig = DEFAULT_FUSION_CONFIG,
): NormalizeObservationsResult {
  const normalized: NormalizedObservation[] = [];
  const skipped: Array<{ id: string; reason: string }> = [];

  for (const observation of observations) {
    const id = observation.id || "(missing-id)";

    if (!observation.id?.trim()) {
      skipped.push({ id, reason: "missing id" });
      continue;
    }

    if (
      observation.fromMeters === undefined ||
      observation.toMeters === undefined ||
      !Number.isFinite(observation.fromMeters) ||
      !Number.isFinite(observation.toMeters) ||
      observation.toMeters < observation.fromMeters
    ) {
      skipped.push({ id, reason: "missing or invalid meter range" });
      continue;
    }

    const observedAtMs = Date.parse(observation.observedAt);
    if (!Number.isFinite(observedAtMs)) {
      skipped.push({ id, reason: "invalid observedAt" });
      continue;
    }

    if (!Number.isFinite(observation.trust) || observation.trust < 0 || observation.trust > 1) {
      skipped.push({ id, reason: "invalid trust" });
      continue;
    }

    const overlap = overlapMeters(
      observation.fromMeters,
      observation.toMeters,
      segment.fromMeters,
      segment.toMeters,
    );
    const lengthMeters = Math.max(0, observation.toMeters - observation.fromMeters);
    const minOverlap = Math.max(config.minOverlapMeters, lengthMeters * config.minOverlapFraction);

    if (overlap < minOverlap && overlap > 0 && lengthMeters > 0) {
      // grazing touch
      skipped.push({ id, reason: "overlap below minimum" });
      continue;
    }

    if (
      !rangesOverlap(
        observation.fromMeters,
        observation.toMeters,
        segment.fromMeters,
        segment.toMeters,
      )
    ) {
      skipped.push({ id, reason: "no segment overlap" });
      continue;
    }

    const ids = extractIndependenceIds(observation);
    normalized.push({
      observation,
      fromMeters: observation.fromMeters,
      toMeters: observation.toMeters,
      midpointMeters: (observation.fromMeters + observation.toMeters) / 2,
      lengthMeters: lengthMeters > 0 ? lengthMeters : overlap,
      observedAtMs,
      sourceKind: observation.sourceKind,
      trust: observation.trust,
      isPrototype: observation.isPrototype,
      polarity: polarityForKind(observation.kind),
      journeyKey: ids.journeyKey,
      sessionKey: ids.sessionKey,
      traceId: ids.traceId,
      severity: observation.severity,
    });
  }

  return { normalized, skipped };
}

export function polarityForKind(kind: RoadQualityObservation["kind"]): EvidencePolarity {
  if (ADVERSE_KINDS.has(kind)) {
    return "adverse";
  }
  if (BENIGN_KINDS.has(kind)) {
    return "benign";
  }
  // "other" is neutral unless classified later
  return "neutral";
}

export function overlapMeters(aFrom: number, aTo: number, bFrom: number, bTo: number): number {
  return Math.max(0, Math.min(aTo, bTo) - Math.max(aFrom, bFrom));
}

/**
 * Resolve anonymous independence keys from structured fields or Phase 8 provenance patterns.
 */
export function extractIndependenceIds(observation: RoadQualityObservation): {
  journeyKey: string;
  sessionKey: string;
  traceId: string | null;
} {
  let traceId = observation.traceId?.trim() || null;

  if (!traceId) {
    // Phase 8 id: `${routeId}:sensor:${traceId}:roughness:...`
    const idMatch = observation.id.match(/:sensor:([^:]+):/);
    if (idMatch?.[1]) {
      traceId = idMatch[1];
    }
  }

  if (!traceId && observation.sourceLabel) {
    const labelMatch = observation.sourceLabel.match(/Prototype sensor replay \(([^;)]+)/);
    if (labelMatch?.[1]) {
      traceId = labelMatch[1].trim();
    }
  }

  const journeyId = observation.journeyId?.trim() || null;
  const sessionId = observation.sessionId?.trim() || null;

  const journeyKey = journeyId || sessionId || traceId || observation.id;
  const sessionKey = sessionId || journeyId || traceId || observation.id;

  return { journeyKey, sessionKey, traceId };
}
