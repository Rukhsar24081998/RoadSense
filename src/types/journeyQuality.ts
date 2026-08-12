import type { RoadQualityBand } from "@/types/roadQuality";

/**
 * Phase 6 — derived journey insight types.
 * Source of truth for scoring remains RouteQualityAnalysis.
 */

/** How prominently the numeric score should be presented (UI heuristic only). */
export type ScoreProminence = "primary" | "qualified" | "limited" | "none";

/**
 * Contiguous same-band stretch for user-facing journey summaries.
 * Does not replace computational RoadSegment (~500 m).
 */
export type JourneyQualitySection = {
  id: string;
  band: RoadQualityBand;
  fromMeters: number;
  toMeters: number;
  lengthMeters: number;
  /** Length-weighted mean of known member scores; null if all unknown. */
  score: number | null;
  segmentIds: string[];
  /** Length-weighted mean confidence of known members; 0 if none. */
  confidence: number;
  isPrototype: boolean;
};

export type JourneyBandShare = {
  lengthMeters: number;
  percent: number;
};

export type JourneyQualityMetrics = {
  score: number | null;
  band: RoadQualityBand;
  totalLengthMeters: number;
  good: JourneyBandShare;
  moderate: JourneyBandShare;
  poor: JourneyBandShare;
  unknown: JourneyBandShare;
  poorExposureLengthMeters: number;
  poorExposurePercent: number;
  lessThanGoodLengthMeters: number;
  lessThanGoodPercent: number;
  knownLengthMeters: number;
  knownCoveragePercent: number;
  unknownLengthMeters: number;
  unknownCoveragePercent: number;
  prominence: ScoreProminence;
};

/**
 * User-facing journey interpretation derived from RouteQualityAnalysis.
 */
export type JourneyQualityInsight = {
  routeId: string;
  metrics: JourneyQualityMetrics;
  sections: JourneyQualitySection[];
  significantPoorSections: JourneyQualitySection[];
  worstPoorSection: JourneyQualitySection | null;
  confidence: number;
  freshness: string;
  isPrototype: boolean;
  qualityModelVersion: string;
  explanation: string;
  disclosure: string | null;
};

/** Configurable MVP thresholds for significant poor sections / prominence. */
export type JourneyQualityOptions = {
  /** Minimum length to prefer when ranking significant poor sections. */
  minSignificantPoorLengthMeters?: number;
  /** Max significant poor sections to surface. */
  maxSignificantPoorSections?: number;
  /** Known-coverage ratio for primary score presentation. */
  primaryCoverageMin?: number;
  /** Known-coverage ratio floor for qualified presentation. */
  qualifiedCoverageMin?: number;
};

export const DEFAULT_JOURNEY_QUALITY_OPTIONS = {
  minSignificantPoorLengthMeters: 500,
  maxSignificantPoorSections: 3,
  primaryCoverageMin: 0.5,
  qualifiedCoverageMin: 0.1,
} as const satisfies Required<JourneyQualityOptions>;
