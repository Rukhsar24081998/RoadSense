import { describe, expect, it } from "vitest";

import {
  aggregateRouteQuality,
  assessmentsMatchSegments,
} from "@/lib/quality/aggregateRouteQuality";
import { createPrototypeAssessment } from "@/lib/quality/assessments";
import { segmentizeRoute } from "@/lib/quality/segmentizeRoute";
import { createPrototypeRoadQualityProvider } from "@/lib/providers/roadQuality/prototype/prototypeProvider";
import type { LonLat } from "@/types/geo";
import type { RoadSegment } from "@/types/roadQuality";

function lineByLon(startLon: number, endLon: number, lat: number, steps: number): LonLat[] {
  const points: LonLat[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    points.push({ lon: startLon + (endLon - startLon) * t, lat });
  }
  return points;
}

const source = {
  kind: "prototype" as const,
  label: "Prototype fixtures",
  asOf: "2026-08-09T00:00:00.000Z",
};

describe("aggregateRouteQuality", () => {
  it("aggregates mixed-quality assessments by length", () => {
    const segments: RoadSegment[] = [
      {
        id: "r:0-500",
        routeId: "r",
        fromMeters: 0,
        toMeters: 500,
        lengthMeters: 500,
        geometry: [
          { lon: 0, lat: 0 },
          { lon: 0.01, lat: 0 },
        ],
        source: "route_derived",
      },
      {
        id: "r:500-1000",
        routeId: "r",
        fromMeters: 500,
        toMeters: 1000,
        lengthMeters: 500,
        geometry: [
          { lon: 0.01, lat: 0 },
          { lon: 0.02, lat: 0 },
        ],
        source: "route_derived",
      },
    ];

    const assessments = [
      createPrototypeAssessment({
        segmentId: "r:0-500",
        score: 80,
        confidence: 0.2,
        freshness: source.asOf,
        observationIds: [],
        sources: [source],
        qualityModelVersion: "0.2.0-prototype",
      }),
      createPrototypeAssessment({
        segmentId: "r:500-1000",
        score: 20,
        confidence: 0.2,
        freshness: source.asOf,
        observationIds: ["obs-1"],
        sources: [source],
        qualityModelVersion: "0.2.0-prototype",
      }),
    ];

    const analysis = aggregateRouteQuality({
      routeId: "r",
      segments,
      assessments,
      observations: [],
      sources: [source],
      qualityModelVersion: "0.2.0-prototype",
      isPrototype: true,
      explanation: "test",
    });

    expect(analysis.score).toBe(50);
    expect(analysis.goodLengthMeters).toBe(500);
    expect(analysis.poorLengthMeters).toBe(500);
    expect(analysis.assessments).toHaveLength(2);
    expect(analysis.segments).toHaveLength(2);
    expect(analysis.isPrototype).toBe(true);
  });

  it("treats segments without assessments as unknown", () => {
    const segments: RoadSegment[] = [
      {
        id: "r:0-100",
        routeId: "r",
        fromMeters: 0,
        toMeters: 100,
        lengthMeters: 100,
        geometry: [
          { lon: 0, lat: 0 },
          { lon: 0.001, lat: 0 },
        ],
        source: "route_derived",
      },
    ];

    const analysis = aggregateRouteQuality({
      routeId: "r",
      segments,
      assessments: [],
      observations: [],
      sources: [source],
      qualityModelVersion: "0.2.0-prototype",
      isPrototype: true,
      explanation: "empty",
      defaultConfidence: 0,
      defaultFreshness: source.asOf,
    });

    expect(analysis.score).toBeNull();
    expect(analysis.band).toBe("unknown");
    expect(analysis.unknownLengthMeters).toBe(100);
  });

  it("detects route/segment mismatch for assessments", () => {
    const segments: RoadSegment[] = [
      {
        id: "r:0-100",
        routeId: "r",
        fromMeters: 0,
        toMeters: 100,
        lengthMeters: 100,
        geometry: [
          { lon: 0, lat: 0 },
          { lon: 0.001, lat: 0 },
        ],
        source: "route_derived",
      },
    ];
    const assessments = [
      createPrototypeAssessment({
        segmentId: "other:0-100",
        score: 50,
        confidence: 0.2,
        freshness: source.asOf,
        observationIds: [],
        sources: [source],
        qualityModelVersion: "0.2.0-prototype",
      }),
    ];
    expect(assessmentsMatchSegments(segments, assessments)).toBe(false);
  });
});

