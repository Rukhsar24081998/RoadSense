import { describe, expect, it } from "vitest";

import { createCoverageAwareRoadQualityProvider } from "@/lib/providers/roadQuality/coverageAwareProvider";
import { NYC_COVERAGE_BBOX } from "@/lib/quality/external/nyc/constants";
import { routeIntersectsBbox } from "@/lib/quality/external/bbox";
import type { LonLat } from "@/types/geo";

/** India corridor — no NYC vertices. */
const BHUBANESWAR_ROUTE: LonLat[] = [
  { lon: 86.15, lat: 23.67 },
  { lon: 85.9, lat: 21.5 },
  { lon: 85.82, lat: 20.29 },
];

/** AABB spans NYC, but no vertex is inside the NYC coverage bbox. */
const US_TO_BHUBANESWAR_ROUTE: LonLat[] = [
  { lon: -81.69, lat: 41.5 }, // Cleveland — west/north of NYC coverage
  { lon: 0, lat: 30 },
  { lon: 85.82, lat: 20.29 },
];

const NYC_VERTEX_ROUTE: LonLat[] = [
  { lon: -73.99, lat: 40.75 },
  { lon: -73.985, lat: 40.74 },
];

describe("routeIntersectsBbox coverage gate", () => {
  it("detects routes with a vertex inside NYC", () => {
    expect(routeIntersectsBbox(NYC_VERTEX_ROUTE, NYC_COVERAGE_BBOX)).toBe(true);
  });

  it("does not treat India-local current-location corridors as NYC", () => {
    expect(routeIntersectsBbox(BHUBANESWAR_ROUTE, NYC_COVERAGE_BBOX)).toBe(false);
  });

  it("does not use whole-route AABB overlap as NYC coverage", () => {
    // AABB of this line crosses the NYC lon/lat box, but no vertex is inside.
    expect(routeIntersectsBbox(US_TO_BHUBANESWAR_ROUTE, NYC_COVERAGE_BBOX)).toBe(false);
  });
});

describe("coverage-aware quality for current-location style routes", () => {
  it("evaluates prototype quality for a geolocation origin route outside NYC", async () => {
    const provider = createCoverageAwareRoadQualityProvider();
    const routeId = "osrm:geolocation:23.66930,86.15110:place:bhubaneswar:450000:18000:0";

    const analysis = await provider.analyzeRoute({
      routeId,
      geometry: BHUBANESWAR_ROUTE,
      distanceMeters: 450_000,
    });

    expect(analysis.isPrototype).toBe(true);
    expect(analysis.segments.length).toBeGreaterThan(0);
    expect(analysis.assessments.length).toBeGreaterThan(0);

    const bands = new Set(analysis.assessments.map((a) => a.band));
    // Deterministic prototype patterns include known bands — not all-unknown NYC fallback.
    expect(bands.has("unknown") && bands.size === 1).toBe(false);
    expect(
      [...bands].some((band) => band === "good" || band === "moderate" || band === "poor"),
    ).toBe(true);
  });

  it("preserves the same analysis identity from planning into navigation inputs", async () => {
    const provider = createCoverageAwareRoadQualityProvider();
    const routeId = "osrm:geolocation:23.66930,86.15110:place:bhubaneswar:450000:18000:0";
    const input = {
      routeId,
      geometry: BHUBANESWAR_ROUTE,
      distanceMeters: 450_000,
    };

    const planning = await provider.analyzeRoute(input);
    const navigation = await provider.analyzeRoute(input);

    expect(navigation.routeId).toBe(planning.routeId);
    expect(navigation.isPrototype).toBe(planning.isPrototype);
    expect(navigation.assessments.map((a) => a.band)).toEqual(
      planning.assessments.map((a) => a.band),
    );
  });

  it("does not convert unknown assessments into good", async () => {
    const provider = createCoverageAwareRoadQualityProvider();
    const analysis = await provider.analyzeRoute({
      routeId: "osrm:geolocation:40.75000,-73.98000:place:soho:5000:900:0",
      geometry: NYC_VERTEX_ROUTE,
      distanceMeters: 1200,
    });

    // NYC real-data path: absent evidence stays unknown — never invent good.
    for (const assessment of analysis.assessments) {
      if (assessment.observationIds.length === 0) {
        expect(assessment.band).toBe("unknown");
        expect(assessment.band).not.toBe("good");
      }
    }
  });

  it("keeps long-haul routes without NYC vertices on the prototype path", async () => {
    const provider = createCoverageAwareRoadQualityProvider();
    const analysis = await provider.analyzeRoute({
      routeId: "osrm:geolocation:40.55000,-74.20000:place:bhubaneswar:12000000:500000:0",
      geometry: US_TO_BHUBANESWAR_ROUTE,
      distanceMeters: 12_000_000,
    });
    expect(analysis.isPrototype).toBe(true);
  });
});
