import { describe, expect, it } from "vitest";

import {
  parseCoordinate,
  parseLatLng,
} from "@/lib/providers/navigation/nominatim/parseCoordinates";

describe("parseCoordinates", () => {
  it("parses valid numeric strings", () => {
    expect(parseCoordinate("23.6693")).toBeCloseTo(23.6693);
    expect(parseLatLng("23.6693", "86.1511")).toEqual({
      lat: 23.6693,
      lng: 86.1511,
    });
  });

  it("rejects invalid or out-of-range values", () => {
    expect(parseCoordinate("not-a-number")).toBeNull();
    expect(parseLatLng("91", "0")).toBeNull();
    expect(parseLatLng("0", "181")).toBeNull();
  });
});
