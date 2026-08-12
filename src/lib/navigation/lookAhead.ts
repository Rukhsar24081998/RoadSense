import type { NavigationConfig } from "@/lib/navigation/constants";
import {
  alertMemoryKey,
  type LookAheadSection,
  type NavigationAlert,
} from "@/lib/navigation/types";
import type { RoadQualityBand } from "@/types/roadQuality";

function isAlertBand(band: RoadQualityBand): band is "poor" | "moderate" {
  return band === "poor" || band === "moderate";
}

function severityForBand(band: "poor" | "moderate"): NavigationAlert["severity"] {
  return band === "poor" ? "primary" : "secondary";
}

function formatDistanceAhead(meters: number): string {
  if (meters < 10) {
    return "now";
  }
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1).replace(/\.0$/, "")} km`;
  }
  const rounded = Math.max(10, Math.round(meters / 10) * 10);
  return `${rounded} m`;
}

function buildMessage(band: "poor" | "moderate", distanceAheadMeters: number): string {
  const ahead = formatDistanceAhead(distanceAheadMeters);
  const quality = band === "poor" ? "Poor road quality" : "Moderate road quality";
  if (ahead === "now") {
    return `${quality} — you are on it`;
  }
  return `${quality} in ${ahead}`;
}

export type FindLookAheadAlertInput = {
  progressMeters: number;
  sections: LookAheadSection[];
  /** Section keys already cleared after passing — never re-alert. */
  clearedKeys: ReadonlySet<string>;
  config: Pick<NavigationConfig, "lookaheadMeters" | "minAlertLengthMeters">;
  /** When true, never emit an alert (off-route / poor accuracy / etc.). */
  suppressAlerts?: boolean;
};

/**
 * Find the best look-ahead candidate for the current progress.
 * Poor sections take priority over moderate. Good/unknown never alert.
 * Only sections ahead of (or containing) the user within the look-ahead window.
 */
export function findLookAheadAlert(input: FindLookAheadAlertInput): NavigationAlert | null {
  const { progressMeters, sections, clearedKeys, config, suppressAlerts } = input;
  if (suppressAlerts) {
    return null;
  }

  const windowEnd = progressMeters + config.lookaheadMeters;
  const candidates: NavigationAlert[] = [];

  for (const section of sections) {
    if (!isAlertBand(section.band)) {
      continue;
    }
    if (section.lengthMeters < config.minAlertLengthMeters) {
      continue;
    }

    // Fully passed — skip (caller may also have clearedKeys).
    if (progressMeters >= section.toMeters) {
      continue;
    }

    // Not yet in look-ahead window.
    if (section.fromMeters > windowEnd) {
      continue;
    }

    const key = alertMemoryKey(section.id, section.band);
    if (clearedKeys.has(key)) {
      continue;
    }

    const distanceAheadMeters = Math.max(0, section.fromMeters - progressMeters);
    candidates.push({
      sectionId: section.id,
      band: section.band,
      severity: severityForBand(section.band),
      fromMeters: section.fromMeters,
      toMeters: section.toMeters,
      lengthMeters: section.lengthMeters,
      distanceAheadMeters,
      message: buildMessage(section.band, distanceAheadMeters),
    });
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => {
    if (a.severity !== b.severity) {
      return a.severity === "primary" ? -1 : 1;
    }
    return a.fromMeters - b.fromMeters;
  });

  return candidates[0] ?? null;
}

/**
 * True when the user has fully passed the alert section (with a small clear buffer).
 */
export function hasPassedAlertSection(
  progressMeters: number,
  alert: Pick<{ toMeters: number }, "toMeters">,
  passClearMeters = 40,
): boolean {
  return progressMeters >= alert.toMeters + passClearMeters;
}
