import { describe, expect, it } from "vitest";

import { createCoverageAwareRoadQualityProvider } from "@/lib/providers/roadQuality/coverageAwareProvider";
import { createNycDatasetRoadQualityProvider } from "@/lib/providers/roadQuality/dataset/nycDatasetProvider";
import { createNycExternalRoadObservationProvider } from "@/lib/quality/external/nyc/NycExternalRoadObservationProvider";
import { fuseSegmentAssessment } from "@/lib/quality/fusion/fuseSegmentAssessment";
import { createNycDatasetFusionConfig } from "@/lib/quality/external/nyc/constants";
import { segmentizeRoute } from "@/lib/quality/segmentizeRoute";
import type { LineStringCoordinates } from "@/types/geo";
import type { RoadQualityObservation } from "@/types/roadQuality";

const NYC_ROUTE: LineStringCoordinates = [
  { lon: -73.9916, lat: 40.7547 },
  { lon: -73.9912, lat: 40.7553 },
  { lon: -73.9908, lat: 40.756 },
  { lon: -73.9902, lat: 40.7568 },
  { lon: -73.9895, lat: 40.7578 },
];

const BOKARO_ROUTE: LineStringCoordinates = [
  { lon: 86.1511, lat: 23.6693 },
  { lon: 86.2, lat: 23.5 },
  { lon: 86.1842, lat: 23.3441 },
];

function observation(
  overrides: Partial<RoadQualityObservation> & Pick<RoadQualityObservation, "id">,
): RoadQualityObservation {
  return {
    kind: "rough_surface",
    severity: "medium",
    summary: "test",
    sourceKind: "dataset",
    sourceLabel: "NYC DOT Street Pavement Ratings",
    observedAt: "2026-06-01T00:00:00.000Z",
    trust: 0.65,
    isPrototype: false,
    fromMeters: 0,
    toMeters: 80,
    journeyId: `dataset:test:${overrides.id}`,
    ...overrides,
  };
}

describe("Phase 10 fusion with NYC evidence", () => {
  it("fuses NYC DOT-only adverse evidence into a known assessment when sufficient", () => {
    const segments = segmentizeRoute(NYC_ROUTE, { routeId: "r1", targetLengthMeters: 200 });
    const segment = segments[0]!;
    const result = fuseSegmentAssessment({
      segment,
      observations: [
        observation({
          id: "dot-1",
          fromMeters: segment.fromMeters,
          toMeters: segment.toMeters,
          journeyId: "dataset:nyc-pavement:a",
        }),
      ],
      asOf: "2026-08-09T00:00:00.000Z",
      config: createNycDatasetFusionConfig(),
    });
    expect(result.assessment.method).toBe("fused");
    expect(result.assessment.sources.some((s) => s.kind === "dataset")).toBe(true);
  });

  it("applies lower trust for 311-only evidence", () => {
    const segments = segmentizeRoute(NYC_ROUTE, { routeId: "r1", targetLengthMeters: 200 });
    const segment = segments[0]!;
    const result = fuseSegmentAssessment({
      segment,
      observations: [
        observation({
          id: "311-1",
          kind: "other",
          trust: 0.4,
          sourceLabel: "NYC 311 Street Condition reports",
          fromMeters: segment.fromMeters,
          toMeters: segment.toMeters,
          journeyId: "dataset:nyc-311:1",
        }),
      ],
      asOf: "2026-08-09T00:00:00.000Z",
      config: createNycDatasetFusionConfig(),
    });
    expect(result.assessment.method).toBe("fused");
    // May be unknown if single low-trust unit is insufficient — never fabricates "good".
    if (result.assessment.score !== null) {
      expect(result.assessment.band).not.toBe("good");
    }
  });

  it("keeps DOT + 311 provenance when both overlap", () => {
    const segments = segmentizeRoute(NYC_ROUTE, { routeId: "r1", targetLengthMeters: 200 });
    const segment = segments[0]!;
    const result = fuseSegmentAssessment({
      segment,
      observations: [
        observation({
          id: "dot-1",
          fromMeters: segment.fromMeters,
          toMeters: segment.toMeters,
          journeyId: "dataset:nyc-pavement:a",
        }),
        observation({
          id: "311-1",
          kind: "other",
          trust: 0.4,
          sourceLabel: "NYC 311 Street Condition reports",
          fromMeters: segment.fromMeters + 5,
          toMeters: segment.toMeters,
          journeyId: "dataset:nyc-311:1",
        }),
      ],
      asOf: "2026-08-09T00:00:00.000Z",
      config: createNycDatasetFusionConfig(),
    });
    expect(result.assessment.observationIds).toEqual(expect.arrayContaining(["dot-1", "311-1"]));
    expect(result.assessment.sources.some((s) => s.kind === "dataset")).toBe(true);
  });

  it("dedupes duplicate same-journey nearby evidence", () => {
    const segments = segmentizeRoute(NYC_ROUTE, { routeId: "r1", targetLengthMeters: 200 });
    const segment = segments[0]!;
    const result = fuseSegmentAssessment({
      segment,
      observations: [
        observation({
          id: "dup-1",
          fromMeters: segment.fromMeters,
          toMeters: segment.fromMeters + 40,
          journeyId: "dataset:nyc-pavement:same",
        }),
        observation({
          id: "dup-2",
          fromMeters: segment.fromMeters + 5,
          toMeters: segment.fromMeters + 45,
          journeyId: "dataset:nyc-pavement:same",
        }),
      ],
      asOf: "2026-08-09T00:00:00.000Z",
      config: createNycDatasetFusionConfig(),
    });
    expect(result.independentGroupCount).toBe(1);
  });

  it("treats very stale evidence as insufficient alone", () => {
    const segments = segmentizeRoute(NYC_ROUTE, { routeId: "r1", targetLengthMeters: 200 });
    const segment = segments[0]!;
    const result = fuseSegmentAssessment({
      segment,
      observations: [
        observation({
          id: "stale",
          observedAt: "2010-01-01T00:00:00.000Z",
          fromMeters: segment.fromMeters,
          toMeters: segment.toMeters,
          journeyId: "dataset:nyc-pavement:stale",
        }),
      ],
      asOf: "2026-08-09T00:00:00.000Z",
      config: createNycDatasetFusionConfig(),
    });
    expect(result.assessment.score).toBeNull();
    expect(result.assessment.band).toBe("unknown");
  });
});

