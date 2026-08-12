import type { RoadQualityBand, RouteQualityAnalysis } from "@/types/roadQuality";
import { NYC_REAL_DATA_DISCLOSURE } from "@/lib/quality/external/nyc/constants";

export const PROTOTYPE_QUALITY_DISCLOSURE =
  "Road quality shown here uses prototype data and does not represent verified current road conditions.";

/** Re-export canonical NYC disclosure (known-portion / Fair–Poor / unknown semantics). */
export const NYC_REAL_QUALITY_DISCLOSURE = NYC_REAL_DATA_DISCLOSURE;
export function qualityDisclosureForAnalysis(analysis: {
  isPrototype: boolean;
  sources?: Array<{ kind: string; label: string }>;
}): string | null {
  if (analysis.isPrototype) {
    return PROTOTYPE_QUALITY_DISCLOSURE;
  }
  const hasDataset = (analysis.sources ?? []).some((source) => source.kind === "dataset");
  if (hasDataset) {
    return NYC_REAL_QUALITY_DISCLOSURE;
  }
  return NYC_REAL_QUALITY_DISCLOSURE;
}

export type RouteQualitySummaryView = {
  score: number | null;
  band: RoadQualityBand;
  bandLabel: string;
  scoreLabel: string;
  knownLengthMeters: number;
  unknownLengthMeters: number;
  totalLengthMeters: number;
  knownCoverageRatio: number | null;
  knownCoverageLabel: string;
  isPrototype: boolean;
  disclosure: string | null;
  hasQualityData: boolean;
};

/**
 * Presentation helpers for the trip-panel route-quality summary.
 * Does not invent scores — reads RouteQualityAnalysis only.
 */
export function formatRouteQualitySummary(
  analysis: RouteQualityAnalysis | null | undefined,
): RouteQualitySummaryView {
  if (!analysis || analysis.segments.length === 0) {
    return {
      score: null,
      band: "unknown",
      bandLabel: bandLabel("unknown"),
      scoreLabel: "—",
      knownLengthMeters: 0,
      unknownLengthMeters: 0,
      totalLengthMeters: 0,
      knownCoverageRatio: null,
      knownCoverageLabel: "No quality data",
      isPrototype: analysis?.isPrototype ?? false,
      disclosure: analysis ? qualityDisclosureForAnalysis(analysis) : null,
      hasQualityData: false,
    };
  }

  const knownLengthMeters =
    analysis.goodLengthMeters + analysis.moderateLengthMeters + analysis.poorLengthMeters;
  const unknownLengthMeters = analysis.unknownLengthMeters;
  const totalLengthMeters = knownLengthMeters + unknownLengthMeters;
  const knownCoverageRatio = totalLengthMeters > 0 ? knownLengthMeters / totalLengthMeters : null;

  return {
    score: analysis.score,
    band: analysis.band,
    bandLabel: bandLabel(analysis.band),
    scoreLabel: analysis.score === null ? "—" : `${analysis.score} / 100`,
    knownLengthMeters,
    unknownLengthMeters,
    totalLengthMeters,
    knownCoverageRatio,
    knownCoverageLabel: formatCoverageLabel(knownLengthMeters, unknownLengthMeters),
    isPrototype: analysis.isPrototype,
    disclosure: qualityDisclosureForAnalysis(analysis),
    hasQualityData: true,
  };
}

export function bandLabel(band: RoadQualityBand): string {
  switch (band) {
    case "good":
      return "Good";
    case "moderate":
      return "Moderate";
    case "poor":
      return "Poor";
    case "unknown":
      return "Unknown";
  }
}

export function formatCoverageLabel(knownMeters: number, unknownMeters: number): string {
  const knownKm = formatKm(knownMeters);
  const unknownKm = formatKm(unknownMeters);
  return `Known ${knownKm} · Unknown ${unknownKm}`;
}

function formatKm(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return "0 km";
  }
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = meters / 1000;
  return `${km >= 10 ? Math.round(km) : Math.round(km * 10) / 10} km`;
}

export function findAssessmentForSegment(
  analysis: RouteQualityAnalysis | null | undefined,
  segmentId: string | null | undefined,
) {
  if (!analysis || !segmentId) {
    return null;
  }
  return analysis.assessments.find((assessment) => assessment.segmentId === segmentId) ?? null;
}

export function findSegmentInAnalysis(
  analysis: RouteQualityAnalysis | null | undefined,
  segmentId: string | null | undefined,
) {
  if (!analysis || !segmentId) {
    return null;
  }
  return analysis.segments.find((segment) => segment.id === segmentId) ?? null;
}
