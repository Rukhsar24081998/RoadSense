import { describe, expect, it } from "vitest";

import {
  mapNominatimBoundingBox,
  mapNominatimResult,
  mapNominatimResults,
} from "@/lib/providers/navigation/nominatim/mapNominatimResult";
import type { NominatimSearchResult } from "@/lib/providers/navigation/nominatim/types";

const bokaroFixture: NominatimSearchResult = {
  place_id: 123,
  osm_type: "relation",
  osm_id: 999,
  lat: "23.6692956",
  lon: "86.151112",
  name: "Bokaro Steel City",
  display_name: "Bokaro Steel City, Bokaro, Jharkhand, India",
  address: {
    city: "Bokaro Steel City",
    state: "Jharkhand",
    country: "India",
  },
  boundingbox: ["23.5", "23.8", "86.0", "86.3"],
};

describe("mapNominatimResult", () => {
  it("maps a Nominatim payload into Place", () => {
    const place = mapNominatimResult(bokaroFixture);
    expect(place).toMatchObject({
      id: "nominatim:relation:999",
      label: "Bokaro Steel City",
      context: "Jharkhand, India",
      country: "India",
      region: "Jharkhand",
      source: "nominatim",
      coordinates: { lat: 23.6692956, lng: 86.151112 },
      bbox: [86.0, 23.5, 86.3, 23.8],
    });
  });

  it("returns null for invalid coordinates", () => {
    expect(
      mapNominatimResult({
        ...bokaroFixture,
        lat: "bad",
        lon: "bad",
      }),
    ).toBeNull();
  });

  it("filters invalid rows from a list", () => {
    const places = mapNominatimResults([
      bokaroFixture,
      { ...bokaroFixture, place_id: 2, lat: "x", lon: "y" },
    ]);
    expect(places).toHaveLength(1);
  });

  it("includes locality in context when it differs from the primary label", () => {
    const place = mapNominatimResult({
      ...bokaroFixture,
      place_id: 55,
      name: "City Centre",
      display_name: "City Centre, Bokaro Steel City, Jharkhand, India",
      address: {
        city: "Bokaro Steel City",
        state: "Jharkhand",
        country: "India",
      },
    });
    expect(place?.label).toBe("City Centre");
    expect(place?.context).toBe("Bokaro Steel City, Jharkhand, India");
  });

  it("maps bounding boxes from Nominatim order", () => {
    expect(mapNominatimBoundingBox(["1", "2", "3", "4"])).toEqual([3, 1, 4, 2]);
    expect(mapNominatimBoundingBox(undefined)).toBeUndefined();
  });
});
