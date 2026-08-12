import type {
  ObservationKind,
  ObservationSeverity,
  RoadQualityBand,
  RoadQualityBandThresholds,
} from "@/types/roadQuality";

/**
 * Shape of `data/prototype/sample-segments.json` (Phase 4).
 *
 * Templates use route-relative fractions; the provider converts them to meters
 * via the active route length. Never treat this file as live road conditions.
 *
 * Multiple `patterns` let different routes pick different deterministic demo
 * distributions without rewriting journey scoring.
 */

export type PrototypeObservationTemplate = {
  id: string;
  kind: ObservationKind;
  severity: ObservationSeverity;
  summary: string;
  /** Inclusive start as a fraction of route length [0, 1]. */
  fractionFrom: number;
  /** End as a fraction of route length [0, 1]. */
  fractionTo: number;
  trust?: number;
};

export type PrototypeAssessmentTemplate = {
  id: string;
  fractionFrom: number;
  fractionTo: number;
  score: number;
  band: Exclude<RoadQualityBand, "unknown">;
  /** Template observation ids that contribute to this range. */
  observationIds: string[];
};

/** One deterministic prototype scenario applied along a route via fractions. */
export type PrototypeFixturePattern = {
  id: string;
  /** Short label for disclosure / debugging (still prototype / simulated). */
  label: string;
  observationTemplates: PrototypeObservationTemplate[];
  assessmentTemplates: PrototypeAssessmentTemplate[];
};

export type PrototypeFixtureFile = {
  isPrototype: true;
  label: string;
  qualityModelVersion: string;
  defaultConfidence: number;
  defaultTrust: number;
  freshness: string;
  /** Tessellation parameter for segmentizeRoute — not an identity key. */
  tessellationMeters: number;
  bands: RoadQualityBandThresholds;
  /**
   * Deterministic demo scenarios. Provider selects one per routeId.
   * Legacy single-template files may omit this and use top-level templates.
   */
  patterns?: PrototypeFixturePattern[];
  /** Legacy single-pattern fields (used when `patterns` is absent). */
  observationTemplates?: PrototypeObservationTemplate[];
  assessmentTemplates?: PrototypeAssessmentTemplate[];
};

/**
 * Stable non-cryptographic hash for deterministic pattern selection.
 * Uses routeId only — not coordinates — so selection is identity-based, not geo-scoring.
 */
export function stableRoutePatternIndex(routeId: string, patternCount: number): number {
  if (patternCount <= 0) {
    return 0;
  }
  let hash = 2166136261;
  for (let i = 0; i < routeId.length; i += 1) {
    hash ^= routeId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % patternCount;
}

export function resolvePrototypePatterns(fixture: PrototypeFixtureFile): PrototypeFixturePattern[] {
  if (fixture.patterns && fixture.patterns.length > 0) {
    return fixture.patterns;
  }
  return [
    {
      id: "legacy-default",
      label: "Legacy single fixture pattern",
      observationTemplates: fixture.observationTemplates ?? [],
      assessmentTemplates: fixture.assessmentTemplates ?? [],
    },
  ];
}

export function selectPrototypePattern(
  fixture: PrototypeFixtureFile,
  routeId: string,
): PrototypeFixturePattern {
  const patterns = resolvePrototypePatterns(fixture);
  const index = stableRoutePatternIndex(routeId, patterns.length);
  return patterns[index]!;
}
