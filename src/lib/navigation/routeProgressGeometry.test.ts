import { describe, expect, it } from "vitest";

import {
  buildOffRouteConnector,
  routeMetersToGeometryMeters,
  splitRouteGeometryByProgress,
} from "@/lib/navigation/routeProgressGeometry";
import type { Place } from "@/types/place";
import type { RouteSummary } from "@/types/route";

const place = (id: string, lon: number, lat: number): Place => ({
  id,
  label: id,
  coordinates: { lng: lon, lat },
  source: "nominatim",
});

function makeRoute(): RouteSummary {
  return {
    id: "r1",
    source: "osrm",
    distanceMeters: 1000,
    durationSeconds: 100,
    geometry: [
      { lon: 0, lat: 0 },
      { lon: 0.005, lat: 0 },
      { lon: 0.01, lat: 0 },
    ],
    origin: place("a", 0, 0),
    destination: place("b", 0.01, 0),
  };
}

describe("routeProgressGeometry", () => {
  it("maps OSRM progress onto geometry meters", () => {
    expect(routeMetersToGeometryMeters(500, 1000, 2000)).toBe(1000);
    expect(routeMetersToGeometryMeters(0, 1000, 2000)).toBe(0);
  });

  it("splits completed behind and remaining ahead", () => {
    const route = makeRoute();
    const split = splitRouteGeometryByProgress({
      route,
      progressMeters: 500,
    });
    expect(split).not.toBeNull();
    expect(split!.completed.length).toBeGreaterThanOrEqual(2);
    expect(split!.remaining.length).toBeGreaterThanOrEqual(2);
    // Midpoint should be near lon 0.005
    const lastCompleted = split!.completed[split!.completed.length - 1]!;
    expect(lastCompleted.lon).toBeGreaterThan(0.002);
    expect(lastCompleted.lon).toBeLessThan(0.008);
    const firstRemaining = split!.remaining[0]!;
    expect(firstRemaining.lon).toBeCloseTo(lastCompleted.lon, 5);
  });

  it("builds an off-route connector between GPS and snap point", () => {
    const line = buildOffRouteConnector({ lon: 1, lat: 1 }, { lon: 1.01, lat: 1 });
    expect(line).toHaveLength(2);
  });
});
