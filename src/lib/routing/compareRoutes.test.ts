import { describe, expect, it } from "vitest";

import { compareRoutes, pickBetterRoadsCandidate } from "@/lib/routing/compareRoutes";
import { toRouteOptions } from "@/lib/routing/mapRouteOptions";
import { recommendRoute } from "@/lib/routing/recommendRoute";
import type { JourneyQualityInsight, JourneyQualityMetrics } from "@/types/journeyQuality";
import type { Place } from "@/types/place";
import type { RouteComparisonSide, RouteOption } from "@/types/routeComparison";
import type { RouteSummary } from "@/types/route";

const origin: Place = {
  id: "o",
  label: "O",
  coordinates: { lat: 1, lng: 2 },
  source: "nominatim",
};
const destination: Place = {
  id: "d",
  label: "D",
  coordinates: { lat: 3, lng: 4 },
  source: "nominatim",
};

function summary(id: string, durationSeconds: number, distanceMeters: number): RouteSummary {
  return {
    id,
    durationSeconds,
    distanceMeters,
    geometry: [
      { lon: 2, lat: 1 },
      { lon: 4, lat: 3 },
    ],
    origin,
    destination,
    source: "osrm",
  };
}

function metrics(partial: Partial<JourneyQualityMetrics>): JourneyQualityMetrics {
  const known = partial.knownCoveragePercent ?? 90;
  const unknown = 100 - known;
  return {
    score: 70,
    band: "moderate",
    totalLengthMeters: 100_000,
    good: { lengthMeters: 40_000, percent: 40 },
    moderate: { lengthMeters: 30_000, percent: 30 },
    poor: { lengthMeters: 20_000, percent: 20 },
    unknown: { lengthMeters: (unknown / 100) * 100_000, percent: unknown },
    poorExposureLengthMeters: 20_000,
    poorExposurePercent: 20,
    lessThanGoodLengthMeters: 50_000,
    lessThanGoodPercent: 50,
    knownLengthMeters: (known / 100) * 100_000,
    knownCoveragePercent: known,
    unknownLengthMeters: (unknown / 100) * 100_000,
    unknownCoveragePercent: unknown,
    prominence:
      known >= 50 ? "primary" : known >= 10 ? "qualified" : known > 0 ? "limited" : "none",
    ...partial,
  };
}

function insight(routeId: string, partial: Partial<JourneyQualityMetrics>): JourneyQualityInsight {
  const m = metrics(partial);
  return {
    routeId,
    metrics: m,
    sections: [],
    significantPoorSections: [],
    worstPoorSection: null,
    confidence: 0.8,
    freshness: "prototype",
    isPrototype: true,
    qualityModelVersion: "test",
    explanation: "test",
    disclosure: "prototype",
  };
}

function side(
  routeId: string,
  values: Partial<RouteComparisonSide> &
    Pick<RouteComparisonSide, "durationSeconds" | "distanceMeters">,
): RouteComparisonSide {
  return {
    routeId,
    role: "fastest",
    qualityScore: 60,
    poorRoadMeters: 19_000,
    poorRoadPercent: 20,
    knownCoveragePercent: 90,
    prominence: "primary",
    isPrototype: true,
    ...values,
  };
}

describe("toRouteOptions", () => {
  it("labels fastest by duration and caps at two", () => {
    const options = toRouteOptions([
      summary("slow", 4000, 110_000),
      summary("fast", 3000, 100_000),
      summary("mid", 3500, 105_000),
    ]);
    expect(options).toHaveLength(2);
    expect(options[0]!.role).toBe("fastest");
    expect(options[0]!.id).toBe("fast");
    expect(options[1]!.role).toBe("alternative");
  });
});

