import { describe, expect, it } from "vitest";

import { buildCumulativeRoute, nearestPointOnRoute } from "@/lib/quality/geoDistance";
import { resolveRoutePositions } from "@/lib/sensors/resolveRoutePosition";
import type { RoughnessEvent } from "@/types/sensor";
import type { LonLat } from "@/types/geo";

const geometry: LonLat[] = [
  { lon: 86.1511, lat: 23.6693 },
  { lon: 86.14, lat: 23.66 },
  { lon: 86.13, lat: 23.65 },
  { lon: 86.12, lat: 23.64 },
];

function event(
  partial: Partial<RoughnessEvent> & Pick<RoughnessEvent, "lat" | "lon">,
): RoughnessEvent {
  return {
    id: "e1",
    kind: "vibration_anomaly",
    tStart: 1,
    tEnd: 1.2,
    peak: 5,
    rms: 2,
    hitCount: 1,
    speedContext: "normal",
    accuracyM: 8,
    associated: false,
    routeMeters: null,
    fromMeters: null,
    toMeters: null,
    snapDistanceMeters: null,
    ...partial,
  };
}

describe("resolveRoutePositions", () => {
  it("associates an on-route event with meters", () => {
    const cumulative = buildCumulativeRoute(geometry)!;
    const mid = {
      lon: (geometry[1]!.lon + geometry[2]!.lon) / 2,
      lat: (geometry[1]!.lat + geometry[2]!.lat) / 2,
    };
    const nearest = nearestPointOnRoute(cumulative, mid);
    expect(nearest.distanceMeters).toBeLessThan(5);

    const result = resolveRoutePositions([event({ lat: mid.lat, lon: mid.lon })], geometry);
    expect(result.associatedCount).toBe(1);
    expect(result.events[0]!.associated).toBe(true);
    expect(result.events[0]!.routeMeters).toBeGreaterThan(0);
    expect(result.events[0]!.fromMeters).toBeLessThan(result.events[0]!.toMeters!);
  });

  it("associates a point between vertices", () => {
    const a = geometry[0]!;
    const b = geometry[1]!;
    const point = { lon: (a.lon + b.lon) / 2, lat: (a.lat + b.lat) / 2 };
    const result = resolveRoutePositions([event({ lat: point.lat, lon: point.lon })], geometry);
    expect(result.events[0]!.associated).toBe(true);
  });

  it("leaves far off-route events unassociated", () => {
    const result = resolveRoutePositions(
      [event({ lat: 23.6693 + 0.05, lon: 86.1511 + 0.05 })],
      geometry,
    );
    expect(result.unassociatedCount).toBe(1);
    expect(result.events[0]!.associated).toBe(false);
    expect(result.events[0]!.fromMeters).toBeNull();
  });

  it("widens meter window when GPS accuracy is poor", () => {
    const mid = geometry[1]!;
    const good = resolveRoutePositions(
      [event({ lat: mid.lat, lon: mid.lon, accuracyM: 5 })],
      geometry,
    );
    const poor = resolveRoutePositions(
      [event({ lat: mid.lat, lon: mid.lon, accuracyM: 55 })],
      geometry,
    );
    const goodWidth = good.events[0]!.toMeters! - good.events[0]!.fromMeters!;
    const poorWidth = poor.events[0]!.toMeters! - poor.events[0]!.fromMeters!;
    expect(poorWidth).toBeGreaterThan(goodWidth);
  });
});
