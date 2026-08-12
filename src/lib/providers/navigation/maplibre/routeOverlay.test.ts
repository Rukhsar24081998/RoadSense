import { describe, expect, it } from "vitest";

import {
  emptyRouteCollection,
  lineFeatureCollection,
} from "@/lib/providers/navigation/maplibre/routeOverlay";
import type { RouteSummary } from "@/types/route";

const sampleRoute: RouteSummary = {
  id: "osrm:a:b:1:1:0",
  distanceMeters: 1000,
  durationSeconds: 120,
  geometry: [
    { lon: 85.82, lat: 20.29 },
    { lon: 85.9, lat: 20.4 },
    { lon: 86.15, lat: 23.66 },
  ],
  origin: {
    id: "a",
    label: "A",
    coordinates: { lat: 20.29, lng: 85.82 },
    source: "nominatim",
  },
  destination: {
    id: "b",
    label: "B",
    coordinates: { lat: 23.66, lng: 86.15 },
    source: "nominatim",
  },
  source: "osrm",
};

describe("lineFeatureCollection", () => {
  it("returns an empty FeatureCollection for missing/short geometry", () => {
    expect(lineFeatureCollection(null)).toEqual(emptyRouteCollection());
    expect(
      lineFeatureCollection({
        ...sampleRoute,
        geometry: [{ lon: 1, lat: 2 }],
      }),
    ).toEqual(emptyRouteCollection());
  });

  it("maps LonLat geometry to GeoJSON [longitude, latitude] order", () => {
    const collection = lineFeatureCollection(sampleRoute);
    expect(collection.type).toBe("FeatureCollection");
    expect(collection.features).toHaveLength(1);
    const feature = collection.features[0]!;
    expect(feature.geometry.type).toBe("LineString");
    expect(feature.geometry.coordinates).toEqual([
      [85.82, 20.29],
      [85.9, 20.4],
      [86.15, 23.66],
    ]);
    // Explicitly guard against lat/lon swap.
    expect(feature.geometry.coordinates[0]![0]).toBeCloseTo(85.82);
    expect(feature.geometry.coordinates[0]![1]).toBeCloseTo(20.29);
  });
});
