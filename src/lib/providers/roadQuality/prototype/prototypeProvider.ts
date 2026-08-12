import sampleSegments from "../../../../../data/prototype/sample-segments.json";

import { aggregateRouteQuality } from "@/lib/quality/aggregateRouteQuality";
import { createPrototypeAssessment } from "@/lib/quality/assessments";
import { buildCumulativeRoute, pointAtDistance } from "@/lib/quality/geoDistance";
import { observationOverlapsMeters, validateObservation } from "@/lib/quality/observations";
import { fractionToMeters, segmentizeRoute } from "@/lib/quality/segmentizeRoute";
import type { RoadQualityProvider } from "@/lib/providers/roadQuality/types";
import {
  selectPrototypePattern,
  type PrototypeFixtureFile,
  type PrototypeFixturePattern,
} from "@/lib/providers/roadQuality/prototype/fixtureSchema";
import type {
  AnalyzeRouteInput,
  EvidenceSource,
  RoadQualityAssessment,
  RoadQualityObservation,
  RoadSegment,
  RouteQualityAnalysis,
} from "@/types/roadQuality";

const fixture = sampleSegments as PrototypeFixtureFile;

/**
 * PrototypeRoadQualityProvider (Phase 4)
 *
 * Flow:
 *   Route geometry → arc-length RoadSegment[]
 *                 → select deterministic prototype pattern (by routeId)
 *                 → prototype observations (meter ranges)
 *                 → prototype assessments (template overlap)
 *                 → RouteQualityAnalysis
 *
 * Synthetic / labelled data only — never live road conditions.
 * No MapLibre coupling. Journey scoring formula unchanged.
 */
export class PrototypeRoadQualityProvider implements RoadQualityProvider {
  readonly id = "prototype-json";
  readonly displayName = "Prototype JSON fixtures";
  readonly isPrototype = true;

  async analyzeRoute(input: AnalyzeRouteInput): Promise<RouteQualityAnalysis> {
    const pattern = selectPrototypePattern(fixture, input.routeId);
    const segments = this.segmentize(input);
    const observations = this.buildObservations(input, segments, pattern);
    const assessments = this.buildAssessments(input, segments, observations, pattern);

    const source: EvidenceSource = {
      kind: "prototype",
      label: `${fixture.label} · pattern ${pattern.id}`,
      asOf: fixture.freshness,
    };

    return aggregateRouteQuality({
      routeId: input.routeId,
      segments,
      assessments,
      observations,
      sources: [source],
      qualityModelVersion: fixture.qualityModelVersion,
      isPrototype: true,
      explanation: `Prototype / simulated road-quality data from JSON fixtures (pattern: ${pattern.id} — ${pattern.label}). Not real road-condition information.`,
      thresholds: fixture.bands,
      defaultConfidence: fixture.defaultConfidence,
      defaultFreshness: fixture.freshness,
    });
  }

  /**
   * Transform route geometry into RoadSegment[] using cumulative meters.
   */
  segmentize(input: AnalyzeRouteInput): RoadSegment[] {
    return segmentizeRoute(input.geometry, {
      routeId: input.routeId,
      targetLengthMeters: fixture.tessellationMeters,
    });
  }

  private buildObservations(
    input: AnalyzeRouteInput,
    segments: RoadSegment[],
    pattern: PrototypeFixturePattern,
  ): RoadQualityObservation[] {
    const totalMeters = resolveRouteLengthMeters(input, segments);
    const cumulative = buildCumulativeRoute(input.geometry);
    const observations: RoadQualityObservation[] = [];

    for (const template of pattern.observationTemplates) {
      const fromMeters = fractionToMeters(template.fractionFrom, totalMeters);
      const toMeters = fractionToMeters(template.fractionTo, totalMeters);

      const location =
        cumulative !== null
          ? (() => {
              const mid = pointAtDistance(cumulative, (fromMeters + toMeters) / 2);
              return { lat: mid.lat, lng: mid.lon };
            })()
          : undefined;

      const overlappingSegment = segments.find((segment) =>
        rangesOverlap(fromMeters, toMeters, segment.fromMeters, segment.toMeters),
      );

      const validated = validateObservation({
        id: `${input.routeId}:${pattern.id}:${template.id}`,
        kind: template.kind,
        severity: template.severity,
        summary: template.summary,
        location,
        fromMeters,
        toMeters,
        sourceKind: "prototype",
        sourceLabel: `${fixture.label} · ${pattern.label}`,
        observedAt: fixture.freshness,
        trust: template.trust ?? fixture.defaultTrust,
        isPrototype: true,
        segmentId: overlappingSegment?.id,
      });

      if (validated.ok) {
        observations.push(validated.observation);
      }
    }

    return observations;
  }

  private buildAssessments(
    input: AnalyzeRouteInput,
    segments: RoadSegment[],
    observations: RoadQualityObservation[],
    pattern: PrototypeFixturePattern,
  ): RoadQualityAssessment[] {
    const totalMeters = resolveRouteLengthMeters(input, segments);
    const templates = pattern.assessmentTemplates.map((template) => ({
      ...template,
      fromMeters: fractionToMeters(template.fractionFrom, totalMeters),
      toMeters: fractionToMeters(template.fractionTo, totalMeters),
    }));

    const source: EvidenceSource = {
      kind: "prototype",
      label: `${fixture.label} · pattern ${pattern.id}`,
      asOf: fixture.freshness,
    };

    return segments.map((segment) => {
      const template = pickBestOverlappingTemplate(segment, templates);

      const linkedObservations = observations.filter((observation) =>
        observationOverlapsMeters(observation, segment.fromMeters, segment.toMeters),
      );

      const observationIds = template
        ? [
            ...new Set([
              ...template.observationIds.map((id) => `${input.routeId}:${pattern.id}:${id}`),
              ...linkedObservations.map((observation) => observation.id),
            ]),
          ]
        : linkedObservations.map((observation) => observation.id);

      return createPrototypeAssessment({
        segmentId: segment.id,
        score: template?.score ?? null,
        band: template?.band,
        confidence: fixture.defaultConfidence,
        freshness: fixture.freshness,
        observationIds,
        sources: [source],
        qualityModelVersion: fixture.qualityModelVersion,
        thresholds: fixture.bands,
      });
    });
  }
}

function resolveRouteLengthMeters(input: AnalyzeRouteInput, segments: RoadSegment[]): number {
  if (segments.length > 0) {
    return segments[segments.length - 1]!.toMeters;
  }
  if (Number.isFinite(input.distanceMeters) && input.distanceMeters > 0) {
    return input.distanceMeters;
  }
  const cumulative = buildCumulativeRoute(input.geometry);
  return cumulative?.totalMeters ?? 0;
}

function pickBestOverlappingTemplate<T extends { fromMeters: number; toMeters: number }>(
  segment: RoadSegment,
  templates: T[],
): T | undefined {
  let best: T | undefined;
  let bestOverlap = 0;
  for (const template of templates) {
    const overlap = Math.max(
      0,
      Math.min(segment.toMeters, template.toMeters) -
        Math.max(segment.fromMeters, template.fromMeters),
    );
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      best = template;
    }
  }
  return best;
}

function rangesOverlap(aFrom: number, aTo: number, bFrom: number, bTo: number): boolean {
  return aFrom < bTo && bFrom < aTo;
}

export function createPrototypeRoadQualityProvider(): RoadQualityProvider {
  return new PrototypeRoadQualityProvider();
}
