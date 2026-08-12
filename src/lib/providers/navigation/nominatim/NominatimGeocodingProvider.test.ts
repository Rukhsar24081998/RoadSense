import { describe, expect, it, vi } from "vitest";

import { NominatimGeocodingProvider } from "@/lib/providers/navigation/nominatim/NominatimGeocodingProvider";

describe("NominatimGeocodingProvider", () => {
  it("returns empty results for short queries without calling fetch", async () => {
    const fetchImpl = vi.fn();
    const provider = new NominatimGeocodingProvider({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    await expect(provider.searchPlaces("a")).resolves.toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps successful search responses and sends a User-Agent", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          place_id: 1,
          osm_type: "node",
          osm_id: 10,
          lat: "40.7128",
          lon: "-74.0060",
          name: "New York",
          display_name: "New York, United States",
          address: { city: "New York", country: "United States" },
        },
      ],
    });

    const provider = new NominatimGeocodingProvider({
      baseUrl: "https://nominatim.example",
      userAgent: "RoadSense-Test/0.1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
      cacheTtlMs: 60_000,
    });

    const places = await provider.searchPlaces("New York");
    expect(places).toHaveLength(1);
    expect(places[0]?.label).toBe("New York");
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const [, init] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    expect((init.headers as Record<string, string>)["User-Agent"]).toBe("RoadSense-Test/0.1");
  });

  it("serves cached results for repeated identical queries", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          place_id: 1,
          lat: "0",
          lon: "0",
          display_name: "Null Island",
          name: "Null Island",
        },
      ],
    });

    const provider = new NominatimGeocodingProvider({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
      cacheTtlMs: 60_000,
    });

    await provider.searchPlaces("Null Island");
    await provider.searchPlaces("Null Island");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("surfaces provider HTTP errors", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({}),
    });

    const provider = new NominatimGeocodingProvider({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    await expect(provider.searchPlaces("Paris")).rejects.toThrow(/503/);
  });
});