describe("recommendRoute", () => {
  const baseline = side("fast", {
    durationSeconds: 4560,
    distanceMeters: 95_000,
    qualityScore: 62,
    poorRoadMeters: 19_000,
    role: "fastest",
  });

  it("recommends alternative for strong improvement (Case A)", () => {
    const candidate = side("alt", {
      durationSeconds: 4560 + 8 * 60,
      distanceMeters: 101_000,
      qualityScore: 81,
      poorRoadMeters: 6_000,
      role: "alternative",
    });
    const result = recommendRoute({
      baseline,
      candidate,
      deltas: {
        durationSeconds: 8 * 60,
        distanceMeters: 6_000,
        qualityScore: 19,
        poorRoadMeters: -13_000,
        poorRoadPercent: -13,
        lessThanGoodMeters: -10_000,
        knownCoveragePercent: 0,
      },
    });
    expect(result.status).toBe("recommend_alternative");
  });

  it("recommends alternative when faster and better (Case D)", () => {
    const candidate = side("alt", {
      durationSeconds: 4500,
      distanceMeters: 94_000,
      qualityScore: 70,
      poorRoadMeters: 10_000,
      role: "alternative",
    });
    const result = recommendRoute({
      baseline,
      candidate,
      deltas: {
        durationSeconds: -60,
        distanceMeters: -1_000,
        qualityScore: 8,
        poorRoadMeters: -9_000,
        poorRoadPercent: -9,
        lessThanGoodMeters: -5_000,
        knownCoveragePercent: 0,
      },
    });
    expect(result.status).toBe("recommend_alternative");
  });

  it("prefers fastest for large time penalty (Case B)", () => {
    const candidate = side("alt", {
      durationSeconds: 4560 + 25 * 60,
      distanceMeters: 110_000,
      qualityScore: 65,
      poorRoadMeters: 18_000,
      role: "alternative",
    });
    const result = recommendRoute({
      baseline,
      candidate,
      deltas: {
        durationSeconds: 25 * 60,
        distanceMeters: 15_000,
        qualityScore: 3,
        poorRoadMeters: -1_000,
        poorRoadPercent: -1,
        lessThanGoodMeters: -1_000,
        knownCoveragePercent: 0,
      },
    });
    expect(result.status).toBe("prefer_fastest");
  });

  it("marks marginal for modest gains", () => {
    const candidate = side("alt", {
      durationSeconds: 4560 + 12 * 60,
      distanceMeters: 100_000,
      qualityScore: 71,
      poorRoadMeters: 15_000,
      role: "alternative",
    });
    const result = recommendRoute({
      baseline,
      candidate,
      deltas: {
        durationSeconds: 12 * 60,
        distanceMeters: 5_000,
        qualityScore: 9,
        poorRoadMeters: -4_000,
        poorRoadPercent: -4,
        lessThanGoodMeters: -3_000,
        knownCoveragePercent: 0,
      },
    });
    expect(result.status).toBe("marginal");
  });

  it("marks uncertain for unequal coverage", () => {
    const result = recommendRoute({
      baseline: side("fast", {
        durationSeconds: 3600,
        distanceMeters: 100_000,
        knownCoveragePercent: 95,
        prominence: "primary",
      }),
      candidate: side("alt", {
        durationSeconds: 3900,
        distanceMeters: 105_000,
        qualityScore: 75,
        knownCoveragePercent: 20,
        prominence: "qualified",
        role: "alternative",
      }),
      deltas: {
        durationSeconds: 300,
        distanceMeters: 5_000,
        qualityScore: 15,
        poorRoadMeters: -10_000,
        poorRoadPercent: -10,
        lessThanGoodMeters: -8_000,
        knownCoveragePercent: -75,
      },
    });
    expect(result.status).toBe("uncertain");
  });

  it("marks uncertain for limited candidate coverage", () => {
    const result = recommendRoute({
      baseline: side("fast", {
        durationSeconds: 3600,
        distanceMeters: 100_000,
        knownCoveragePercent: 90,
        prominence: "primary",
      }),
      candidate: side("alt", {
        durationSeconds: 3900,
        distanceMeters: 105_000,
        qualityScore: 80,
        knownCoveragePercent: 5,
        prominence: "limited",
        role: "alternative",
      }),
      deltas: {
        durationSeconds: 300,
        distanceMeters: 5_000,
        qualityScore: 20,
        poorRoadMeters: -10_000,
        poorRoadPercent: -10,
        lessThanGoodMeters: -8_000,
        knownCoveragePercent: -85,
      },
    });
    expect(result.status).toBe("uncertain");
  });

  it("marks unavailable when either route has no known quality", () => {
    const result = recommendRoute({
      baseline: side("fast", {
        durationSeconds: 3600,
        distanceMeters: 100_000,
        qualityScore: null,
        knownCoveragePercent: 0,
        prominence: "none",
      }),
      candidate: side("alt", {
        durationSeconds: 3900,
        distanceMeters: 105_000,
        qualityScore: 80,
        knownCoveragePercent: 90,
        prominence: "primary",
        role: "alternative",
      }),
      deltas: {
        durationSeconds: 300,
        distanceMeters: 5_000,
        qualityScore: null,
        poorRoadMeters: 0,
        poorRoadPercent: 0,
        lessThanGoodMeters: 0,
        knownCoveragePercent: 90,
      },
    });
    expect(result.status).toBe("unavailable");
  });
});

