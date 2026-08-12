import {
  formatDurationDelta,
  formatPoorRoadDelta,
  formatQualityDelta,
} from "@/lib/routing/formatRouteTradeoff";
import type {
  RecommendationStatus,
  RouteComparisonOptions,
  RouteComparisonSide,
  RouteRecommendation,
  RouteTradeoffDeltas,
} from "@/types/routeComparison";
import { DEFAULT_ROUTE_COMPARISON_OPTIONS } from "@/types/routeComparison";

export type RecommendInput = {
  deltas: RouteTradeoffDeltas;
  baseline: RouteComparisonSide;
  candidate: RouteComparisonSide;
  options?: Partial<RouteComparisonOptions>;
};

/**
 * Deterministic advisory recommendation from explicit deltas + coverage gates.
 * Never produces an opaque fused route score.
 */
export function recommendRoute(input: RecommendInput): RouteRecommendation {
  const opts = { ...DEFAULT_ROUTE_COMPARISON_OPTIONS, ...input.options };
  const { deltas, baseline, candidate } = input;

  const coverageGate = evaluateCoverageGate({ baseline, candidate, opts });
  if (coverageGate) {
    return coverageGate;
  }

  const bullets = buildTradeoffBullets(deltas);
  const eitherPrototype = baseline.isPrototype || candidate.isPrototype;
  const partialNote =
    baseline.knownCoveragePercent < opts.primaryCoveragePercent ||
    candidate.knownCoveragePercent < opts.primaryCoveragePercent
      ? eitherPrototype
        ? " Based on partial prototype quality data."
        : " Based on partial known quality coverage."
      : "";

  const qualityLabel = eitherPrototype ? "prototype road conditions" : "road conditions";

  const deltaT = deltas.durationSeconds;
  const deltaQ = deltas.qualityScore;
  const deltaPoor = deltas.poorRoadMeters;
  const hasQuality = deltaQ !== null;
  const qualityGain = deltaQ ?? Number.NEGATIVE_INFINITY;

  // Case D — alternative not slower and meaningfully better
  if (
    deltaT <= 0 &&
    ((hasQuality && qualityGain >= opts.fasterAltMinQualityDelta) ||
      deltaPoor <= opts.fasterAltMaxPoorDeltaMeters)
  ) {
    return {
      status: "recommend_alternative",
      summary: `Better-road option is not slower and improves road conditions.${partialNote}`,
      bullets,
    };
  }

  // Case A — small time penalty + substantial improvement
  if (
    deltaT <= opts.strongMaxExtraSeconds &&
    ((hasQuality && qualityGain >= opts.strongMinQualityDelta) ||
      deltaPoor <= opts.strongMaxPoorDeltaMeters)
  ) {
    return {
      status: "recommend_alternative",
      summary: `Better-road option: ${formatDurationDelta(deltaT)} for substantially better ${qualityLabel}.${partialNote}`,
      bullets,
    };
  }

  // Case B — large time penalty OR trivial quality/poor improvement
  const trivialImprovement =
    qualityGain < opts.preferFastestMaxQualityDelta &&
    deltaPoor > opts.preferFastestMinPoorDeltaMeters;

  if (deltaT > opts.preferFastestMinExtraSeconds || trivialImprovement) {
    return {
      status: "prefer_fastest",
      summary:
        deltaT > opts.preferFastestMinExtraSeconds
          ? `The time penalty is large relative to the road-quality difference. Fastest remains a reasonable default.${partialNote}`
          : `Road-quality difference is small. Fastest remains a reasonable default.${partialNote}`,
      bullets,
    };
  }

  // Marginal band (and remainder between thresholds)
  if (
    deltaT <= opts.marginalMaxExtraSeconds &&
    ((hasQuality && qualityGain >= opts.marginalMinQualityDelta) ||
      deltaPoor <= opts.marginalMaxPoorDeltaMeters)
  ) {
    return {
      status: "marginal",
      summary: `Modest tradeoff — quality improves some, but the gain may be limited.${partialNote}`,
      bullets,
    };
  }

  return {
    status: "marginal",
    summary: `Tradeoff is mixed; choose based on whether road quality matters more than time for this trip.${partialNote}`,
    bullets,
  };
}

function buildTradeoffBullets(deltas: RouteTradeoffDeltas): string[] {
  const bullets: string[] = [formatDurationDelta(deltas.durationSeconds)];
  const quality = formatQualityDelta(deltas.qualityScore);
  if (quality) {
    bullets.push(quality);
  }
  bullets.push(formatPoorRoadDelta(deltas.poorRoadMeters));
  return bullets;
}

function evaluateCoverageGate(params: {
  baseline: RouteComparisonSide;
  candidate: RouteComparisonSide;
  opts: RouteComparisonOptions;
}): RouteRecommendation | null {
  const { baseline, candidate, opts } = params;

  if (baseline.prominence === "none" || candidate.prominence === "none") {
    return {
      status: "unavailable",
      summary:
        "Road-quality comparison is unavailable — at least one route has no known quality data.",
      bullets: [],
    };
  }

  const coverageBullets = [
    `Fastest known coverage ${Math.round(baseline.knownCoveragePercent)}%`,
    `Alternative known coverage ${Math.round(candidate.knownCoveragePercent)}%`,
  ];

  if (candidate.knownCoveragePercent < opts.minQualifiedCoveragePercent) {
    return {
      status: "uncertain",
      summary:
        "Quality looks different on the alternate, but coverage on that route is limited — treat the comparison cautiously.",
      bullets: coverageBullets,
    };
  }

  if (baseline.knownCoveragePercent < opts.minQualifiedCoveragePercent) {
    return {
      status: "uncertain",
      summary: "Fastest-route quality coverage is limited — treat the comparison cautiously.",
      bullets: coverageBullets,
    };
  }

  const coverageDelta = Math.abs(candidate.knownCoveragePercent - baseline.knownCoveragePercent);

  if (coverageDelta >= opts.unequalCoveragePercent) {
    return {
      status: "uncertain",
      summary:
        "Known coverage differs substantially between routes — treat any quality comparison cautiously.",
      bullets: coverageBullets,
    };
  }

  return null;
}

export function buildTradeoffDeltas(
  baseline: RouteComparisonSide,
  candidate: RouteComparisonSide,
  lessThanGoodBaselineMeters: number,
  lessThanGoodCandidateMeters: number,
): RouteTradeoffDeltas {
  const qualityScore =
    baseline.qualityScore === null || candidate.qualityScore === null
      ? null
      : candidate.qualityScore - baseline.qualityScore;

  return {
    durationSeconds: candidate.durationSeconds - baseline.durationSeconds,
    distanceMeters: candidate.distanceMeters - baseline.distanceMeters,
    qualityScore,
    poorRoadMeters: candidate.poorRoadMeters - baseline.poorRoadMeters,
    poorRoadPercent: candidate.poorRoadPercent - baseline.poorRoadPercent,
    lessThanGoodMeters: lessThanGoodCandidateMeters - lessThanGoodBaselineMeters,
    knownCoveragePercent: candidate.knownCoveragePercent - baseline.knownCoveragePercent,
  };
}

/** Test helper: expose status evaluation path without copy concerns. */
export function recommendationStatusForTest(input: RecommendInput): RecommendationStatus {
  return recommendRoute(input).status;
}
