import {
  clusterJourneySections,
  comparePoorSectionsBySeverity,
} from "@/lib/quality/clusterJourneySections";
import { explainJourneyQuality } from "@/lib/quality/explainJourneyQuality";
import { qualityDisclosureForAnalysis } from "@/lib/quality/formatRouteQualitySummary";
import type {
  JourneyBandShare,
  JourneyQualityInsight,
  JourneyQualityMetrics,
  JourneyQualityOptions,
  JourneyQualitySection,
  ScoreProminence,
} from "@/types/journeyQuality";
import { DEFAULT_JOURNEY_QUALITY_OPTIONS } from "@/types/journeyQuality";
import type { RouteQualityAnalysis } from "@/types/roadQuality";

/**
 * Derive JourneyQualityInsight from RouteQualityAnalysis.
 * Does not recalculate the known-only distance-weighted journey score.
 */
export function summarizeJourneyQuality(
  analysis: RouteQualityAnalysis,
  options: JourneyQualityOptions = {},
): JourneyQualityInsight {
  const config = { ...DEFAULT_JOURNEY_QUALITY_OPTIONS, ...options };
  const sections = clusterJourneySections(analysis);
  const metrics = buildMetrics(analysis, config);
  const poorSections = sections.filter((section) => section.band === "poor");
  const rankedPoor = [...poorSections].sort(comparePoorSectionsBySeverity);
  const significantPoorSections = selectSignificantPoorSections(rankedPoor, config);
  const worstPoorSection = rankedPoor[0] ?? null;

  const insightBase = {
    routeId: analysis.routeId,
    metrics,
    sections,
    significantPoorSections,
    worstPoorSection,
    confidence: analysis.confidence,
    freshness: analysis.freshness,
    isPrototype: analysis.isPrototype,
    qualityModelVersion: analysis.qualityModelVersion,
    disclosure: qualityDisclosureForAnalysis(analysis),
  };

  return {
    ...insightBase,
    explanation: explainJourneyQuality(insightBase),
  };
}

function buildMetrics(
  analysis: RouteQualityAnalysis,
  config: Required<JourneyQualityOptions>,
): JourneyQualityMetrics {
  const goodLength = analysis.goodLengthMeters;
  const moderateLength = analysis.moderateLengthMeters;
  const poorLength = analysis.poorLengthMeters;
  const unknownLength = analysis.unknownLengthMeters;
  const totalLengthMeters = goodLength + moderateLength + poorLength + unknownLength;

  const knownLengthMeters = goodLength + moderateLength + poorLength;
  const knownCoverageRatio = totalLengthMeters > 0 ? knownLengthMeters / totalLengthMeters : 0;
  const prominence = resolveProminence(knownCoverageRatio, knownLengthMeters, config);

  // Preserve analysis score; force null only when nothing is known.
  const score = knownLengthMeters <= 0 ? null : analysis.score;

  return {
    score,
    band: score === null ? "unknown" : analysis.band,
    totalLengthMeters,
    good: share(goodLength, totalLengthMeters),
    moderate: share(moderateLength, totalLengthMeters),
    poor: share(poorLength, totalLengthMeters),
    unknown: share(unknownLength, totalLengthMeters),
    poorExposureLengthMeters: poorLength,
    poorExposurePercent: percentOf(poorLength, totalLengthMeters),
    lessThanGoodLengthMeters: moderateLength + poorLength,
    lessThanGoodPercent: percentOf(moderateLength + poorLength, totalLengthMeters),
    knownLengthMeters,
    knownCoveragePercent: percentOf(knownLengthMeters, totalLengthMeters),
    unknownLengthMeters: unknownLength,
    unknownCoveragePercent: percentOf(unknownLength, totalLengthMeters),
    prominence,
  };
}

function share(lengthMeters: number, totalLengthMeters: number): JourneyBandShare {
  return {
    lengthMeters,
    percent: percentOf(lengthMeters, totalLengthMeters),
  };
}

function percentOf(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return (part / total) * 100;
}

export function resolveProminence(
  knownCoverageRatio: number,
  knownLengthMeters: number,
  config: Required<JourneyQualityOptions> = DEFAULT_JOURNEY_QUALITY_OPTIONS,
): ScoreProminence {
  if (knownLengthMeters <= 0 || knownCoverageRatio <= 0) {
    return "none";
  }
  if (knownCoverageRatio >= config.primaryCoverageMin) {
    return "primary";
  }
  if (knownCoverageRatio >= config.qualifiedCoverageMin) {
    return "qualified";
  }
  return "limited";
}

function selectSignificantPoorSections(
  rankedPoor: JourneyQualitySection[],
  config: Required<JourneyQualityOptions>,
): JourneyQualitySection[] {
  if (rankedPoor.length === 0) {
    return [];
  }

  const preferred = rankedPoor.filter(
    (section) => section.lengthMeters >= config.minSignificantPoorLengthMeters,
  );
  const pool = preferred.length > 0 ? preferred : rankedPoor;
  return pool.slice(0, config.maxSignificantPoorSections);
}