describe("compareRoutes", () => {
  it("returns unavailable when only one option exists", () => {
    const options = toRouteOptions([summary("only", 3600, 100_000)]);
    const comparison = compareRoutes(options, {
      only: insight("only", { score: 62, poorExposureLengthMeters: 19_000 }),
    });
    expect(comparison.recommendation.status).toBe("unavailable");
    expect(comparison.candidateRouteId).toBeNull();
  });

  it("computes explicit deltas for slower better-quality alternative", () => {
    const options = toRouteOptions([
      summary("fast", 4560, 95_000),
      summary("alt", 4560 + 480, 101_000),
    ]);
    const comparison = compareRoutes(options, {
      fast: insight("fast", {
        score: 62,
        poorExposureLengthMeters: 19_000,
        poorExposurePercent: 20,
        knownCoveragePercent: 95,
        lessThanGoodLengthMeters: 50_000,
      }),
      alt: insight("alt", {
        score: 81,
        poorExposureLengthMeters: 6_000,
        poorExposurePercent: 6,
        knownCoveragePercent: 95,
        lessThanGoodLengthMeters: 30_000,
      }),
    });

    expect(comparison.deltas).not.toBeNull();
    expect(comparison.deltas!.durationSeconds).toBe(480);
    expect(comparison.deltas!.distanceMeters).toBe(6_000);
    expect(comparison.deltas!.qualityScore).toBe(19);
    expect(comparison.deltas!.poorRoadMeters).toBe(-13_000);
    expect(comparison.deltas!.knownCoveragePercent).toBe(0);
    expect(comparison.recommendation.status).toBe("recommend_alternative");
    expect(comparison.recommendation.bullets.length).toBeGreaterThan(0);
  });

  it("handles faster but worse quality", () => {
    const options = toRouteOptions([summary("fast", 3000, 90_000), summary("alt", 3600, 100_000)]);
    // After sort, fast is baseline; alt is worse quality
    const comparison = compareRoutes(options, {
      fast: insight("fast", {
        score: 80,
        poorExposureLengthMeters: 5_000,
        knownCoveragePercent: 90,
      }),
      alt: insight("alt", {
        score: 50,
        poorExposureLengthMeters: 25_000,
        knownCoveragePercent: 90,
      }),
    });
    expect(comparison.deltas!.qualityScore).toBe(-30);
    expect(comparison.recommendation.status).toBe("prefer_fastest");
  });

  it("handles slower and worse quality", () => {
    const options = toRouteOptions([summary("fast", 3000, 90_000), summary("alt", 4000, 110_000)]);
    const comparison = compareRoutes(options, {
      fast: insight("fast", { score: 70, poorExposureLengthMeters: 10_000 }),
      alt: insight("alt", { score: 55, poorExposureLengthMeters: 30_000 }),
    });
    expect(comparison.recommendation.status).toBe("prefer_fastest");
  });

  it("picks higher-quality alternative as better-roads candidate", () => {
    const alternatives: RouteOption[] = [
      {
        id: "low",
        summary: summary("low", 4000, 110_000),
        rank: 1,
        role: "alternative",
      },
      {
        id: "high",
        summary: summary("high", 4100, 112_000),
        rank: 2,
        role: "alternative",
      },
    ];
    const picked = pickBetterRoadsCandidate(alternatives, {
      low: insight("low", { score: 60 }),
      high: insight("high", { score: 85 }),
    });
    expect(picked?.id).toBe("high");
  });
});
