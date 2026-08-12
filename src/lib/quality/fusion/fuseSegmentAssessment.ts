import { bandForScore, DEFAULT_BAND_THRESHOLDS } from "@/lib/quality/assessments";
import { groupIndependentEvidence } from "@/lib/quality/fusion/groupIndependentEvidence";
import { normalizeObservationsForSegment } from "@/lib/quality/fusion/normalizeObservations";
import {
  countIndependentJourneys,
  softOrStrength,
  weightEvidenceUnits,
  type WeightedEvidenceUnit,
} from "@/lib/quality/fusion/weightEvidence";
import { createFusionConfig } from "@/lib/quality/fusion/sourcePriors";
import type { FusionConfig } from "@/types/evidenceFusion";
import type {
  EvidenceSource,
  RoadQualityAssessment,
  RoadQualityBand,
  RoadQualityObservation,
  RoadSegment,
} from "@/types/roadQuality";

export type FuseSegmentAssessmentInput = {
  segment: RoadSegment;
  observations: RoadQualityObservation[];
  /** Deterministic as-of instant for freshness (ISO or epoch ms). */
  asOf: string | number;
  config?: Partial<FusionConfig>;
};

export type FuseSegmentAssessmentResult = {
  assessment: RoadQualityAssessment;
  /** In-memory groups (not persisted). */
  independentGroupCount: number;
  skippedObservationIds: string[];
};

/**
 * Pure-ish fusion entry point: observations → RoadQualityAssessment for one segment.
 * Does not mutate inputs. Absence of observations ⇒ unknown (not "good").
 */
export function fuseSegmentAssessment(
  input: FuseSegmentAssessmentInput,
): FuseSegmentAssessmentResult {
  const config = createFusionConfig(input.config);
  const asOfMs = resolveAsOfMs(input.asOf);

  const { normalized, skipped } = normalizeObservationsForSegment(
    input.segment,
    input.observations,
    config,
  );

  if (normalized.length === 0) {
    return {
      assessment: unknownAssessment(input.segment.id, asOfMs, config.fusionModelVersion, {
        explanation:
          "No overlapping observations — absence of anomalies is not evidence of a good road.",
        method: "unknown",
      }),
      independentGroupCount: 0,
      skippedObservationIds: skipped.map((s) => s.id),
    };
  }

  const groups = groupIndependentEvidence(input.segment, normalized, config);
  const weighted = weightEvidenceUnits(groups, asOfMs, config);

  const adverse = weighted.filter((u) => u.group.polarity === "adverse");
  const benign = weighted.filter((u) => u.group.polarity === "benign");

  const adverseStrength = softOrStrength(adverse.map((u) => u.weight));
  const benignStrength = softOrStrength(benign.map((u) => u.weight));
  let overallStrength = softOrStrength(weighted.map((u) => u.weight));

  const journeyCountAdverse = countIndependentJourneys(adverse);
  const journeyCountBenign = countIndependentJourneys(benign);
  const journeyCount = Math.max(
    journeyCountAdverse,
    journeyCountBenign,
    countIndependentJourneys(weighted),
  );

  // Cross-journey corroboration bonus (diminishing) — repeats within one journey do not get this.
  overallStrength = applyJourneyCorroboration(overallStrength, journeyCount);
  const adverseStrengthAdj = applyJourneyCorroboration(adverseStrength, journeyCountAdverse);
  const benignStrengthAdj = applyJourneyCorroboration(benignStrength, journeyCountBenign);

  const conflict =
    adverseStrengthAdj >= config.conflictStrengthThreshold &&
    benignStrengthAdj >= config.conflictStrengthThreshold;

  let confidence = overallStrength;
  if (conflict) {
    confidence *= config.conflictConfidencePenalty;
  }

  const observationIds = uniqueIds(groups.flatMap((g) => g.observationIds));
  const sources = buildSources(weighted, asOfMs);
  const freshnessIso = mostRecentIso(weighted, asOfMs);

  const sufficient = isSufficientForKnown({
    confidence,
    journeyCount: conflict ? Math.max(journeyCountAdverse, journeyCountBenign) : journeyCount,
    strength: conflict
      ? Math.max(adverseStrengthAdj, benignStrengthAdj)
      : Math.max(adverseStrengthAdj, benignStrengthAdj, overallStrength),
    units: conflict
      ? adverseStrengthAdj >= benignStrengthAdj
        ? adverse
        : benign
      : adverse.length > 0
        ? adverse
        : benign.length > 0
          ? benign
          : weighted,
    config,
    conflict,
  });

  // Near-expired units alone cannot create known
  const nonExpiredDominant =
    (adverseStrength >= benignStrength ? adverse : benign).some((u) => !u.nearExpired) ||
    weighted.some((u) => !u.nearExpired);

  if (!sufficient || !nonExpiredDominant) {
    return {
      assessment: {
        segmentId: input.segment.id,
        score: null,
        band: "unknown",
        confidence: round3(confidence),
        freshness: freshnessIso,
        observationIds,
        sources,
        qualityModelVersion: config.fusionModelVersion,
        method: "fused",
        evidenceStrength: round3(overallStrength),
        independentEvidenceCount: groups.length,
        conflict,
        explanation: conflict
          ? "Conflicting evidence — insufficient to form a known assessment."
          : "Insufficient independent evidence for a known assessment.",
      },
      independentGroupCount: groups.length,
      skippedObservationIds: skipped.map((s) => s.id),
    };
  }

  const polarity: "adverse" | "benign" = conflict
    ? pickConflictPolarity(adverse, benign)
    : adverseStrengthAdj >= benignStrengthAdj
      ? "adverse"
      : "benign";

  const strengthForScore = polarity === "adverse" ? adverseStrengthAdj : benignStrengthAdj;
  const score = scoreFromPolarity(polarity, strengthForScore);
  const band = bandForScore(score, DEFAULT_BAND_THRESHOLDS);

  return {
    assessment: {
      segmentId: input.segment.id,
      score,
      band,
      confidence: round3(confidence),
      freshness: freshnessIso,
      observationIds,
      sources,
      qualityModelVersion: config.fusionModelVersion,
      method: "fused",
      evidenceStrength: round3(overallStrength),
      independentEvidenceCount: groups.length,
      conflict,
      explanation: conflict
        ? `Fused with conflict; leaning ${polarity} from higher-weighted recent evidence.`
        : `Fused from ${groups.length} independent evidence group(s) across ${journeyCount} journey key(s).`,
    },
    independentGroupCount: groups.length,
    skippedObservationIds: skipped.map((s) => s.id),
  };
}

