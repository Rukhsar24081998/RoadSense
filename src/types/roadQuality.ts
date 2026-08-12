import type { LatLng, LineStringCoordinates } from "@/types/geo";

/**
 * Road-quality domain types (Phase 4).
 *
 * Layering:
 *   Route → RoadSegment[] → RoadQualityObservation[] → RoadQualityAssessment[] → RouteQualityAnalysis
 *
 * Scoring scale: 0–100 (higher is better).
 * Bands are product labels, not scientific claims.
 */

export type RoadQualityBand = "good" | "moderate" | "poor" | "unknown";

export type EvidenceSourceKind = "prototype" | "community" | "dataset" | "vision" | "sensor";

export type EvidenceSource = {
  kind: EvidenceSourceKind;
  /** Human-readable provenance, e.g. "Prototype JSON fixtures". */
  label: string;
  /** ISO-8601 timestamp when this evidence was as-of / collected. */
  asOf: string;
};

/**
 * Physical stretch of an active route.
 * Identity is the linear reference (fromMeters → toMeters), not a chunk index.
 */
export type RoadSegmentSource = "route_derived";

export type RoadSegment = {
  id: string;
  routeId: string;
  /** Inclusive start distance along the route polyline (meters). */
  fromMeters: number;
  /** End distance along the route polyline (meters). */
  toMeters: number;
  geometry: LineStringCoordinates;
  lengthMeters: number;
  source: RoadSegmentSource;
};

export type ObservationKind =
  | "pothole_cluster"
  | "rough_surface"
  | "waterlogging"
  | "construction"
  | "other"
  /** Sensor-derived short impact/spike cluster — possible anomaly, not a confirmed pothole. */
  | "vibration_anomaly";

export type ObservationSeverity = "low" | "medium" | "high";

/**
 * Evidence about road condition — not RoadSense's final belief.
 * Future community / vision / sensor / dataset rows share this shape.
 */
export type RoadQualityObservation = {
  id: string;
  kind: ObservationKind;
  severity: ObservationSeverity;
  summary: string;
  /** Point evidence when available. */
  location?: LatLng;
  /** Optional corridor geometry for extended evidence. */
  corridor?: LineStringCoordinates;
  /** Optional route-relative association (primary MVP join key). */
  fromMeters?: number;
  toMeters?: number;
  sourceKind: EvidenceSourceKind;
  sourceLabel: string;
  /** ISO-8601. */
  observedAt: string;
  /** 0–1 trust weight for this evidence row (observation confidence). */
  trust: number;
  isPrototype: boolean;
  /** Filled after assignment onto a segment, when applicable. */
  segmentId?: string;
  /** Anonymous trip id for cross-journey independence (not PII). */
  journeyId?: string;
  /** Sensor trace / capture id (Phase 8+). */
  traceId?: string;
  /** Anonymous device-session id (not PII). */
  sessionId?: string;
};

export type AssessmentMethod = "prototype_template" | "unknown" | "fused";

/**
 * RoadSense's current belief about one RoadSegment.
 * Recomputed when evidence changes — not stored as "the road."
 */
export type RoadQualityAssessment = {
  segmentId: string;
  /** 0–100 when known; null when band is unknown / no coverage. */
  score: number | null;
  band: RoadQualityBand;
  /** 0–1. */
  confidence: number;
  /** ISO-8601. */
  freshness: string;
  observationIds: string[];
  sources: EvidenceSource[];
  qualityModelVersion: string;
  method: AssessmentMethod;
  /** Soft-OR evidence strength 0–1 (fusion path). */
  evidenceStrength?: number;
  /** Count of independent evidence units after dedupe. */
  independentEvidenceCount?: number;
  /** True when adverse and benign evidence both material. */
  conflict?: boolean;
  /** Short explainability string for fusion outcomes. */
  explanation?: string;
};

/**
 * Journey-level aggregate. Built from segments + assessments (+ observations).
 */
export type RouteQualityAnalysis = {
  routeId: string;
  /** Length-weighted score 0–100, or null when unknown. */
  score: number | null;
  band: RoadQualityBand;
  poorLengthMeters: number;
  moderateLengthMeters: number;
  goodLengthMeters: number;
  unknownLengthMeters: number;
  segments: RoadSegment[];
  observations: RoadQualityObservation[];
  assessments: RoadQualityAssessment[];
  /** Overall confidence 0–1. */
  confidence: number;
  /** ISO-8601; typically min freshness across contributing assessments. */
  freshness: string;
  sources: EvidenceSource[];
  qualityModelVersion: string;
  /**
   * When true, UI MUST label results as prototype/simulated data
   * and must never present them as live real-world conditions.
   */
  isPrototype: boolean;
  explanation: string;
};

export type AnalyzeRouteInput = {
  routeId: string;
  geometry: LineStringCoordinates;
  distanceMeters: number;
};

/** @deprecated Use ObservationKind — kept as alias for fixture readability. */
export type RoadHazardType = ObservationKind;

/**
 * Band thresholds used by prototype fixtures / simple assessment mapping.
 */
export type RoadQualityBandThresholds = {
  good: { minScore: number; maxScore: number };
  moderate: { minScore: number; maxScore: number };
  poor: { minScore: number; maxScore: number };
};
