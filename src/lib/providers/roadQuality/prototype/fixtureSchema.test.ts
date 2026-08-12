import { describe, expect, it } from "vitest";

import {
  resolvePrototypePatterns,
  selectPrototypePattern,
  stableRoutePatternIndex,
  type PrototypeFixtureFile,
} from "@/lib/providers/roadQuality/prototype/fixtureSchema";
import sampleSegments from "../../../../../data/prototype/sample-segments.json";

describe("prototype fixture pattern selection", () => {
  const fixture = sampleSegments as PrototypeFixtureFile;

  it("exposes multiple deterministic prototype patterns", () => {
    const patterns = resolvePrototypePatterns(fixture);
    expect(patterns.length).toBeGreaterThan(1);
    expect(patterns.every((pattern) => pattern.assessmentTemplates.length > 0)).toBe(true);
  });

  it("selects the same pattern for the same routeId", () => {
    const a = selectPrototypePattern(fixture, "osrm:bokaro-ranchi");
    const b = selectPrototypePattern(fixture, "osrm:bokaro-ranchi");
    expect(a.id).toBe(b.id);
  });

  it("can select different patterns for different routeIds", () => {
    const patterns = resolvePrototypePatterns(fixture);
    const ids = [
      "osrm:bokaro-ranchi",
      "osrm:bhubaneswar-bokaro",
      "osrm:local-short-trip",
      "osrm:delhi-corridor",
      "osrm:ranchi-jamshedpur",
      "osrm:patna-gaya",
    ];
    const selected = new Set(ids.map((id) => selectPrototypePattern(fixture, id).id));
    expect(selected.size).toBeGreaterThan(1);
    expect(selected.size).toBeLessThanOrEqual(patterns.length);
  });

  it("hashes routeIds stably into pattern indices", () => {
    const count = resolvePrototypePatterns(fixture).length;
    expect(stableRoutePatternIndex("same-id", count)).toBe(
      stableRoutePatternIndex("same-id", count),
    );
    expect(stableRoutePatternIndex("same-id", count)).toBeGreaterThanOrEqual(0);
    expect(stableRoutePatternIndex("same-id", count)).toBeLessThan(count);
  });
});
