import { aggregateRouteQuality } from "@/lib/quality/aggregateRouteQuality";
import {
  createNycDatasetFusionConfig,
  NYC_COVERAGE_NOTE,
  NYC_REAL_DATA_DISCLOSURE,
} from "@/lib/quality/external/nyc/constants";
import {
  createNycExternalRoadObservationProvider,
  type NycExternalProviderOptions,
} from "@/lib/quality/external/nyc/NycExternalRoadObservationProvider";
import type { ExternalRoadObservationProvider } from "@/lib/quality/external/ExternalRoadObservationProvider";
import { fuseRouteAssessments } from "@/lib/quality/fusion/fuseRouteAssessments";
import { FUSION_MODEL_VERSION } from "@/lib/quality/fusion/sourcePriors";
import { segmentizeRoute } from "@/lib/quality/segmentizeRoute";
import type { RoadQualityProvider } from "@/lib/providers/roadQuality/types";
import type {
  AnalyzeRouteInput,
  EvidenceSource,
  EvidenceSourceKind,
  RoadSegment,
  RouteQualityAnalysis,
} from "@/types/roadQuality";

export type NycDatasetRoadQualityProviderOptions = NycExternalProviderOptions & {
  tessellationMeters?: number;
  /** Deterministic as-of for freshness (defaults to now). */
  asOf?: string;
  externalProvider?: ExternalRoadObservationProvider;
};

/**
 * RoadQualityProvider for NYC snapshot evidence → Phase 9 fusion.
 * Does not invent scores; empty overlapping evidence ⇒ unknown segments.
 */
export class NycDatasetRoadQualityProvider implements RoadQualityProvider {
  readonly id = "nyc-dataset-fused";
  readonly displayName = "NYC open-data road-condition evidence";
  readonly isPrototype = false;

  private readonly external: ExternalRoadObservationProvider;
  private readonly tessellationMeters: number;
  private readonly asOf: string;

  constructor(options: NycDatasetRoadQualityProviderOptions = {}) {
    this.external = options.externalProvider ?? createNycExternalRoadObservationProvider(options);
    this.tessellationMeters = options.tessellationMeters ?? 500;
    this.asOf = options.asOf ?? new Date().toISOString();
  }

  coversRoute(input: AnalyzeRouteInput): boolean {
    return this.external.coversRoute(input.geometry);
  }

  async analyzeRoute(input: AnalyzeRouteInput): Promise<RouteQualityAnalysis> {
    const segments = this.segmentize(input);
    const observations = this.external.observationsForRoute(input);
    const fusionConfig = createNycDatasetFusionConfig();

    const assessments = fuseRouteAssessments({
      segments,
      observations,
      asOf: this.asOf,
      config: fusionConfig,
    });

    const sources = buildEvidenceSources(observations, this.asOf);

    const hasDataset = observations.some((o) => o.sourceKind === "dataset" && !o.isPrototype);
    const explanation = hasDataset
      ? `${NYC_COVERAGE_NOTE} Fused from external road-condition evidence; unknown where evidence is insufficient. ${NYC_REAL_DATA_DISCLOSURE}`
      : `${NYC_COVERAGE_NOTE} No overlapping snapshot evidence on this route — segments remain unknown (not assumed good).`;

    return aggregateRouteQuality({
      routeId: input.routeId,
      segments,
      assessments,
      observations,
      sources:
        sources.length > 0
          ? sources
          : [
              {
                kind: "dataset",
                label: this.displayName,
                asOf: this.asOf,
              },
            ],
      qualityModelVersion: FUSION_MODEL_VERSION,
      isPrototype: false,
      explanation,
      defaultConfidence: 0,
      defaultFreshness: this.asOf,
    });
  }

  segmentize(input: AnalyzeRouteInput): RoadSegment[] {
    return segmentizeRoute(input.geometry, {
      routeId: input.routeId,
      targetLengthMeters: this.tessellationMeters,
    });
  }
}

export function createNycDatasetRoadQualityProvider(
  options: NycDatasetRoadQualityProviderOptions = {},
): RoadQualityProvider & { coversRoute(input: AnalyzeRouteInput): boolean } {
  return new NycDatasetRoadQualityProvider(options);
}

function buildEvidenceSources(
  observations: { sourceKind: EvidenceSourceKind; sourceLabel: string; observedAt: string }[],
  fallbackAsOf: string,
): EvidenceSource[] {
  const byLabel = new Map<string, EvidenceSource>();
  for (const observation of observations) {
    const existing = byLabel.get(observation.sourceLabel);
    if (!existing) {
      byLabel.set(observation.sourceLabel, {
        kind: observation.sourceKind,
        label: observation.sourceLabel,
        asOf: observation.observedAt || fallbackAsOf,
      });
      continue;
    }
    if (observation.observedAt > existing.asOf) {
      existing.asOf = observation.observedAt;
    }
  }
  return [...byLabel.values()];
}
