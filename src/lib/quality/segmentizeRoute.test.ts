import { describe, expect, it } from "vitest";

import {
  buildCumulativeRoute,
  haversineMeters,
  pointAtDistance,
  sliceGeometryByMeters,
} from "@/lib/quality/geoDistance";
import { buildSegmentId, segmentizeRoute } from "@/lib/quality/segmentizeRoute";
import type { LonLat } from "@/types/geo";

/** Roughly eastward line near the equator (~111.32 km per degree lon). */
function lineByLon(startLon: number, endLon: number, lat: number, steps: number): LonLat[] {
  const points: LonLat[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    points.push({ lon: startLon + (endLon - startLon) * t, lat });
  }
  return points;
}

describe("haversineMeters / cumulative route", () => {
  it("computes cumulative distance along a polyline", () => {
    // ~1000 m east at equator
    const geometry = lineByLon(0, 1000 / 111_320, 0, 10);
    const cumulative = buildCumulativeRoute(geometry);
    expect(cumulative).not.toBeNull();
    expect(cumulative!.totalMeters).toBeGreaterThan(950);
    expect(cumulative!.totalMeters).toBeLessThan(1050);
    expect(cumulative!.cumulativeMeters[0]).toBe(0);
    expect(cumulative!.cumulativeMeters.at(-1)).toBe(cumulative!.totalMeters);
  });

  it("returns null for invalid / zero geometry", () => {
    expect(buildCumulativeRoute([])).toBeNull();
    expect(buildCumulativeRoute([{ lon: 0, lat: 0 }])).toBeNull();
    expect(
      buildCumulativeRoute([
        { lon: 1, lat: 1 },
        { lon: 1, lat: 1 },
      ]),
    ).toBeNull();
  });
});

describe("segmentizeRoute", () => {
  it("segments a short route into a single piece when shorter than target", () => {
    const geometry = lineByLon(0, 200 / 111_320, 0, 4);
    const segments = segmentizeRoute(geometry, {
      routeId: "route-short",
      targetLengthMeters: 500,
    });
    expect(segments).toHaveLength(1);
    expect(segments[0]!.fromMeters).toBe(0);
    expect(segments[0]!.toMeters).toBeCloseTo(segments[0]!.lengthMeters, 5);
    expect(segments[0]!.id).toBe(
      buildSegmentId("route-short", segments[0]!.fromMeters, segments[0]!.toMeters),
    );
    expect(segments[0]!.source).toBe("route_derived");
    expect(segments[0]!.geometry.length).toBeGreaterThanOrEqual(2);
  });

  it("creates multiple segments with meter-range identity on a long route", () => {
    const geometry = lineByLon(0, 1500 / 111_320, 0, 30);
    const segments = segmentizeRoute(geometry, {
      routeId: "route-long",
      targetLengthMeters: 500,
    });

    expect(segments.length).toBeGreaterThanOrEqual(3);
    expect(segments[0]!.fromMeters).toBe(0);
    expect(segments[0]!.toMeters).toBeCloseTo(500, 0);

    for (let i = 1; i < segments.length; i += 1) {
      expect(segments[i]!.fromMeters).toBeCloseTo(segments[i - 1]!.toMeters, 6);
    }

    const last = segments[segments.length - 1]!;
    expect(last.toMeters).toBeCloseTo(buildCumulativeRoute(geometry)!.totalMeters, 0);
    // Final segment may be shorter than target.
    expect(last.lengthMeters).toBeLessThanOrEqual(500 + 1);
  });

  it("interpolates boundaries between sparse vertices", () => {
    // Two vertices spanning ~1000 m — boundary at 500 m must be interpolated.
    const geometry: LonLat[] = [
      { lon: 0, lat: 0 },
      { lon: 1000 / 111_320, lat: 0 },
    ];
    const segments = segmentizeRoute(geometry, {
      routeId: "sparse",
      targetLengthMeters: 500,
    });

    expect(segments.length).toBe(2);
    const midLon = segments[0]!.geometry.at(-1)!.lon;
    expect(midLon).toBeGreaterThan(0);
    expect(midLon).toBeLessThan(geometry[1]!.lon);
    expect(segments[0]!.geometry).toHaveLength(2);
    expect(segments[1]!.geometry).toHaveLength(2);
  });

  it("preserves intermediate vertices on dense geometry", () => {
    const geometry = lineByLon(0, 1000 / 111_320, 0, 50);
    const segments = segmentizeRoute(geometry, {
      routeId: "dense",
      targetLengthMeters: 500,
    });
    expect(segments.length).toBeGreaterThanOrEqual(2);
    for (const segment of segments) {
      expect(segment.geometry.length).toBeGreaterThanOrEqual(2);
      expect(segment.lengthMeters).toBeGreaterThan(0);
    }
  });

  it("returns empty array for invalid inputs", () => {
    expect(segmentizeRoute([], { routeId: "x", targetLengthMeters: 500 })).toEqual([]);
    expect(
      segmentizeRoute(lineByLon(0, 0.01, 0, 2), {
        routeId: "x",
        targetLengthMeters: 0,
      }),
    ).toEqual([]);
  });

  it("does not use chunk index as segment identity", () => {
    const geometry = lineByLon(0, 1200 / 111_320, 0, 20);
    const segments = segmentizeRoute(geometry, {
      routeId: "id-check",
      targetLengthMeters: 400,
    });
    for (const segment of segments) {
      expect(segment.id).toContain(":");
      expect(segment.id).toMatch(/id-check:\d+-\d+/);
      expect(segment.id).not.toMatch(/chunk/i);
    }
  });

  it("pointAtDistance / sliceGeometryByMeters stay within the polyline", () => {
    const geometry = lineByLon(0, 1000 / 111_320, 0, 10);
    const cumulative = buildCumulativeRoute(geometry)!;
    const mid = pointAtDistance(cumulative, cumulative.totalMeters / 2);
    expect(mid.lon).toBeGreaterThan(geometry[0]!.lon);
    expect(mid.lon).toBeLessThan(geometry.at(-1)!.lon);

    const slice = sliceGeometryByMeters(cumulative, 100, 400);
    expect(slice.length).toBeGreaterThanOrEqual(2);
    expect(haversineMeters(slice[0]!, slice.at(-1)!)).toBeGreaterThan(200);
  });
});
