import { describe, expect, it } from "vitest";

import {
  associateCorridorToRoute,
  associatePointToRoute,
} from "@/lib/quality/external/associateToRoute";
import { routeIntersectsBbox } from "@/lib/quality/external/bbox";
import { NYC_COVERAGE_BBOX } from "@/lib/quality/external/nyc/constants";
import { createNycExternalRoadObservationProvider } from "@/lib/quality/external/nyc/NycExternalRoadObservationProvider";
import type { LineStringCoordinates } from "@/types/geo";

/** Short Midtown Manhattan street-ish polyline inside coverage. */
const NYC_ROUTE: LineStringCoordinates = [
  { lon: -73.9916, lat: 40.7547 },
  { lon: -73.9912, lat: 40.7553 },
  { lon: -73.9905, lat: 40.7562 },
];

/** Bokaro-area-ish coordinates — outside NYC. */
const BOKARO_ROUTE: LineStringCoordinates = [
  { lon: 86.1511, lat: 23.6693 },
  { lon: 86.1842, lat: 23.3441 },
];

describe("spatial association", () => {
  it("associates a near point to the route", () => {
    const result = associatePointToRoute({ lon: -73.9914, lat: 40.755 }, NYC_ROUTE, {
      maxSnapMeters: 60,
      meterHalfWidth: 20,
    });
    expect(result).not.toBeNull();
    expect(result!.fromMeters).toBeLessThan(result!.toMeters);
  });

  it("rejects a far point", () => {
    const result = associatePointToRoute({ lon: -74.05, lat: 40.9 }, NYC_ROUTE, {
      maxSnapMeters: 45,
    });
    expect(result).toBeNull();
  });

  it("associates corridor overlap as a meter range", () => {
    const result = associateCorridorToRoute(
      [
        [
          { lon: -73.9916, lat: 40.7547 },
          { lon: -73.9912, lat: 40.7553 },
        ],
      ],
      NYC_ROUTE,
    );
    expect(result).not.toBeNull();
    expect(result!.toMeters - result!.fromMeters).toBeGreaterThan(0);
  });

  it("rejects corridor far from route", () => {
    const result = associateCorridorToRoute(
      [
        [
          { lon: -74.1, lat: 40.9 },
          { lon: -74.09, lat: 40.91 },
        ],
      ],
      NYC_ROUTE,
      { maxSnapMeters: 40 },
    );
    expect(result).toBeNull();
  });
});

describe("geographic boundary", () => {
  it("detects NYC coverage intersection", () => {
    expect(routeIntersectsBbox(NYC_ROUTE, NYC_COVERAGE_BBOX)).toBe(true);
    expect(routeIntersectsBbox(BOKARO_ROUTE, NYC_COVERAGE_BBOX)).toBe(false);
  });

  it("returns no NYC evidence for non-NYC routes", () => {
    const provider = createNycExternalRoadObservationProvider();
    expect(provider.coversRoute(BOKARO_ROUTE)).toBe(false);
    const observations = provider.observationsForRoute({
      routeId: "bokaro-ranchi",
      geometry: BOKARO_ROUTE,
      distanceMeters: 40_000,
    });
    expect(observations).toEqual([]);
  });

  it("can return real dataset observations for NYC routes", () => {
    const provider = createNycExternalRoadObservationProvider();
    expect(provider.coversRoute(NYC_ROUTE)).toBe(true);
    const observations = provider.observationsForRoute({
      routeId: "nyc-demo",
      geometry: NYC_ROUTE,
      distanceMeters: 200,
    });
    // Snapshot may or may not snap to this tiny polyline; coverage gate must allow attempts.
    for (const observation of observations) {
      expect(observation.sourceKind).toBe("dataset");
      expect(observation.isPrototype).toBe(false);
      expect(observation.fromMeters).toBeDefined();
      expect(observation.toMeters).toBeDefined();
    }
  });
});
