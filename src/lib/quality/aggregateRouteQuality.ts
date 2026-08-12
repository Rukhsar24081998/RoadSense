import { bandForScore } from "@/lib/quality/assessments";
import type {
  EvidenceSource,
  RoadQualityAssessment,
  RoadQualityBand,
  RoadQualityBandThresholds,
  RoadQualityObservation,
  RoadSegment,
  RouteQualityAnalysis,
} from "@/types/roadQuality";

export type AggregateRouteQualityParams = {
  routeId: string;
  segments: RoadSegment[];
  assessments: RoadQualityAssessment[];
  observations: RoadQualityObservation[];
  sources: EvidenceSource[];
  qualityModelVersion: string;
  isPrototype: boolean;
  explanation: string;
  thresholds?: RoadQualityBandThresholds;
  /** Fallback confidence when no assessments contribute. */
  defaultConfidence?: number;
  /** Fallback freshness when no assessments contribute. */
  defaultFreshness?: string;
};

/**
 * Build journey-level RouteQualityAnalysis from layered segment/assessment data.
 *
 * Length-weighted score uses only assessments with a numeric score.
 * Segments without a matching assessment count as `unknown`.
 */
export function aggregateRouteQuality(params: AggregateRouteQualityParams): RouteQualityAnalysis {
  const assessmentBySegment = new Map(
    params.assessments.map((assessment) => [assessment.segmentId, assessment]),
  );

  let poorLengthMeters = 0;
  let moderateLengthMeters = 0;
  let goodLengthMeters = 0;
  let unknownLengthMeters = 0;
  let weightedScore = 0;
  let scoredLength = 0;
  let confidenceSum = 0;
  let confidenceWeight = 0;
  let minFreshness: string | null = null;

  for (const segment of params.segments) {
    const assessment = assessmentBySegment.get(segment.id);
    const band: RoadQualityBand = assessment?.band ?? "unknown";

    switch (band) {
      case "good":
        goodLengthMeters += segment.lengthMeters;
        break;
      case "moderate":
        moderateLengthMeters += segment.lengthMeters;
        break;
      case "poor":
        poorLengthMeters += segment.lengthMeters;
        break;
      default:
        unknownLengthMeters += segment.lengthMeters;
        break;
    }

    if (assessment && assessment.score !== null) {
      weightedScore += assessment.score * segment.lengthMeters;
      scoredLength += segment.lengthMeters;
      confidenceSum += assessment.confidence * segment.lengthMeters;
      confidenceWeight += segment.lengthMeters;
      minFreshness = earlierTimestamp(minFreshness, assessment.freshness);
    }
  }

  const score = scoredLength > 0 ? Math.round(weightedScore / scoredLength) : null;

  const confidence =
    confidenceWeight > 0 ? confidenceSum / confidenceWeight : (params.defaultConfidence ?? 0);

  const freshness = minFreshness ?? params.defaultFreshness ?? new Date(0).toISOString();

  return {
    routeId: params.routeId,
    score,
    band: bandForScore(score, params.thresholds),
    poorLengthMeters,
    moderateLengthMeters,
    goodLengthMeters,
    unknownLengthMeters,
    segments: params.segments,
    observations: params.observations,
    assessments: params.assessments,
    confidence,
    freshness,
    sources: params.sources,
    qualityModelVersion: params.qualityModelVersion,
    isPrototype: params.isPrototype,
    explanation: params.explanation,
  };
}

function earlierTimestamp(current: string | null, next: string): string {
  if (!current) {
    return next;
  }
  return Date.parse(next) < Date.parse(current) ? next : current;
}

/**
 * True when every assessment.segmentId exists in segments.
 */
export function assessmentsMatchSegments(
  segments: RoadSegment[],
  assessments: RoadQualityAssessment[],
): boolean {
  const ids = new Set(segments.map((segment) => segment.id));
  return assessments.every((assessment) => ids.has(assessment.segmentId));
}
