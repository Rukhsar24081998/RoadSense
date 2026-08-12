import { describe, expect, it } from "vitest";

import { observationOverlapsMeters, validateObservation } from "@/lib/quality/observations";

describe("validateObservation", () => {
  const base = {
    id: "obs-1",
    kind: "rough_surface" as const,
    severity: "medium" as const,
    summary: "Simulated roughness (prototype)",
    sourceKind: "prototype" as const,
    sourceLabel: "Prototype fixtures",
    observedAt: "2026-08-09T00:00:00.000Z",
    trust: 0.2,
    isPrototype: true,
  };

  it("accepts a valid observation with meter range", () => {
    const result = validateObservation({
      ...base,
      fromMeters: 100,
      toMeters: 250,
      location: { lat: 1, lng: 2 },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.observation.fromMeters).toBe(100);
      expect(result.observation.toMeters).toBe(250);
      expect(result.observation.isPrototype).toBe(true);
      expect(result.observation.sourceKind).toBe("prototype");
      expect(result.observation.observedAt).toBe(base.observedAt);
    }
  });

  it("accepts observations without optional meter ranges", () => {
    const result = validateObservation(base);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.observation.fromMeters).toBeUndefined();
      expect(result.observation.toMeters).toBeUndefined();
    }
  });

  it("rejects invalid meter ranges", () => {
    expect(validateObservation({ ...base, fromMeters: 200, toMeters: 100 }).ok).toBe(false);
    expect(validateObservation({ ...base, fromMeters: -1, toMeters: 10 }).ok).toBe(false);
    expect(validateObservation({ ...base, fromMeters: 10 }).ok).toBe(false);
  });

  it("rejects bad trust / timestamps / empty fields", () => {
    expect(validateObservation({ ...base, trust: 1.5 }).ok).toBe(false);
    expect(validateObservation({ ...base, observedAt: "not-a-date" }).ok).toBe(false);
    expect(validateObservation({ ...base, id: "  " }).ok).toBe(false);
    expect(validateObservation({ ...base, summary: "" }).ok).toBe(false);
  });

  it("checks linear-reference overlap", () => {
    const result = validateObservation({
      ...base,
      fromMeters: 100,
      toMeters: 200,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(observationOverlapsMeters(result.observation, 150, 180)).toBe(true);
    expect(observationOverlapsMeters(result.observation, 200, 300)).toBe(false);
    expect(
      observationOverlapsMeters(
        { ...result.observation, fromMeters: undefined, toMeters: undefined },
        0,
        100,
      ),
    ).toBe(false);
  });
});
