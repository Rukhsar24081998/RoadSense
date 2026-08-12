import { describe, expect, it } from "vitest";

import { summarizeJourneyQuality, resolveProminence } from "@/lib/quality/summarizeJourneyQuality";
import { explainJourneyQuality } from "@/lib/quality/explainJourneyQuality";
import type { RoadQualityAssessment, RoadSegment, RouteQualityAnalysis } from "@/types/roadQuality";

const source = {
  kind: "prototype" as const,
  label: "Prototype",
  asOf: "2026-08-09T00:00:00.000Z",
};

function buildAnalysis(params: {
  pairs: Array<{
    band: RoadQualityAssessment["band"];
    score: number | null;
    length: number;
    confidence?: number;
  }>;
  score?: number | null;
  freshness?: string;
}): RouteQualityAnalysis {
  const segments: RoadSegment[] = [];
  const assessments: RoadQualityAssessment[] = [];
  let cursor = 0;
  let good = 0;
  let moderate = 0;
  let poor = 0;
  let unknown = 0;
  let weighted = 0;
  let scoredLen = 0;
  let confSum = 0;
  let confLen = 0;
  let minFresh: string | null = null;

  params.pairs.forEach((pair, index) => {
    const id = `s${index}`;
    const from = cursor;
    const to = cursor + pair.length;
    cursor = to;
    segments.push({
      id,
      routeId: "r",
      fromMeters: from,
      toMeters: to,
      lengthMeters: pair.length,
      geometry: [
        { lon: from / 111_320, lat: 0 },
        { lon: to / 111_320, lat: 0 },
      ],
      source: "route_derived",
    });
    const confidence = pair.confidence ?? 0.2;
    const freshness = params.freshness ?? source.asOf;
    assessments.push({
      segmentId: id,
      band: pair.band,
      score: pair.score,
      confidence,
      freshness,
      observationIds: [],
      sources: [source],
      qualityModelVersion: "0.2.0-prototype",
      method: pair.score === null ? "unknown" : "prototype_template",
    });
    if (pair.band === "good") good += pair.length;
    else if (pair.band === "moderate") moderate += pair.length;
    else if (pair.band === "poor") poor += pair.length;
    else unknown += pair.length;

    if (pair.score !== null) {
      weighted += pair.score * pair.length;
      scoredLen += pair.length;
      confSum += confidence * pair.length;
      confLen += pair.length;
      if (!minFresh || Date.parse(freshness) < Date.parse(minFresh)) {
        minFresh = freshness;
      }
    }
  });

  const score =
    params.score !== undefined
      ? params.score
      : scoredLen > 0
        ? Math.round(weighted / scoredLen)
        : null;

  return {
    routeId: "r",
    score,
    band: score === null ? "unknown" : score >= 70 ? "good" : score >= 40 ? "moderate" : "poor",
    goodLengthMeters: good,
    moderateLengthMeters: moderate,
    poorLengthMeters: poor,
    unknownLengthMeters: unknown,
    segments,
    assessments,
    observations: [],
    confidence: confLen > 0 ? confSum / confLen : 0,
    freshness: minFresh ?? source.asOf,
    sources: [source],
    qualityModelVersion: "0.2.0-prototype",
    isPrototype: true,
    explanation: "test",
  };
}

describe("summarizeJourneyQuality distribution & exposure", () => {
  it("computes distribution percentages that sum near 100", () => {
    const insight = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [
          { band: "good", score: 80, length: 61000 },
          { band: "moderate", score: 55, length: 21000 },
          { band: "poor", score: 28, length: 13000 },
        ],
      }),
    );
    const sum =
      insight.metrics.good.percent +
      insight.metrics.moderate.percent +
      insight.metrics.poor.percent +
      insight.metrics.unknown.percent;
    expect(sum).toBeCloseTo(100, 5);
    expect(insight.metrics.good.lengthMeters).toBe(61000);
    expect(insight.metrics.moderate.lengthMeters).toBe(21000);
    expect(insight.metrics.poor.lengthMeters).toBe(13000);
    expect(insight.metrics.poorExposureLengthMeters).toBe(13000);
    expect(insight.metrics.poorExposurePercent).toBeCloseTo(13.684, 1);
    expect(insight.metrics.lessThanGoodLengthMeters).toBe(34000);
  });

  it("includes unknown in the percentage denominator", () => {
    const insight = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [
          { band: "good", score: 80, length: 50000 },
          { band: "unknown", score: null, length: 50000 },
        ],
      }),
    );
    expect(insight.metrics.knownCoveragePercent).toBeCloseTo(50);
    expect(insight.metrics.unknownCoveragePercent).toBeCloseTo(50);
    expect(insight.metrics.good.percent).toBeCloseTo(50);
  });
});