describe("PrototypeRoadQualityProvider", () => {
  it("returns layered analysis for a real-length route geometry", async () => {
    const geometry = lineByLon(0, 2000 / 111_320, 0, 40);
    const provider = createPrototypeRoadQualityProvider();
    const analysis = await provider.analyzeRoute({
      routeId: "osrm:demo",
      geometry,
      distanceMeters: 2000,
    });

    expect(analysis.isPrototype).toBe(true);
    expect(analysis.segments.length).toBeGreaterThan(1);
    expect(analysis.assessments.length).toBe(analysis.segments.length);
    expect(analysis.observations.length).toBeGreaterThan(0);
    expect(analysis.qualityModelVersion).toBe("0.2.0-prototype");
    expect(analysis.score).not.toBeNull();
    expect(analysis.explanation.toLowerCase()).toContain("prototype");
    expect(analysis.explanation.toLowerCase()).toContain("pattern");

    for (const segment of analysis.segments) {
      expect(segment.source).toBe("route_derived");
      expect(segment.geometry.length).toBeGreaterThanOrEqual(2);
      expect(segment.id).toMatch(/^osrm:demo:\d+-\d+$/);
    }

    const segmentsOnly = provider.segmentize?.({
      routeId: "osrm:demo",
      geometry,
      distanceMeters: 2000,
    });
    expect(segmentsOnly?.length).toBe(analysis.segments.length);
  });

  it("is deterministic for the same routeId", async () => {
    const geometry = lineByLon(0, 10_000 / 111_320, 0, 80);
    const provider = createPrototypeRoadQualityProvider();
    const input = {
      routeId: "osrm:bokaro-ranchi:demo",
      geometry,
      distanceMeters: 10_000,
    };
    const first = await provider.analyzeRoute(input);
    const second = await provider.analyzeRoute(input);
    expect(first.score).toBe(second.score);
    expect(first.band).toBe(second.band);
    expect(first.poorLengthMeters).toBe(second.poorLengthMeters);
    expect(first.moderateLengthMeters).toBe(second.moderateLengthMeters);
    expect(first.goodLengthMeters).toBe(second.goodLengthMeters);
  });

  it("does not collapse materially different routeIds onto one identical assessment", async () => {
    const geometry = lineByLon(0, 50_000 / 111_320, 0, 120);
    const provider = createPrototypeRoadQualityProvider();
    const routeIds = [
      "osrm:bokaro-ranchi",
      "osrm:bhubaneswar-bokaro",
      "osrm:local-short-trip",
      "osrm:delhi-corridor",
      "osrm:ranchi-jamshedpur",
      "osrm:patna-gaya",
    ];

    const analyses = [];
    for (const routeId of routeIds) {
      analyses.push(
        await provider.analyzeRoute({
          routeId,
          geometry,
          distanceMeters: 50_000,
        }),
      );
    }

    for (const analysis of analyses) {
      expect(analysis.isPrototype).toBe(true);
      expect(analysis.score).not.toBeNull();
    }

    const fingerprints = new Set(
      analyses.map(
        (analysis) =>
          `${analysis.score}|${analysis.band}|${Math.round(analysis.goodLengthMeters)}|${Math.round(analysis.moderateLengthMeters)}|${Math.round(analysis.poorLengthMeters)}`,
      ),
    );
    expect(fingerprints.size).toBeGreaterThan(1);
  });

  it("handles empty quality geometry without throwing", async () => {
    const provider = createPrototypeRoadQualityProvider();
    const analysis = await provider.analyzeRoute({
      routeId: "empty",
      geometry: [],
      distanceMeters: 0,
    });
    expect(analysis.segments).toEqual([]);
    expect(analysis.score).toBeNull();
    expect(analysis.isPrototype).toBe(true);
  });

  it("segmentizeRoute total length matches provider segments", () => {
    const geometry = lineByLon(0, 1500 / 111_320, 0, 20);
    const segments = segmentizeRoute(geometry, {
      routeId: "t",
      targetLengthMeters: 500,
    });
    const covered = segments.reduce((sum, segment) => sum + segment.lengthMeters, 0);
    expect(covered).toBeCloseTo(segments.at(-1)!.toMeters, 6);
  });
});
