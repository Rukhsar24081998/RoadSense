import type {
  EvidenceSourceKind,
  ObservationKind,
  ObservationSeverity,
  RoadQualityObservation,
} from "@/types/roadQuality";

/**
 * Phase 9 — evidence fusion types (in-memory; not a persisted Evidence entity).
 */

export type EvidencePolarity = "adverse" | "benign" | "neutral";

export type NormalizedObservation = {
  observation: RoadQualityObservation;
  fromMeters: number;
  toMeters: number;
  midpointMeters: number;
  lengthMeters: number;
  observedAtMs: number;
  sourceKind: EvidenceSourceKind;
  trust: number;
  isPrototype: boolean;
  polarity: EvidencePolarity;
  /** Independence key: journey > session > trace > observation id. */
  journeyKey: string;
  sessionKey: string;
  traceId: string | null;
  severity: ObservationSeverity;
};

export type IndependentEvidenceGroup = {
  id: string;
  polarity: EvidencePolarity;
  sourceKind: EvidenceSourceKind;
  journeyKey: string;
  sessionKey: string;
  observationIds: string[];
  midpointMeters: number;
  fromMeters: number;
  toMeters: number;
  observedAtMs: number;
  /** Max member trust. */
  trust: number;
  isPrototype: boolean;
  /** Spatial share for this segment (0–1). */
  spatialShare: number;
  memberCount: number;
};

export type FusionConfig = {
  fusionModelVersion: string;
  sourcePriors: Record<EvidenceSourceKind, number>;
  maxObservationContribution: number;
  withinJourneyMaxMidpointDeltaMeters: number;
  withinJourneyMaxTimeDeltaSeconds: number;
  minOverlapMeters: number;
  minOverlapFraction: number;
  freshnessWindowsDays: {
    fresh: number;
    recent: number;
    aging: number;
  };
  freshnessFactors: {
    fresh: number;
    recent: number;
    aging: number;
    expired: number;
  };
  minKnownConfidence: number;
  minIndependentJourneysSensor: number;
  minIndependentJourneysHighPrior: number;
  highPriorThreshold: number;
  minStrengthForKnown: number;
  conflictStrengthThreshold: number;
  conflictConfidencePenalty: number;
  withinGroupCorroborationBonus: number;
  maxUnitsPerSessionPerDay: number;
};

export const FUSION_MODEL_VERSION = "evidence-fusion-0.1.0";

export const DEFAULT_SOURCE_TRUST_PRIORS: Record<EvidenceSourceKind, number> = {
  prototype: 0.05,
  sensor: 0.25,
  community: 0.3,
  vision: 0.35,
  dataset: 0.55,
};

export const DEFAULT_FUSION_CONFIG: FusionConfig = {
  fusionModelVersion: FUSION_MODEL_VERSION,
  sourcePriors: { ...DEFAULT_SOURCE_TRUST_PRIORS },
  maxObservationContribution: 0.35,
  withinJourneyMaxMidpointDeltaMeters: 40,
  withinJourneyMaxTimeDeltaSeconds: 5,
  minOverlapMeters: 10,
  minOverlapFraction: 0.05,
  freshnessWindowsDays: {
    fresh: 30,
    recent: 180,
    aging: 365,
  },
  freshnessFactors: {
    fresh: 1.0,
    recent: 0.7,
    aging: 0.4,
    expired: 0.15,
  },
  minKnownConfidence: 0.35,
  minIndependentJourneysSensor: 2,
  minIndependentJourneysHighPrior: 1,
  highPriorThreshold: 0.5,
  minStrengthForKnown: 0.28,
  conflictStrengthThreshold: 0.2,
  conflictConfidencePenalty: 0.5,
  withinGroupCorroborationBonus: 0.05,
  maxUnitsPerSessionPerDay: 1,
};

export const ADVERSE_KINDS: ReadonlySet<ObservationKind> = new Set([
  "pothole_cluster",
  "rough_surface",
  "waterlogging",
  "construction",
  "vibration_anomaly",
]);

/** Explicit benign kinds are reserved for future “smooth/good” reports; none today. */
export const BENIGN_KINDS: ReadonlySet<ObservationKind> = new Set([]);
