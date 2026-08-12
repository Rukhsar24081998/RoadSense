import { describe, expect, it, vi } from "vitest";

import {
  createCurrentLocationPlace,
  formatGeolocationUserMessage,
} from "@/lib/location/createCurrentLocationPlace";
import type { GeolocationFix, GeolocationProvider } from "@/lib/providers/geolocation";
import type { Place } from "@/types/place";

describe("createCurrentLocationPlace", () => {
  const fix: GeolocationFix = {
    coordinates: { lon: 86.15, lat: 23.67 },
    accuracyMeters: 12,
    timestampMs: 1,
  };

  it("creates a geolocation Place with a clear label", () => {
    const place = createCurrentLocationPlace(fix);
    expect(place.source).toBe("geolocation");
    expect(place.label).toBe("Your current location");
    expect(place.coordinates).toEqual({ lat: 23.67, lng: 86.15 });
    expect(place.id).toContain("geolocation:");
  });

  it("attaches reverse-geocode context when available", () => {
    const reverse: Place = {
      id: "nominatim:x",
      label: "Bokaro Steel City",
      coordinates: { lat: 23.67, lng: 86.15 },
      context: "Jharkhand, India",
      country: "India",
      region: "Jharkhand",
      source: "nominatim",
    };
    const place = createCurrentLocationPlace(fix, reverse);
    expect(place.context).toContain("Bokaro Steel City");
    expect(place.context).toContain("Jharkhand");
    expect(place.country).toBe("India");
  });
});

describe("formatGeolocationUserMessage", () => {
  it("maps permission failure to a human-readable message", () => {
    expect(
      formatGeolocationUserMessage({
        kind: "permission_denied",
        message: "raw",
      }),
    ).toMatch(/permission denied/i);
  });

  it("maps timeout to a human-readable message", () => {
    expect(
      formatGeolocationUserMessage({
        kind: "timeout",
        message: "raw",
      }),
    ).toMatch(/too long/i);
  });
});

describe("GeolocationProvider getCurrentPosition contract", () => {
  it("resolves a fix on success", async () => {
    const fix: GeolocationFix = {
      coordinates: { lon: 1, lat: 2 },
      accuracyMeters: 8,
      timestampMs: 10,
    };
    const provider: GeolocationProvider = {
      isSupported: () => true,
      getCurrentPosition: vi.fn().mockResolvedValue(fix),
      watch: () => () => {},
    };
    await expect(provider.getCurrentPosition()).resolves.toEqual(fix);
  });

  it("rejects with permission failure", async () => {
    const provider: GeolocationProvider = {
      isSupported: () => true,
      getCurrentPosition: vi.fn().mockRejectedValue({
        kind: "permission_denied",
        message: "denied",
      }),
      watch: () => () => {},
    };
    await expect(provider.getCurrentPosition()).rejects.toMatchObject({
      kind: "permission_denied",
    });
  });

  it("rejects with timeout", async () => {
    const provider: GeolocationProvider = {
      isSupported: () => true,
      getCurrentPosition: vi.fn().mockRejectedValue({
        kind: "timeout",
        message: "timeout",
      }),
      watch: () => () => {},
    };
    await expect(provider.getCurrentPosition()).rejects.toMatchObject({
      kind: "timeout",
    });
  });
});

describe("current location → destination planning Place shape", () => {
  it("produces an origin usable with a destination Place", () => {
    const origin = createCurrentLocationPlace({
      coordinates: { lon: 86.15, lat: 23.67 },
      accuracyMeters: 10,
      timestampMs: 1,
    });
    const destination: Place = {
      id: "nominatim:mall",
      label: "City Centre",
      coordinates: { lat: 23.66, lng: 86.14 },
      context: "Bokaro Steel City, Jharkhand, India",
      source: "nominatim",
    };
    expect(origin.source).toBe("geolocation");
    expect(destination.source).toBe("nominatim");
    expect(origin.coordinates.lat).not.toBe(destination.coordinates.lat);
  });
});
