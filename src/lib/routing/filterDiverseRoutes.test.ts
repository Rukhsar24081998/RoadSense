import { describe, expect, it } from "vitest";

import {
  estimateOverlapFraction,
  filterDiverseRoutes,
  isMeaningfullyDifferent,
} from "@/lib/routing/filterDiverseRoutes";
import type { Place } from "@/types/place";
import type { RouteSummary } from "@/types/route";

const origin: Place = {
  id: "o",
  label: "O",
  coordinates: { lat: 23.67, lng: 86.15 },
  source: "nominatim",
};

const destination: Place = {
  id: "d",
  label: "D",
  coordinates: { lat: 23.37, lng: 85.33 },
  source: "nominatim",
};

function route(partial: Partial<RouteSummary> & Pick<RouteSummary, "id">): RouteSummary {
  return {
    distanceMeters: 100_000,
    durationSeconds: 3600,
    geometry: [
      { lon: 86.15, lat: 23.67 },
      { lon: 85.33, lat: 23.37 },
    ],
    origin,
    destination,
    source: "osrm",
    ...partial,
  };
}

describe("filterDiverseRoutes", () => {
  it("always retains the fastest route", () => {
    const a = route({ id: "fast", durationSeconds: 3000, distanceMeters: 90_000 });
    const b = route({
      id: "slow",
      durationSeconds: 4000,
      distanceMeters: 110_000,
      geometry: [
        { lon: 86.15, lat: 23.67 },
        { lon: 86.0, lat: 24.0 },
        { lon: 85.33, lat: 23.37 },
      ],
    });
    const kept = filterDiverseRoutes([b, a]);
    expect(kept[0]!.id).toBe("fast");
  });

  it("rejects identical routes", () => {
    const a = route({ id: "a", durationSeconds: 3000, distanceMeters: 90_000 });
    const b = route({ id: "b", durationSeconds: 3010, distanceMeters: 90_100 });
    expect(isMeaningfullyDifferent(a, b)).toBe(false);
    expect(filterDiverseRoutes([a, b])).toHaveLength(1);
  });

  it("rejects near-duplicate geometry with small metric deltas", () => {
    const a = route({
      id: "a",
      durationSeconds: 3600,
      distanceMeters: 100_000,
      geometry: [
        { lon: 86.0, lat: 23.6 },
        { lon: 85.7, lat: 23.5 },
        { lon: 85.4, lat: 23.4 },
      ],
    });
    const b = route({
      id: "b",
      durationSeconds: 3650,
      distanceMeters: 100_500,
      geometry: [
        { lon: 86.0005, lat: 23.6005 },
        { lon: 85.7005, lat: 23.5005 },
        { lon: 85.4005, lat: 23.4005 },
      ],
    });
    expect(estimateOverlapFraction(a.geometry, b.geometry)).toBeGreaterThan(0.85);
    expect(isMeaningfullyDifferent(a, b)).toBe(false);
  });

  it("accepts meaningfully different duration", () => {
    const a = route({ id: "a", durationSeconds: 3600, distanceMeters: 100_000 });
    const b = route({
      id: "b",
      durationSeconds: 3600 + 200,
      distanceMeters: 100_000,
      geometry: a.geometry,
    });
    expect(isMeaningfullyDifferent(a, b)).toBe(true);
  });

  it("accepts meaningfully different distance", () => {
    const a = route({ id: "a", durationSeconds: 3600, distanceMeters: 100_000 });
    const b = route({
      id: "b",
      durationSeconds: 3610,
      distanceMeters: 103_000,
      geometry: a.geometry,
    });
    expect(isMeaningfullyDifferent(a, b)).toBe(true);
  });

  it("accepts low-overlap alternate corridor", () => {
    const a = route({
      id: "a",
      durationSeconds: 3600,
      distanceMeters: 100_000,
      geometry: [
        { lon: 86.15, lat: 23.67 },
        { lon: 85.9, lat: 23.55 },
        { lon: 85.33, lat: 23.37 },
      ],
    });
    const b = route({
      id: "b",
      durationSeconds: 3650,
      distanceMeters: 101_000,
      geometry: [
        { lon: 86.15, lat: 23.67 },
        { lon: 86.2, lat: 22.8 },
        { lon: 85.0, lat: 22.9 },
        { lon: 85.33, lat: 23.37 },
      ],
    });
    expect(isMeaningfullyDifferent(a, b)).toBe(true);
    expect(filterDiverseRoutes([a, b])).toHaveLength(2);
  });
});
