import { describe, expect, it } from "vitest";

import { findLookAheadAlert } from "@/lib/navigation/lookAhead";
import { NAVIGATION_DEFAULTS } from "@/lib/navigation/constants";
import { toSelectedRouteQualityView } from "@/lib/navigation/selectedRouteQualityView";
import type { JourneyQualityInsight } from "@/types/journeyQuality";

function insightFixture(partial?: Partial<JourneyQualityInsight>): JourneyQualityInsight {
  return {
    routeId: "osrm:bhubaneswar:kiit:1:1:0",
    metrics: {
      score: 45,
      band: "moderate",
      totalLengthMeters: 204_000,
      good: { lengthMeters: 41_000, percent: 20 },
      moderate: { lengthMeters: 71_000, percent: 35 },
      poor: { lengthMeters: 92_000, percent: 45 },
      unknown: { lengthMeters: 0, percent: 0 },
      poorExposureLengthMeters: 92_000,
      poorExposurePercent: 45,
      lessThanGoodLengthMeters: 163_000,
      lessThanGoodPercent: 80,
      knownLengthMeters: 204_000,
      knownCoveragePercent: 100,
      unknownLengthMeters: 0,
      unknownCoveragePercent: 0,
      prominence: "primary",
    },
    sections: [
      {
        id: "sec-poor",
        band: "poor",
        fromMeters: 10_000,
        toMeters: 102_000,
        lengthMeters: 92_000,
        score: 25,
        segmentIds: ["s1"],
        confidence: 0.7,
        isPrototype: true,
      },
    ],
    significantPoorSections: [],
    worstPoorSection: null,
    confidence: 0.7,
    freshness: "2026-01-01T00:00:00.000Z",
    isPrototype: true,
    qualityModelVersion: "prototype-1",
    explanation: "Prototype journey summary.",
    disclosure: "Prototype / simulated road-quality data.",
    ...partial,
  };
}

describe("selectedRouteQualityView", () => {
  it("surfaces selected-route score and full band vocabulary from JourneyQualityInsight", () => {
    const view = toSelectedRouteQualityView(insightFixture());
    expect(view.title).toBe("Road quality on selected route");
    expect(view.scoreLine).toBe("45 / 100 · Moderate");
    expect(view.rows.map((row) => row.label)).toEqual(["Good", "Moderate", "Poor", "Unknown"]);
    expect(view.rows.find((row) => row.label === "Poor")?.distanceLabel).toContain("92");
    expect(view.hasKnownQuality).toBe(true);
  });

  it("keeps the same selected-route quality view while off-route (no GPS rewrite)", () => {
    const insight = insightFixture();
    const onRoute = toSelectedRouteQualityView(insight);
    // Off-route presentation consumes the exact same insight object — never GPS-local quality.
    const offRoute = toSelectedRouteQualityView(insight);
    expect(offRoute).toEqual(onRoute);
    expect(offRoute.subtitle).toContain("not your live GPS area");
  });

  it("does not invent good when evidence is limited", () => {
    const view = toSelectedRouteQualityView(
      insightFixture({
        metrics: {
          ...insightFixture().metrics,
          score: null,
          band: "unknown",
          knownCoveragePercent: 0,
          knownLengthMeters: 0,
          unknownLengthMeters: 204_000,
          unknownCoveragePercent: 100,
          good: { lengthMeters: 0, percent: 0 },
          moderate: { lengthMeters: 0, percent: 0 },
          poor: { lengthMeters: 0, percent: 0 },
          unknown: { lengthMeters: 204_000, percent: 100 },
          prominence: "none",
        },
      }),
    );
    expect(view.scoreLine).toBe("Limited evidence available");
    expect(view.hasKnownQuality).toBe(false);
    expect(view.rows.find((row) => row.label === "Good")?.distanceLabel).toMatch(/^0/);
  });

  it("returns limited evidence when insight is missing", () => {
    const view = toSelectedRouteQualityView(null);
    expect(view.scoreLine).toBeNull();
    expect(view.subtitle).toBe("Limited evidence available");
  });
});

describe("off-route look-ahead pause vs selected-route quality", () => {
  it("pauses look-ahead alerts while off-route without clearing selected-route insight", () => {
    const insight = insightFixture();
    const view = toSelectedRouteQualityView(insight);
    expect(view.hasKnownQuality).toBe(true);

    const alert = findLookAheadAlert({
      progressMeters: 0,
      sections: insight.sections,
      clearedKeys: new Set(),
      config: NAVIGATION_DEFAULTS,
      suppressAlerts: true, // off-route
    });
    expect(alert).toBeNull();
    // Insight/view remain available for the selected route panel.
    expect(toSelectedRouteQualityView(insight).scoreLine).toBe("45 / 100 · Moderate");
  });
});
