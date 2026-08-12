import { describe, expect, it } from "vitest";

import {
  emptyQualityCollection,
  resolveQualityOverlay,
  segmentToQualityFeature,
  toQualityGeoJson,
} from "@/lib/quality/toQualityGeoJson";
import type { RoadQualityAssessment, RoadSegment, RouteQualityAnalysis } from "@/types/roadQuality";

const source = {
  kind: "prototype" as const,
  label: "Prototype fixtures",
  asOf: "2026-08-09T00:00:00.000Z",
};

function makeSegment(id: string, from: number, to: number): RoadSegment {
  return {
    id,
    routeId: "route-1",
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

function makeAssessment(
  segmentId: string,
  score: number | null,
  band: RoadQualityAssessment["band"],
): RoadQualityAssessment {
  return {
    segmentId,
    score,
    band,
    confidence: 0.2,
    freshness: source.asOf,
    observationIds: score === null ? [] : ["obs-1"],
    sources: [source],
    qualityModelVersion: "0.2.0-prototype",
    method: score === null ? "unknown" : "prototype_template",
  };
}

function makeAnalysis(overrides?: Partial<RouteQualityAnalysis>): RouteQualityAnalysis {
  const segments = [
    makeSegment("route-1:0-500", 0, 500),
    makeSegment("route-1:500-1000", 500, 1000),
  ];
  const assessments = [
    makeAssessment("route-1:0-500", 82, "good"),
    makeAssessment("route-1:500-1000", null, "unknown"),
  ];
  return {
    routeId: "route-1",
    score: 82,
    band: "good",
    poorLengthMeters: 0,
    moderateLengthMeters: 0,
    goodLengthMeters: 500,
    unknownLengthMeters: 500,
    segments,
    observations: [],
    assessments,
    confidence: 0.2,
    freshness: source.asOf,
    sources: [source],
    qualityModelVersion: "0.2.0-prototype",
    isPrototype: true,
    explanation: "Prototype / simulated",
    ...overrides,
  };
}

describe("toQualityGeoJson", () => {
  it("maps valid segments with score/band/prototype properties", () => {
    const collection = toQualityGeoJson(makeAnalysis());
    expect(collection.type).toBe("FeatureCollection");
    expect(collection.features).toHaveLength(2);

    const good = collection.features[0]!;
    expect(good.geometry.type).toBe("LineString");
    expect(good.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    expect(good.properties.segmentId).toBe("route-1:0-500");
    expect(good.properties.qualityScore).toBe(82);
    expect(good.properties.band).toBe("good");
    expect(good.properties.prototype).toBe(true);
    expect(good.properties.observationCount).toBe(1);
    expect(good.properties.confidence).toBe(0.2);
  });

  it("preserves unknown assessments as unknown (not good)", () => {
    const collection = toQualityGeoJson(makeAnalysis());
    const unknown = collection.features[1]!;
    expect(unknown.properties.band).toBe("unknown");
    expect(unknown.properties.qualityScore).toBeNull();
    expect(unknown.properties.band).not.toBe("good");
  });

  it("skips invalid geometry", () => {
    const segment: RoadSegment = {
      ...makeSegment("bad", 0, 10),
      geometry: [{ lon: 0, lat: 0 }],
    };
    expect(
      segmentToQualityFeature({
        segment,
        assessment: makeAssessment("bad", 50, "moderate"),
        isPrototype: true,
      }),
    ).toBeNull();
  });

  it("supports multiple segments in one source", () => {
    const analysis = makeAnalysis({
      segments: [makeSegment("a", 0, 100), makeSegment("b", 100, 200), makeSegment("c", 200, 300)],
      assessments: [
        makeAssessment("a", 80, "good"),
        makeAssessment("b", 50, "moderate"),
        makeAssessment("c", 20, "poor"),
      ],
    });
    expect(toQualityGeoJson(analysis).features).toHaveLength(3);
  });
});

describe("resolveQualityOverlay lifecycle", () => {
  it("returns empty when route is cleared", () => {
    expect(resolveQualityOverlay(null, makeAnalysis())).toEqual(emptyQualityCollection());
    expect(resolveQualityOverlay(undefined, null)).toEqual(emptyQualityCollection());
  });

  it("returns empty when analysis is missing (failed / pending)", () => {
    expect(resolveQualityOverlay("route-1", null).features).toHaveLength(0);
  });

  it("returns empty on route/analysis mismatch (stale quality)", () => {
    expect(resolveQualityOverlay("other-route", makeAnalysis()).features).toHaveLength(0);
  });

  it("replaces overlay for a matching new route analysis", () => {
    const first = resolveQualityOverlay("route-1", makeAnalysis());
    expect(first.features).toHaveLength(2);

    const nextAnalysis = makeAnalysis({
      routeId: "route-2",
      segments: [makeSegment("route-2:0-400", 0, 400)],
      assessments: [makeAssessment("route-2:0-400", 40, "moderate")],
    });
    const second = resolveQualityOverlay("route-2", nextAnalysis);
    expect(second.features).toHaveLength(1);
    expect(second.features[0]!.properties.segmentId).toBe("route-2:0-400");
    expect(second.features[0]!.properties.band).toBe("moderate");
  });
});
