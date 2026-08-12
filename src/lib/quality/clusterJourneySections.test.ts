import { describe, expect, it } from "vitest";

import {
  clusterJourneySections,
  comparePoorSectionsBySeverity,
  poorSectionSeverity,
} from "@/lib/quality/clusterJourneySections";
import type { JourneyQualitySection } from "@/types/journeyQuality";
import type { RoadQualityAssessment, RoadSegment, RouteQualityAnalysis } from "@/types/roadQuality";

const source = {
  kind: "prototype" as const,
  label: "Prototype",
  asOf: "2026-08-09T00:00:00.000Z",
};

function segment(id: string, from: number, to: number): RoadSegment {
  return {
    id,
    routeId: "r",
    fromMeters: from,
    toMeters: to,
    lengthMeters: to - from,
    geometry: [
      { lon: from / 111_320, lat: 0 },
      { lon: to / 111_320, lat: 0 },
    ],
    source: "route_derived",
  };
}

function assessment(
  segmentId: string,
  band: RoadQualityAssessment["band"],
  score: number | null,
  confidence = 0.2,
): RoadQualityAssessment {
  return {
    segmentId,
    band,
    score,
    confidence,
    freshness: source.asOf,
    observationIds: [],
    sources: [source],
    qualityModelVersion: "0.2.0-prototype",
    method: score === null ? "unknown" : "prototype_template",
  };
}

function analysisFromPairs(
  pairs: Array<{ band: RoadQualityAssessment["band"]; score: number | null; length: number }>,
): RouteQualityAnalysis {
  const segments: RoadSegment[] = [];
  const assessments: RoadQualityAssessment[] = [];
  let cursor = 0;
  let good = 0;
  let moderate = 0;
  let poor = 0;
  let unknown = 0;

  pairs.forEach((pair, index) => {
    const id = `s${index}`;
    const from = cursor;
    const to = cursor + pair.length;
    cursor = to;
    segments.push(segment(id, from, to));
    assessments.push(assessment(id, pair.band, pair.score));
    if (pair.band === "good") good += pair.length;
    else if (pair.band === "moderate") moderate += pair.length;
    else if (pair.band === "poor") poor += pair.length;
    else unknown += pair.length;
  });

  return {
    routeId: "r",
    score: 50,
    band: "moderate",
    goodLengthMeters: good,
    moderateLengthMeters: moderate,
    poorLengthMeters: poor,
    unknownLengthMeters: unknown,
    segments,
    assessments,
    observations: [],
    confidence: 0.2,
    freshness: source.asOf,
    sources: [source],
    qualityModelVersion: "0.2.0-prototype",
    isPrototype: true,
    explanation: "test",
  };
}

describe("clusterJourneySections", () => {
  it("keeps all-good as one section", () => {
    const sections = clusterJourneySections(
      analysisFromPairs([
        { band: "good", score: 80, length: 500 },
        { band: "good", score: 82, length: 500 },
        { band: "good", score: 84, length: 500 },
      ]),
    );
    expect(sections).toHaveLength(1);
    expect(sections[0]!.band).toBe("good");
    expect(sections[0]!.lengthMeters).toBe(1500);
    expect(sections[0]!.score).toBe(82);
    expect(sections[0]!.segmentIds).toHaveLength(3);
  });

  it("keeps uniform moderate / poor routes as one section", () => {
    expect(
      clusterJourneySections(
        analysisFromPairs([
          { band: "moderate", score: 55, length: 400 },
          { band: "moderate", score: 50, length: 600 },
        ]),
      ),
    ).toHaveLength(1);
    expect(
      clusterJourneySections(
        analysisFromPairs([
          { band: "poor", score: 20, length: 500 },
          { band: "poor", score: 30, length: 500 },
        ]),
      ),
    ).toHaveLength(1);
  });

  it("merges adjacent same-band segments and splits on band change", () => {
    const sections = clusterJourneySections(
      analysisFromPairs([
        { band: "good", score: 80, length: 500 },
        { band: "good", score: 80, length: 500 },
        { band: "good", score: 80, length: 500 },
        { band: "moderate", score: 55, length: 500 },
        { band: "moderate", score: 55, length: 500 },
        { band: "poor", score: 28, length: 500 },
        { band: "poor", score: 28, length: 500 },
        { band: "poor", score: 28, length: 500 },
        { band: "good", score: 80, length: 500 },
        { band: "good", score: 80, length: 500 },
      ]),
    );
    expect(sections.map((section) => section.band)).toEqual(["good", "moderate", "poor", "good"]);
    expect(sections.map((section) => section.lengthMeters)).toEqual([1500, 1000, 1500, 1000]);
  });

  it("does not merge known with unknown in either direction", () => {
    const knownThenUnknown = clusterJourneySections(
      analysisFromPairs([
        { band: "good", score: 80, length: 500 },
        { band: "unknown", score: null, length: 500 },
      ]),
    );
    expect(knownThenUnknown.map((section) => section.band)).toEqual(["good", "unknown"]);

    const unknownThenKnown = clusterJourneySections(
      analysisFromPairs([
        { band: "unknown", score: null, length: 500 },
        { band: "poor", score: 20, length: 500 },
      ]),
    );
    expect(unknownThenKnown.map((section) => section.band)).toEqual(["unknown", "poor"]);
  });

  it("preserves route order and weighted section score", () => {
    const sections = clusterJourneySections(
      analysisFromPairs([
        { band: "poor", score: 10, length: 1000 },
        { band: "poor", score: 30, length: 1000 },
      ]),
    );
    expect(sections[0]!.fromMeters).toBe(0);
    expect(sections[0]!.toMeters).toBe(2000);
    expect(sections[0]!.score).toBe(20);
  });
});

describe("poorSectionSeverity", () => {
  function poorSection(length: number, score: number): JourneyQualitySection {
    return {
      id: "p",
      band: "poor",
      fromMeters: 0,
      toMeters: length,
      lengthMeters: length,
      score,
      segmentIds: ["a"],
      confidence: 0.2,
      isPrototype: true,
    };
  }

  it("prefers longer poor stretch over shorter lower score", () => {
    const shortWorse = poorSection(500, 10);
    const longMilder = poorSection(3000, 30);
    expect(poorSectionSeverity(longMilder)).toBeGreaterThan(poorSectionSeverity(shortWorse));
    expect(comparePoorSectionsBySeverity(shortWorse, longMilder)).toBeGreaterThan(0);
  });

  it("tie-breaks by length then earlier fromMeters", () => {
    const a: JourneyQualitySection = { ...poorSection(1000, 20), fromMeters: 100, toMeters: 1100 };
    const b: JourneyQualitySection = {
      ...poorSection(1000, 20),
      fromMeters: 0,
      toMeters: 1000,
      id: "b",
    };
    expect(comparePoorSectionsBySeverity(a, b)).toBeGreaterThan(0);
  });
});
