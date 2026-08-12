import { bandLabel } from "@/lib/quality/formatRouteQualitySummary";
import { formatDistance } from "@/lib/quality/explainJourneyQuality";
import type { JourneyQualityInsight } from "@/types/journeyQuality";

export type SelectedRouteQualityView = {
  title: string;
  subtitle: string;
  scoreLine: string | null;
  rows: Array<{
    label: string;
    distanceLabel: string;
    band: "good" | "moderate" | "poor" | "unknown";
  }>;
  disclosure: string | null;
  hasKnownQuality: boolean;
};

/**
 * Compact presentation of JourneyQualityInsight for Navigation Mode.
 * Describes the selected RouteSummary only — never GPS-local quality.
 * Off-route vs on-route does not change this view: live state is separate.
 */
export function toSelectedRouteQualityView(
  insight: JourneyQualityInsight | null | undefined,
): SelectedRouteQualityView {
  const title = "Road quality on selected route";

  if (!insight) {
    return {
      title,
      subtitle: "Limited evidence available",
      scoreLine: null,
      rows: [],
      disclosure: null,
      hasKnownQuality: false,
    };
  }

  const { metrics } = insight;
  const hasKnownQuality = metrics.knownCoveragePercent > 0 && metrics.prominence !== "none";
  const showScore = metrics.prominence === "primary" || metrics.prominence === "qualified";

  const scoreLine = showScore
    ? metrics.score === null
      ? `Limited coverage · ${bandLabel(metrics.band)}`
      : `${metrics.score} / 100 · ${bandLabel(metrics.band)}`
    : metrics.prominence === "none"
      ? "Limited evidence available"
      : "Limited coverage";

  return {
    title,
    subtitle: hasKnownQuality
      ? "Planned route conditions · not your live GPS area"
      : "Limited evidence available",
    scoreLine,
    rows: [
      { label: "Good", distanceLabel: formatDistance(metrics.good.lengthMeters), band: "good" },
      {
        label: "Moderate",
        distanceLabel: formatDistance(metrics.moderate.lengthMeters),
        band: "moderate",
      },
      { label: "Poor", distanceLabel: formatDistance(metrics.poor.lengthMeters), band: "poor" },
      {
        label: "Unknown",
        distanceLabel: formatDistance(metrics.unknown.lengthMeters),
        band: "unknown",
      },
    ],
    disclosure: insight.disclosure,
    hasKnownQuality,
  };
}
