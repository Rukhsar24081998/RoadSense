import { PROTOTYPE_QUALITY_DISCLOSURE } from "@/lib/quality/formatRouteQualitySummary";
import type { JourneyQualityInsight, JourneyQualityMetrics } from "@/types/journeyQuality";

/**
 * Deterministic, factual journey explanation for prototype/demo data.
 * Avoids absolute claims about real-world hazards.
 */
export function explainJourneyQuality(
  insight: Pick<JourneyQualityInsight, "metrics" | "worstPoorSection" | "isPrototype">,
): string {
  const { metrics, worstPoorSection, isPrototype } = insight;
  const parts: string[] = [];

  if (metrics.knownCoveragePercent <= 0 || metrics.prominence === "none") {
    parts.push("No known road-quality coverage is available for this journey.");
  } else if (metrics.prominence === "limited" || metrics.prominence === "qualified") {
    parts.push(
      `Road quality is based on ${formatPercent(metrics.knownCoveragePercent)} of the route; the remaining ${formatPercent(metrics.unknownCoveragePercent)} is unknown.`,
    );
  } else if (metrics.unknownCoveragePercent > 0) {
    parts.push(
      `Road quality is based on known portions of the route (${formatPercent(metrics.knownCoveragePercent)} coverage).`,
    );
  }

  if (metrics.knownCoveragePercent > 0) {
    if (metrics.poorExposurePercent >= 10) {
      parts.push(
        `About ${formatDistance(metrics.poorExposureLengthMeters)} of this journey is classified as poor road quality.`,
      );
    } else if (metrics.lessThanGoodPercent >= 40) {
      parts.push(
        `A substantial share of the known route is less than good (${formatDistance(metrics.lessThanGoodLengthMeters)}).`,
      );
    } else if (metrics.good.percent >= 60 && metrics.poorExposurePercent < 10) {
      parts.push("Most of the known route has good road quality.");
    } else if (metrics.band === "moderate") {
      parts.push("Overall known road quality along this journey is moderate.");
    }
  }

  if (worstPoorSection && worstPoorSection.lengthMeters > 0) {
    parts.push(`Longest poor section: ${formatDistance(worstPoorSection.lengthMeters)}.`);
  }

  if (isPrototype) {
    parts.push("Values use prototype / simulated data, not verified live conditions.");
  } else {
    parts.push(
      "Score is based only on known portions with overlapping external evidence; unknown stays unknown. NYC pavement evidence in this build emphasizes Fair/Poor surveyed blocks — not a complete inventory or safety guarantee.",
    );
  }

  if (parts.length === 0) {
    return "Journey road-quality summary is available for the known portions of this route.";
  }

  return parts.join(" ");
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return "0 km";
  }
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = meters / 1000;
  return `${km >= 10 ? Math.round(km) : Math.round(km * 10) / 10} km`;
}

export function formatPercent(percent: number): string {
  if (!Number.isFinite(percent)) {
    return "0%";
  }
  return `${Math.round(percent)}%`;
}

export { PROTOTYPE_QUALITY_DISCLOSURE };

export function scoreQualifier(metrics: JourneyQualityMetrics): string | null {
  switch (metrics.prominence) {
    case "primary":
      return metrics.unknownCoveragePercent > 0
        ? "Based on known portions of the route only — not a full-route or neighborhood rating."
        : null;
    case "qualified":
      return `Based on known portions of the route only (${formatPercent(metrics.knownCoveragePercent)} coverage) — not a full-route or neighborhood rating.`;
    case "limited":
      return "Limited known coverage — score is not shown as a primary result.";
    case "none":
      return "No known road-quality coverage for this journey.";
  }
}
