import { buildTradeoffDeltas, recommendRoute } from "@/lib/routing/recommendRoute";
import type { JourneyQualityInsight } from "@/types/journeyQuality";
import type {
  RouteComparison,
  RouteComparisonOptions,
  RouteComparisonSide,
  RouteOption,
} from "@/types/routeComparison";

/**
 * Build an explicit Fastest vs Better-roads comparison.
 * Picks the better-roads candidate among non-fastest options, then applies
 * advisory recommendation rules (no fused score).
 */
export function compareRoutes(
  options: RouteOption[],
  insightsByRouteId: Record<string, JourneyQualityInsight>,
  comparisonOptions: Partial<RouteComparisonOptions> = {},
): RouteComparison {
  const fastest = options.find((option) => option.role === "fastest") ?? options[0];

  if (!fastest) {
    return unavailableComparison(null);
  }

  const baselineInsight = insightsByRouteId[fastest.id];
  if (!baselineInsight) {
    return unavailableComparison(fastest.id);
  }

  const alternatives = options.filter((option) => option.id !== fastest.id);
  if (alternatives.length === 0) {
    return {
      baselineRouteId: fastest.id,
      candidateRouteId: null,
      deltas: null,
      baseline: toSide(fastest, baselineInsight),
      candidate: null,
      recommendation: {
        status: "unavailable",
        summary: "No meaningfully different alternative for this trip.",
        bullets: [],
      },
    };
  }

  const candidate = pickBetterRoadsCandidate(alternatives, insightsByRouteId);
  if (!candidate) {
    return {
      baselineRouteId: fastest.id,
      candidateRouteId: null,
      deltas: null,
      baseline: toSide(fastest, baselineInsight),
      candidate: null,
      recommendation: {
        status: "unavailable",
        summary: "No meaningfully different alternative for this trip.",
        bullets: [],
      },
    };
  }

  const candidateInsight = insightsByRouteId[candidate.id];
  if (!candidateInsight) {
    return {
      baselineRouteId: fastest.id,
      candidateRouteId: candidate.id,
      deltas: null,
      baseline: toSide(fastest, baselineInsight),
      candidate: null,
      recommendation: {
        status: "unavailable",
        summary: "Road-quality analysis is incomplete for the alternative route.",
        bullets: [],
      },
    };
  }

  const baseline = toSide(fastest, baselineInsight);
  const candidateSide: RouteComparisonSide = {
    ...toSide(candidate, candidateInsight),
    role: "alternative",
  };

  const deltas = buildTradeoffDeltas(
    baseline,
    candidateSide,
    baselineInsight.metrics.lessThanGoodLengthMeters,
    candidateInsight.metrics.lessThanGoodLengthMeters,
  );

  const recommendation = recommendRoute({
    deltas,
    baseline,
    candidate: candidateSide,
    options: comparisonOptions,
  });

  return {
    baselineRouteId: fastest.id,
    candidateRouteId: candidate.id,
    deltas,
    baseline,
    candidate: candidateSide,
    recommendation,
  };
}

/**
 * Among alternatives: prefer higher known-only score; tie-break poor → less-than-good → duration.
 */
export function pickBetterRoadsCandidate(
  alternatives: RouteOption[],
  insightsByRouteId: Record<string, JourneyQualityInsight>,
): RouteOption | null {
  if (alternatives.length === 0) {
    return null;
  }

  const ranked = [...alternatives].sort((a, b) => {
    const insightA = insightsByRouteId[a.id];
    const insightB = insightsByRouteId[b.id];
    const scoreA = insightA?.metrics.score;
    const scoreB = insightB?.metrics.score;

    const aKnown = scoreA !== null && scoreA !== undefined;
    const bKnown = scoreB !== null && scoreB !== undefined;

    if (aKnown && bKnown && scoreA !== scoreB) {
      return scoreB! - scoreA!;
    }
    if (aKnown !== bKnown) {
      return aKnown ? -1 : 1;
    }

    const poorA = insightA?.metrics.poorExposureLengthMeters ?? Number.POSITIVE_INFINITY;
    const poorB = insightB?.metrics.poorExposureLengthMeters ?? Number.POSITIVE_INFINITY;
    if (poorA !== poorB) {
      return poorA - poorB;
    }

    const ltgA = insightA?.metrics.lessThanGoodLengthMeters ?? Number.POSITIVE_INFINITY;
    const ltgB = insightB?.metrics.lessThanGoodLengthMeters ?? Number.POSITIVE_INFINITY;
    if (ltgA !== ltgB) {
      return ltgA - ltgB;
    }

    return a.summary.durationSeconds - b.summary.durationSeconds;
  });

  return ranked[0] ?? null;
}

function toSide(option: RouteOption, insight: JourneyQualityInsight): RouteComparisonSide {
  return {
    routeId: option.id,
    role: option.role,
    durationSeconds: option.summary.durationSeconds,
    distanceMeters: option.summary.distanceMeters,
    qualityScore: insight.metrics.score,
    poorRoadMeters: insight.metrics.poorExposureLengthMeters,
    poorRoadPercent: insight.metrics.poorExposurePercent,
    knownCoveragePercent: insight.metrics.knownCoveragePercent,
    prominence: insight.metrics.prominence,
    isPrototype: insight.isPrototype,
  };
}

function unavailableComparison(baselineRouteId: string | null): RouteComparison {
  return {
    baselineRouteId: baselineRouteId ?? "",
    candidateRouteId: null,
    deltas: null,
    baseline: null,
    candidate: null,
    recommendation: {
      status: "unavailable",
      summary: "No meaningfully different alternative for this trip.",
      bullets: [],
    },
  };
}