describe("coverage prominence", () => {
  it("marks 100% known as primary and retains score", () => {
    const insight = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [{ band: "good", score: 80, length: 10000 }],
        score: 80,
      }),
    );
    expect(insight.metrics.prominence).toBe("primary");
    expect(insight.metrics.score).toBe(80);
  });

  it("marks 50% known as primary and 25% as qualified", () => {
    expect(
      summarizeJourneyQuality(
        buildAnalysis({
          pairs: [
            { band: "moderate", score: 50, length: 50000 },
            { band: "unknown", score: null, length: 50000 },
          ],
          score: 50,
        }),
      ).metrics.prominence,
    ).toBe("primary");

    expect(
      summarizeJourneyQuality(
        buildAnalysis({
          pairs: [
            { band: "moderate", score: 50, length: 25000 },
            { band: "unknown", score: null, length: 75000 },
          ],
          score: 50,
        }),
      ).metrics.prominence,
    ).toBe("qualified");
  });

  it("marks <10% known as limited and 0% as none with null score", () => {
    const limited = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [
          { band: "good", score: 90, length: 5000 },
          { band: "unknown", score: null, length: 95000 },
        ],
        score: 90,
      }),
    );
    expect(limited.metrics.prominence).toBe("limited");
    expect(limited.metrics.score).toBe(90);

    const none = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [{ band: "unknown", score: null, length: 10000 }],
        score: null,
      }),
    );
    expect(none.metrics.prominence).toBe("none");
    expect(none.metrics.score).toBeNull();
  });

  it("resolveProminence thresholds match design", () => {
    expect(resolveProminence(1, 100)).toBe("primary");
    expect(resolveProminence(0.5, 50)).toBe("primary");
    expect(resolveProminence(0.2, 20)).toBe("qualified");
    expect(resolveProminence(0.05, 5)).toBe("limited");
    expect(resolveProminence(0, 0)).toBe("none");
  });
});

describe("worst / significant poor sections", () => {
  it("picks the longer poor stretch as worst", () => {
    const insight = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [
          { band: "poor", score: 10, length: 500 },
          { band: "good", score: 80, length: 1000 },
          { band: "poor", score: 30, length: 3000 },
        ],
      }),
    );
    expect(insight.worstPoorSection?.lengthMeters).toBe(3000);
    expect(insight.significantPoorSections[0]?.lengthMeters).toBe(3000);
  });

  it("returns null worst section when no poor sections exist", () => {
    const insight = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [
          { band: "good", score: 80, length: 1000 },
          { band: "moderate", score: 55, length: 1000 },
        ],
      }),
    );
    expect(insight.worstPoorSection).toBeNull();
    expect(insight.significantPoorSections).toEqual([]);
  });
});

describe("confidence / freshness / explanations", () => {
  it("preserves weighted confidence and earliest freshness from analysis", () => {
    const insight = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [
          { band: "good", score: 80, length: 1000, confidence: 0.1 },
          { band: "poor", score: 20, length: 1000, confidence: 0.3 },
        ],
        freshness: "2026-01-01T00:00:00.000Z",
      }),
    );
    expect(insight.confidence).toBeCloseTo(0.2);
    expect(insight.freshness).toBe("2026-01-01T00:00:00.000Z");
  });

  it("builds factual explanations for coverage and poor exposure", () => {
    const partial = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [
          { band: "poor", score: 25, length: 20000 },
          { band: "unknown", score: null, length: 30000 },
        ],
        score: 25,
      }),
    );
    expect(partial.explanation.toLowerCase()).toContain("based on");
    expect(partial.explanation.toLowerCase()).toContain("poor");
    expect(partial.explanation.toLowerCase()).toContain("prototype");

    const none = summarizeJourneyQuality(
      buildAnalysis({
        pairs: [{ band: "unknown", score: null, length: 5000 }],
        score: null,
      }),
    );
    expect(explainJourneyQuality(none).toLowerCase()).toContain("no known");
  });
});
