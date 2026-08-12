import { describe, expect, it, vi } from "vitest";

import { OsrmNoRouteError, OsrmRoutingProvider } from "@/lib/providers/navigation/osrm";
import type { Place } from "@/types/place";

const origin: Place = {
  id: "origin",
  label: "Bokaro",
  coordinates: { lat: 23.67, lng: 86.15 },
  source: "nominatim",
};

const destination: Place = {
  id: "destination",
  label: "Ranchi",
  coordinates: { lat: 23.37, lng: 85.33 },
  source: "nominatim",
};

describe("OsrmRoutingProvider", () => {
  it("maps successful responses and sends a User-Agent", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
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
          },
        ],
      }),
    });

    const provider = new OsrmRoutingProvider({
      baseUrl: "https://osrm.example",
      userAgent: "RoadSense-Test/0.1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    const route = await provider.getRouteForPlaces({
      request: { origin: origin.coordinates, destination: destination.coordinates },
      origin,
      destination,
    });

    expect(route.distanceMeters).toBe(1000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    expect((init.headers as Record<string, string>)["User-Agent"]).toBe("RoadSense-Test/0.1");
    expect(url.searchParams.get("steps")).toBe("true");
    expect(url.searchParams.get("overview")).toBe("full");
    expect(url.searchParams.get("geometries")).toBe("geojson");
  });

  it("requests alternatives=2 when alternatives are enabled", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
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
          },
        ],
      }),
    });

    const provider = new OsrmRoutingProvider({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    const result = await provider.getRoutesForPlaces({
      request: {
        origin: origin.coordinates,
        destination: destination.coordinates,
        alternatives: true,
      },
      origin,
      destination,
    });

    expect(result.routes.length).toBe(2);
    const [url] = fetchImpl.mock.calls[0] as [URL];
    expect(url.searchParams.get("alternatives")).toBe("2");
  });

  it("returns a single route without treating missing alternatives as an error", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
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
          },
        ],
      }),
    });

    const provider = new OsrmRoutingProvider({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    const result = await provider.getRoutesForPlaces({
      request: {
        origin: origin.coordinates,
        destination: destination.coordinates,
        alternatives: true,
      },
      origin,
      destination,
    });

    expect(result.routes).toHaveLength(1);
  });

  it("caches identical route requests", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        code: "Ok",
        routes: [
          {
            distance: 1000,
            duration: 120,
            geometry: {
              type: "LineString",
              coordinates: [
                [1, 2],
                [3, 4],
              ],
            },
          },
        ],
      }),
    });

    const provider = new OsrmRoutingProvider({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
      cacheTtlMs: 60_000,
    });

    const lookup = {
      request: { origin: origin.coordinates, destination: destination.coordinates },
      origin,
      destination,
    };

    await provider.getRouteForPlaces(lookup);
    await provider.getRouteForPlaces(lookup);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("surfaces no-route responses", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ code: "NoRoute", routes: [] }),
    });

    const provider = new OsrmRoutingProvider({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    await expect(
      provider.getRouteForPlaces({
        request: { origin: origin.coordinates, destination: destination.coordinates },
        origin,
        destination,
      }),
    ).rejects.toBeInstanceOf(OsrmNoRouteError);
  });
});
