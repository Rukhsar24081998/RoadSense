import { describe, expect, it } from "vitest";

import {
  bandForScore,
  createPrototypeAssessment,
  validateAssessment,
} from "@/lib/quality/assessments";

const source = {
  kind: "prototype" as const,
  label: "Prototype fixtures",
  asOf: "2026-08-09T00:00:00.000Z",
};

describe("assessments", () => {
  it("validates score range 0–100", () => {
    expect(
      validateAssessment({
        segmentId: "r:0-100",
        score: 50,
        confidence: 0.2,
        freshness: source.asOf,
        observationIds: [],
        sources: [source],
        qualityModelVersion: "0.2.0-prototype",
        method: "prototype_template",
      }).ok,
    ).toBe(true);

    expect(
      validateAssessment({
        segmentId: "r:0-100",
        score: 150,
        confidence: 0.2,
        freshness: source.asOf,
        observationIds: [],
        sources: [source],
        qualityModelVersion: "0.2.0-prototype",
        method: "prototype_template",
      }).ok,
    ).toBe(false);
  });

  it("maps bands from score and allows null unknown", () => {
    expect(bandForScore(82)).toBe("good");
    expect(bandForScore(55)).toBe("moderate");
    expect(bandForScore(28)).toBe("poor");
    expect(bandForScore(null)).toBe("unknown");

    const unknown = createPrototypeAssessment({
      segmentId: "r:0-100",
      score: null,
      confidence: 0.2,
      freshness: source.asOf,
      observationIds: [],
      sources: [source],
      qualityModelVersion: "0.2.0-prototype",
    });
    expect(unknown.band).toBe("unknown");
    expect(unknown.method).toBe("unknown");
    expect(unknown.score).toBeNull();
  });

  it("links observation ids and preserves confidence/freshness", () => {
    const assessment = createPrototypeAssessment({
      segmentId: "r:100-200",
      score: 55,
      confidence: 0.2,
      freshness: source.asOf,
      observationIds: ["obs-a", "obs-b"],
      sources: [source],
      qualityModelVersion: "0.2.0-prototype",
    });
    expect(assessment.observationIds).toEqual(["obs-a", "obs-b"]);
    expect(assessment.confidence).toBe(0.2);
    expect(assessment.freshness).toBe(source.asOf);
    expect(assessment.band).toBe("moderate");
    expect(assessment.method).toBe("prototype_template");
  });
});
