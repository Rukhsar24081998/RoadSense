import { describe, expect, it } from "vitest";

import { tripValidationMessage, validateTripEndpoints } from "@/lib/routing/validateTrip";
import type { Place } from "@/types/place";

const bokaro: Place = {
  id: "nominatim:bokaro",
  label: "Bokaro",
  coordinates: { lat: 23.67, lng: 86.15 },
  source: "nominatim",
};

const ranchi: Place = {
  id: "nominatim:ranchi",
  label: "Ranchi",
  coordinates: { lat: 23.37, lng: 85.33 },
  source: "nominatim",
};

describe("validateTripEndpoints", () => {
  it("requires origin and destination", () => {
    expect(validateTripEndpoints(null, ranchi)).toEqual({
      ok: false,
      reason: "missing_origin",
    });
    expect(validateTripEndpoints(bokaro, null)).toEqual({
      ok: false,
      reason: "missing_destination",
    });
  });

  it("rejects the same place", () => {
    expect(validateTripEndpoints(bokaro, bokaro).ok).toBe(false);
    expect(
      validateTripEndpoints(bokaro, {
        ...ranchi,
        id: "other",
        coordinates: { ...bokaro.coordinates },
      }),
    ).toEqual({ ok: false, reason: "same_place" });
  });

  it("accepts distinct places", () => {
    expect(validateTripEndpoints(bokaro, ranchi)).toEqual({ ok: true });
  });

  it("maps validation reasons to messages", () => {
    expect(tripValidationMessage("missing_origin")).toMatch(/origin/i);
    expect(tripValidationMessage("same_place")).toMatch(/different/i);
  });
});
