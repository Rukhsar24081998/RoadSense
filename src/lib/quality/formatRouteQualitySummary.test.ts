import { describe, expect, it } from "vitest";

import {
  PROTOTYPE_QUALITY_DISCLOSURE,
  formatRouteQualitySummary,
} from "@/lib/quality/formatRouteQualitySummary";
import type { RouteQualityAnalysis } from "@/types/roadQuality";

const baseAnalysis: RouteQualityAnalysis = {
  routeId: "route-1",
  score: 68,
  band: "moderate",
  poorLengthMeters: 200,
  moderateLengthMeters: 500,
  goodLengthMeters: 300,
  unknownLengthMeters: 400,
  segments: [
    {
      id: "s1",
      routeId: "route-1",
      fromMeters: 0,
      toMeters: 1400,
      lengthMeters: 1400,
      geometry: [
        { lon: 0, lat: 0 },
        { lon: 0.01, lat: 0 },
      ],
      source: "route_derived",
    },
  ],
  observations: [],
  assessments: [],
  confidence: 0.2,
  freshness: "2026-08-09T00:00:00.000Z",
  sources: [],
  qualityModelVersion: "0.2.0-prototype",
  isPrototype: true,
  explanation: "Prototype",
};

describe("formatRouteQualitySummary", () => {
  it("formats overall score and band", () => {
    const summary = formatRouteQualitySummary(baseAnalysis);
    expect(summary.score).toBe(68);
    expect(summary.scoreLabel).toBe("68 / 100");
    expect(summary.bandLabel).toBe("Moderate");
    expect(summary.hasQualityData).toBe(true);
  });

  it("reports known vs unknown coverage without treating unknown as good", () => {
    const summary = formatRouteQualitySummary(baseAnalysis);
    expect(summary.knownLengthMeters).toBe(1000);
    expect(summary.unknownLengthMeters).toBe(400);
    expect(summary.knownCoverageRatio).toBeCloseTo(1000 / 1400);
    expect(summary.knownCoverageLabel).toContain("Known");
    expect(summary.knownCoverageLabel).toContain("Unknown");
    expect(summary.band).not.toBe("good");
  });

  it("includes prototype disclosure", () => {
    const summary = formatRouteQualitySummary(baseAnalysis);
    expect(summary.isPrototype).toBe(true);
    expect(summary.disclosure).toBe(PROTOTYPE_QUALITY_DISCLOSURE);
  });

  it("handles no-quality-data case", () => {
    const summary = formatRouteQualitySummary(null);
    expect(summary.hasQualityData).toBe(false);
    expect(summary.scoreLabel).toBe("—");
    expect(summary.bandLabel).toBe("Unknown");
    expect(summary.knownCoverageLabel).toBe("No quality data");
  });

  it("does not invent a high score when analysis score is null", () => {
    const summary = formatRouteQualitySummary({
      ...baseAnalysis,
      score: null,
      band: "unknown",
      goodLengthMeters: 0,
      moderateLengthMeters: 0,
      poorLengthMeters: 0,
      unknownLengthMeters: 1400,
    });
    expect(summary.score).toBeNull();
    expect(summary.scoreLabel).toBe("—");
    expect(summary.band).toBe("unknown");
    expect(summary.knownLengthMeters).toBe(0);
  });
});