/** Diminishing bonus for independent journeys — not for same-trace duplicates. */
function applyJourneyCorroboration(strength: number, journeyCount: number): number {
  if (journeyCount <= 1) {
    return Math.min(1, Math.max(0, strength));
  }
  const bonus = 0.12 * Math.min(journeyCount - 1, 3);
  return Math.min(1, Math.max(0, strength + bonus));
}

function isSufficientForKnown(params: {
  confidence: number;
  journeyCount: number;
  strength: number;
  units: WeightedEvidenceUnit[];
  config: FusionConfig;
  conflict: boolean;
}): boolean {
  const { confidence, journeyCount, strength, units, config, conflict } = params;

  if (confidence < config.minKnownConfidence) {
    return false;
  }
  if (strength < config.minStrengthForKnown) {
    return false;
  }
  if (conflict && confidence < config.minKnownConfidence) {
    return false;
  }

  const hasHighPrior = units.some(
    (u) => u.sourcePrior >= config.highPriorThreshold && u.weight >= 0.2,
  );

  const minJourneys = hasHighPrior
    ? config.minIndependentJourneysHighPrior
    : config.minIndependentJourneysSensor;

  return journeyCount >= minJourneys;
}

function pickConflictPolarity(
  adverse: WeightedEvidenceUnit[],
  benign: WeightedEvidenceUnit[],
): "adverse" | "benign" {
  const adverseScore = rankPolarity(adverse);
  const benignScore = rankPolarity(benign);
  return adverseScore >= benignScore ? "adverse" : "benign";
}

function rankPolarity(units: WeightedEvidenceUnit[]): number {
  // Prefer higher prior, then more recent, then weight
  let best = 0;
  for (const unit of units) {
    const score = unit.sourcePrior * 2 + unit.weight + unit.group.observedAtMs / 1e15;
    best = Math.max(best, score);
  }
  return best;
}

function scoreFromPolarity(polarity: "adverse" | "benign", strength: number): number {
  if (polarity === "benign") {
    // Map strength into good band (70–95)
    return Math.round(70 + strength * 25);
  }
  // Adverse → poor/moderate: higher strength → lower score
  return Math.round(Math.max(5, Math.min(55, 42 - strength * 32)));
}

function unknownAssessment(
  segmentId: string,
  asOfMs: number,
  qualityModelVersion: string,
  extra: Partial<RoadQualityAssessment> & {
    explanation: string;
    method: RoadQualityAssessment["method"];
  },
): RoadQualityAssessment {
  return {
    segmentId,
    score: null,
    band: "unknown" as RoadQualityBand,
    confidence: 0,
    freshness: new Date(asOfMs).toISOString(),
    observationIds: [],
    sources: [],
    qualityModelVersion,
    evidenceStrength: 0,
    independentEvidenceCount: 0,
    conflict: false,
    ...extra,
  };
}

function buildSources(units: WeightedEvidenceUnit[], asOfMs: number): EvidenceSource[] {
  const byKind = new Map<string, EvidenceSource>();
  for (const unit of units) {
    const kind = unit.group.sourceKind;
    if (!byKind.has(kind)) {
      byKind.set(kind, {
        kind,
        label: `Fused ${kind} evidence`,
        asOf: new Date(asOfMs).toISOString(),
      });
    }
  }
  return [...byKind.values()];
}

function mostRecentIso(units: WeightedEvidenceUnit[], fallbackMs: number): string {
  let max = 0;
  for (const unit of units) {
    max = Math.max(max, unit.group.observedAtMs);
  }
  return new Date(max > 0 ? max : fallbackMs).toISOString();
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

function resolveAsOfMs(asOf: string | number): number {
  if (typeof asOf === "number" && Number.isFinite(asOf)) {
    return asOf;
  }
  const parsed = Date.parse(String(asOf));
  return Number.isFinite(parsed) ? parsed : Date.parse("2026-01-01T00:00:00.000Z");
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
