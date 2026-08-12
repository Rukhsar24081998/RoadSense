import { describe, expect, it } from "vitest";

import {
  mapOsrmGeometry,
  mapOsrmRoute,
  mapOsrmRoutes,
  OsrmNoRouteError,
  OsrmProviderError,
} from "@/lib/providers/navigation/osrm/mapOsrmRoute";
import type { Place } from "@/types/place";

const origin: Place = {
  id: "origin",
  label: "Origin",
  coordinates: { lat: 23.67, lng: 86.15 },
  source: "nominatim",
};

const destination: Place = {
  id: "destination",
  label: "Destination",
  coordinates: { lat: 23.37, lng: 85.33 },
  source: "nominatim",
};

describe("mapOsrmGeometry", () => {
  it("maps GeoJSON coordinates into LonLat points", () => {
    expect(
      mapOsrmGeometry([
        [86.15, 23.67],
        [85.33, 23.37],
      ]),
    ).toEqual([
      { lon: 86.15, lat: 23.67 },
      { lon: 85.33, lat: 23.37 },
    ]);
  });

  it("rejects incomplete geometry", () => {
    expect(mapOsrmGeometry([[1, 2]])).toEqual([]);
    expect(mapOsrmGeometry(undefined)).toEqual([]);
  });
});

describe("mapOsrmRoute", () => {
  it("maps a successful OSRM payload", () => {
    const route = mapOsrmRoute({
      origin,
      destination,
      response: {
        code: "Ok",
        routes: [
          {
            distance: 12345.6,
            duration: 1800,
            geometry: {
              type: "LineString",
              coordinates: [
                [86.15, 23.67],
                [85.8, 23.5],
                [85.33, 23.37],
              ],
            },
          },
        ],
      },
    });

    expect(route.source).toBe("osrm");
    expect(route.distanceMeters).toBeCloseTo(12345.6);
    expect(route.durationSeconds).toBe(1800);
    expect(route.geometry).toHaveLength(3);
    expect(route.origin).toBe(origin);
    expect(route.destination).toBe(destination);
    expect(route.id).toContain(":0");
    expect(route.steps).toBeUndefined();
  });

  it("maps OSRM legs steps into route-specific NavigationStep data", () => {
    const route = mapOsrmRoute({
      origin,
      destination,
      response: {
        code: "Ok",
        routes: [
          {
            distance: 500,
            duration: 60,
            geometry: {
              type: "LineString",
              coordinates: [
                [86.15, 23.67],
                [86.16, 23.68],
              ],
            },
            legs: [
              {
                steps: [
                  {
                    distance: 200,
                    duration: 20,
                    name: "Main St",
                    maneuver: {
                      type: "depart",
                      modifier: "right",
                      location: [86.15, 23.67],
                    },
                  },
                  {
                    distance: 300,
                    duration: 40,
                    name: "Stadium Road",
                    maneuver: {
                      type: "turn",
                      modifier: "left",
                      location: [86.155, 23.675],
                    },
                  },
                  {
                    distance: 0,
                    duration: 0,
                    name: "",
                    maneuver: {
                      type: "arrive",
                      location: [86.16, 23.68],
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    });

    expect(route.steps).toHaveLength(3);
    expect(route.steps![0]!.maneuverType).toBe("depart");
    expect(route.steps![1]!.maneuverType).toBe("turn");
    expect(route.steps![1]!.maneuverModifier).toBe("left");
    expect(route.steps![1]!.roadName).toBe("Stadium Road");
    expect(route.steps![1]!.location).toEqual({ lon: 86.155, lat: 23.675 });
    expect(route.steps![2]!.maneuverType).toBe("arrive");
  });

  it("keeps alternative route steps attached to each route", () => {
    const routes = mapOsrmRoutes({
      origin,
      destination,
      response: {
        code: "Ok",
        routes: [
          {
            distance: 1000,
            duration: 120,
            geometry: {
              type: "LineString",
              coordinates: [
                [86.15, 23.67],
                [85.33, 23.37],
              ],
            },
            legs: [
              {
                steps: [
                  {
                    distance: 1000,
                    duration: 120,
                    name: "Fast Way",
                    maneuver: { type: "depart", location: [86.15, 23.67] },
                  },
                  {
                    distance: 0,
                    duration: 0,
                    name: "",
                    maneuver: { type: "arrive", location: [85.33, 23.37] },
                  },
                ],
              },
            ],
          },
          {
            distance: 1200,
            duration: 200,
            geometry: {
              type: "LineString",
              coordinates: [
                [86.15, 23.67],
                [85.8, 23.5],
                [85.33, 23.37],
              ],
            },
            legs: [
              {
                steps: [
                  {
                    distance: 1200,
                    duration: 200,
                    name: "Scenic Way",
                    maneuver: { type: "depart", location: [86.15, 23.67] },
                  },
                  {
                    distance: 0,
                    duration: 0,
                    name: "",
                    maneuver: { type: "arrive", location: [85.33, 23.37] },
                  },
                ],
              },
            ],
          },
        ],
      },
    });

    expect(routes).toHaveLength(2);
    expect(routes[0]!.steps![0]!.roadName).toBe("Fast Way");
    expect(routes[1]!.steps![0]!.roadName).toBe("Scenic Way");
    expect(routes[0]!.steps).not.toBe(routes[1]!.steps);
  });

  it("throws NoRoute for empty routes", () => {
    expect(() =>
      mapOsrmRoute({
        origin,
        destination,
        response: { code: "NoRoute", routes: [] },
      }),
    ).toThrow(OsrmNoRouteError);
  });

  it("throws provider errors for unexpected codes", () => {
    expect(() =>
      mapOsrmRoute({
        origin,
        destination,
        response: { code: "InvalidUrl", message: "bad request" },
      }),
    ).toThrow(OsrmProviderError);
  });

  it("throws when geometry is incomplete", () => {
    expect(() =>
      mapOsrmRoute({
        origin,
        destination,
        response: {
          code: "Ok",
          routes: [
            {
              distance: 10,
              duration: 10,
              geometry: { type: "LineString", coordinates: [[1, 2]] },
            },
          ],
        },
      }),
    ).toThrow(/incomplete route geometry/i);
  });
});

describe("mapOsrmRoutes", () => {
  it("maps multiple routes sorted by duration with unique ids", () => {
    const routes = mapOsrmRoutes({
      origin,
      destination,
      response: {
        code: "Ok",
        routes: [
          {
            distance: 12000,
            duration: 2000,
            geometry: {
              type: "LineString",
              coordinates: [
                [86.15, 23.67],
                [85.5, 23.5],
                [85.33, 23.37],
              ],
            },
          },
          {
            distance: 10000,
            duration: 1500,
            geometry: {
              type: "LineString",
              coordinates: [
                [86.15, 23.67],
                [85.9, 23.4],
                [85.33, 23.37],
              ],
            },
          },
        ],
      },
    });

    expect(routes).toHaveLength(2);
    expect(routes[0]!.durationSeconds).toBe(1500);
    expect(routes[1]!.durationSeconds).toBe(2000);
    expect(routes[0]!.id).not.toBe(routes[1]!.id);
    expect(routes[0]!.distanceMeters).toBe(10000);
    expect(routes[0]!.geometry.length).toBeGreaterThanOrEqual(2);
  });

  it("skips malformed alternatives when another route is valid", () => {
    const routes = mapOsrmRoutes({
      origin,
      destination,
      response: {
        code: "Ok",
        routes: [
          {
            distance: 10000,
            duration: 1500,
            geometry: {
              type: "LineString",
              coordinates: [
                [86.15, 23.67],
                [85.33, 23.37],
              ],
            },
          },
          {
            distance: 11000,
            duration: 1600,
            geometry: { type: "LineString", coordinates: [[1, 2]] },
          },
        ],
      },
    });

    expect(routes).toHaveLength(1);
    expect(routes[0]!.durationSeconds).toBe(1500);
  });

  it("handles a single returned route", () => {
    const routes = mapOsrmRoutes({
      origin,
      destination,
      response: {
        code: "Ok",
        routes: [
          {
            distance: 5000,
            duration: 600,
            geometry: {
              type: "LineString",
              coordinates: [
                [1, 2],
                [3, 4],
              ],
            },
          },
        ],
      },
    });
    expect(routes).toHaveLength(1);
  });
});