describe("NycDatasetRoadQualityProvider", () => {
  it("marks NYC analyses as non-prototype", async () => {
    const provider = createNycDatasetRoadQualityProvider({
      asOf: "2026-08-09T12:00:00.000Z",
    });
    const analysis = await provider.analyzeRoute({
      routeId: "nyc-demo",
      geometry: NYC_ROUTE,
      distanceMeters: 400,
    });
    expect(analysis.isPrototype).toBe(false);
    expect(analysis.explanation.toLowerCase()).toContain("nyc");
    expect(analysis.observations.every((o) => o.isPrototype === false)).toBe(true);
  });

  it("does not invent good scores when no observations associate", async () => {
    const provider = createNycDatasetRoadQualityProvider({
      asOf: "2026-08-09T12:00:00.000Z",
      externalProvider: createNycExternalRoadObservationProvider({
        bundle: {
          regionId: "nyc",
          coverageBbox: [-74.03, 40.68, -73.96, 40.78],
          retrievedAt: "2026-08-09T00:00:00Z",
          attribution: "test",
          pavementRecords: [],
          potholeRecords: [],
        },
      }),
    });
    const analysis = await provider.analyzeRoute({
      routeId: "nyc-empty",
      geometry: NYC_ROUTE,
      distanceMeters: 400,
    });
    expect(analysis.score).toBeNull();
    expect(analysis.goodLengthMeters).toBe(0);
    expect(analysis.unknownLengthMeters).toBeGreaterThan(0);
  });
});

describe("CoverageAwareRoadQualityProvider", () => {
  it("uses prototype path outside NYC", async () => {
    const provider = createCoverageAwareRoadQualityProvider();
    const analysis = await provider.analyzeRoute({
      routeId: "bokaro",
      geometry: BOKARO_ROUTE,
      distanceMeters: 40_000,
    });
    expect(analysis.isPrototype).toBe(true);
    expect(analysis.observations.every((o) => o.sourceKind !== "dataset" || o.isPrototype)).toBe(
      true,
    );
    expect(analysis.observations.some((o) => o.sourceLabel.toLowerCase().includes("nyc"))).toBe(
      false,
    );
  });

  it("uses NYC real path inside coverage", async () => {
    const provider = createCoverageAwareRoadQualityProvider();
    const analysis = await provider.analyzeRoute({
      routeId: "nyc",
      geometry: NYC_ROUTE,
      distanceMeters: 400,
    });
    expect(analysis.isPrototype).toBe(false);
  });
});
