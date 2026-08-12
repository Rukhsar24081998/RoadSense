import type { JourneyQualityInsight } from "@/types/journeyQuality";
import type { RouteSummary } from "@/types/route";

/**
 * Phase 7 — route comparison types.
 * No opaque fused "best route" score.
 */

export type RouteOptionRole = "fastest" | "alternative";

export type RouteOption = {
  /** Same as RouteSummary.id (stable within the trip response). */
  id: string;
  /** Provider-agnostic geometry + travel metrics. */
  summary: RouteSummary;
  /** Rank within the trip: 0 = fastest by duration after sort. */
  rank: number;
  /** Presentation role after labeling. */
  role: RouteOptionRole;
};

/** candidate − baseline (positive duration = slower). */
export type RouteTradeoffDeltas = {
  durationSeconds: number;
  distanceMeters: number;
  qualityScore: number | null;
  poorRoadMeters: number;
  poorRoadPercent: number;
  lessThanGoodMeters: number;
  knownCoveragePercent: number;
};

export type RecommendationStatus =
  "recommend_alternative" | "prefer_fastest" | "marginal" | "uncertain" | "unavailable";

export type RouteRecommendation = {
  status: RecommendationStatus;
  /** Human-readable; built from deltas + coverage — not a fused score. */
  summary: string;
  bullets: string[];
};

export type RouteComparison = {
  baselineRouteId: string;
  candidateRouteId: string | null;
  deltas: RouteTradeoffDeltas | null;
  recommendation: RouteRecommendation;
  /** Snapshot metrics used for the cards (explicit, not scored). */
  baseline: RouteComparisonSide | null;
  candidate: RouteComparisonSide | null;
};

export type RouteComparisonSide = {
  routeId: string;
  role: RouteOptionRole;
  durationSeconds: number;
  distanceMeters: number;
  qualityScore: number | null;
  poorRoadMeters: number;
  poorRoadPercent: number;
  knownCoveragePercent: number;
  prominence: JourneyQualityInsight["metrics"]["prominence"];
  /** True when this side's quality analysis is prototype/simulated. */
  isPrototype: boolean;
};

/** Tunable MVP thresholds from phase-7-route-comparison-design.md §9. */
export type RouteComparisonOptions = {
  /** Case A: max extra time for strong recommend (seconds). */
  strongMaxExtraSeconds: number;
  /** Case A: min quality gain for strong recommend. */
  strongMinQualityDelta: number;
  /** Case A: max poor-road delta (more negative = better). */
  strongMaxPoorDeltaMeters: number;
  /** Case D: min quality gain when alternative is not slower. */
  fasterAltMinQualityDelta: number;
  /** Case D: max poor-road delta when alternative is not slower. */
  fasterAltMaxPoorDeltaMeters: number;
  /** Marginal band: max extra time (seconds). */
  marginalMaxExtraSeconds: number;
  /** Marginal band: min quality gain. */
  marginalMinQualityDelta: number;
  /** Marginal band: max poor-road delta. */
  marginalMaxPoorDeltaMeters: number;
  /** Case B: time penalty that prefers fastest (seconds). */
  preferFastestMinExtraSeconds: number;
  /** Case B: quality gain below this with weak poor improvement → prefer fastest. */
  preferFastestMaxQualityDelta: number;
  /** Case B: poor delta above this (weaker improvement) with low Δq → prefer fastest. */
  preferFastestMinPoorDeltaMeters: number;
  /** Cap confident recommend when |Δ known coverage %| ≥ this. */
  unequalCoveragePercent: number;
  /** Minimum known coverage % to treat as qualified for comparison. */
  minQualifiedCoveragePercent: number;
  /** Minimum known coverage % treated as primary. */
  primaryCoveragePercent: number;
};

export const DEFAULT_ROUTE_COMPARISON_OPTIONS = {
  strongMaxExtraSeconds: 10 * 60,
  strongMinQualityDelta: 15,
  strongMaxPoorDeltaMeters: -8000,
  fasterAltMinQualityDelta: 5,
  fasterAltMaxPoorDeltaMeters: -1000,
  marginalMaxExtraSeconds: 15 * 60,
  marginalMinQualityDelta: 8,
  marginalMaxPoorDeltaMeters: -3000,
  preferFastestMinExtraSeconds: 20 * 60,
  preferFastestMaxQualityDelta: 5,
  preferFastestMinPoorDeltaMeters: -2000,
  unequalCoveragePercent: 40,
  minQualifiedCoveragePercent: 10,
  primaryCoveragePercent: 50,
} as const satisfies RouteComparisonOptions;
