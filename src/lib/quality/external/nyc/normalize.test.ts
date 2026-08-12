import { describe, expect, it } from "vitest";

import {
  mapPavementRatingToSeverity,
  normalizeNycPavementRecord,
} from "@/lib/quality/external/nyc/normalizePavementRating";
import { normalizeNyc311Record } from "@/lib/quality/external/nyc/normalize311Pothole";

describe("normalizeNycPavementRecord", () => {
  const valid = {
    oftcode: "110810134530134550",
    boroughname: "Manhattan",
    onstreetna: "8 AVENUE",
    fromstreet: "WEST 38 STREET",
    tostreetna: "WEST 39 STREET",
    systemrating: 5.21,
    inspection: "2026-04-16T00:00:00.000",
    lines: [
      [
        [-73.9916327, 40.7547068],
        [-73.9911774, 40.7553298],
      ],
    ],
  };

  it("normalizes a valid Fair rating into dataset evidence", () => {
    const result = normalizeNycPavementRecord(valid);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.observation.sourceKind).toBe("dataset");
    expect(result.observation.isPrototype).toBe(false);
    expect(result.observation.kind).toBe("rough_surface");
    expect(result.observation.severity).toBe("medium");
    expect(result.observation.sourceLabel).toContain("NYC DOT");
    expect(result.observation.summary).toContain("originalRating=5.21");
    expect(result.observation.summary).toContain("6yyb-pb25");
    expect(result.observation.id).toContain("nyc-pavement:");
    expect(result.observation.observedAt.startsWith("2026-04-16")).toBe(true);
    expect(result.observation.trust).toBeGreaterThan(0.5);
  });

  it("maps Poor ratings to high severity", () => {
    expect(mapPavementRatingToSeverity(2.5)?.severity).toBe("high");
    expect(mapPavementRatingToSeverity(2.5)?.bandLabel).toBe("Poor");
  });

  it("rejects Good ratings (>= 8)", () => {
    const result = normalizeNycPavementRecord({ ...valid, systemrating: 8.5 });
    expect(result.ok).toBe(false);
  });

  it("rejects invalid rating", () => {
    expect(normalizeNycPavementRecord({ ...valid, systemrating: 0 }).ok).toBe(false);
    expect(normalizeNycPavementRecord({ ...valid, systemrating: Number.NaN }).ok).toBe(false);
  });

  it("rejects missing coordinates", () => {
    expect(normalizeNycPavementRecord({ ...valid, lines: [] }).ok).toBe(false);
    expect(normalizeNycPavementRecord({ ...valid, lines: undefined }).ok).toBe(false);
  });

  it("rejects missing inspection date", () => {
    expect(normalizeNycPavementRecord({ ...valid, inspection: "" }).ok).toBe(false);
    expect(normalizeNycPavementRecord({ ...valid, inspection: "not-a-date" }).ok).toBe(false);
  });
});

describe("normalizeNyc311Record", () => {
  const valid = {
    unique_key: "69990215",
    created_date: "2026-08-07T17:23:37.000",
    complaint_type: "Street Condition",
    descriptor: "Pothole",
    status: "Open",
    borough: "MANHATTAN",
    latitude: 40.7471458,
    longitude: -74.0008481,
  };

  it("normalizes a valid report with lower trust", () => {
    const result = normalizeNyc311Record(valid);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.observation.sourceKind).toBe("dataset");
    expect(result.observation.isPrototype).toBe(false);
    expect(result.observation.kind).toBe("other");
    expect(result.observation.summary.toLowerCase()).toContain("reported road-condition");
    expect(result.observation.summary.toLowerCase()).not.toContain("confirmed pothole");
    expect(result.observation.trust).toBeLessThan(0.55);
    expect(result.observation.observedAt.startsWith("2026-08-07")).toBe(true);
    expect(result.observation.id).toBe("nyc-311:69990215");
  });

  it("rejects missing coordinates", () => {
    expect(normalizeNyc311Record({ ...valid, latitude: undefined }).ok).toBe(false);
  });

  it("rejects invalid category", () => {
    expect(
      normalizeNyc311Record({ ...valid, complaint_type: "Noise", descriptor: "Loud Music" }).ok,
    ).toBe(false);
  });

  it("rejects closed reports", () => {
    expect(normalizeNyc311Record({ ...valid, status: "Closed" }).ok).toBe(false);
  });

  it("handles created_date", () => {
    const result = normalizeNyc311Record(valid);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Date.parse(result.observation.observedAt)).toBe(Date.parse(`${valid.created_date}Z`));
  });
});
