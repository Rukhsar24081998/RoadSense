import { aggregateRouteQuality } from "@/lib/quality/aggregateRouteQuality";
import { fuseRouteAssessments } from "@/lib/quality/fusion/fuseRouteAssessments";
import { FUSION_MODEL_VERSION } from "@/lib/quality/fusion/sourcePriors";
import { segmentizeRoute } from "@/lib/quality/segmentizeRoute";
import type { RoadQualityProvider } from "@/lib/providers/roadQuality/types";
import type {
  AnalyzeRouteInput,
  EvidenceSource,
  RoadQualityObservation,
  RoadSegment,
  RouteQualityAnalysis,
} from "@/types/roadQuality";

export type FusedRoadQualityProviderOptions = {
  /** Observations to fuse (sensor, community fixtures, etc.). */
  observations: RoadQualityObservation[];
  /** Deterministic as-of ISO timestamp for freshness. */
  asOf: string;
  tessellationMeters?: number;
  displayName?: string;
};

/**
 * Experimental provider that builds assessments via Phase 9 fusion only.
 * Does NOT replace PrototypeRoadQualityProvider — use explicitly for demos/tests.
 */
export class FusedRoadQualityProvider implements RoadQualityProvider {
  readonly id = "fused-observations";
  readonly displayName: string;
  readonly isPrototype: boolean;

  private readonly observations: RoadQualityObservation[];
  private readonly asOf: string;
  private readonly tessellationMeters: number;

  constructor(options: FusedRoadQualityProviderOptions) {
    this.observations = options.observations;
    this.asOf = options.asOf;
    this.tessellationMeters = options.tessellationMeters ?? 500;
    this.displayName = options.displayName ?? "Fused observation evidence";
    this.isPrototype =
      options.observations.some((o) => o.isPrototype) || options.observations.length === 0;
  }

  async analyzeRoute(input: AnalyzeRouteInput): Promise<RouteQualityAnalysis> {
    const segments = this.segmentize(input);
    const assessments = fuseRouteAssessments({
      segments,
      observations: this.observations,
      asOf: this.asOf,
    });

    const sources: EvidenceSource[] = [
      {
        kind: "sensor",
        label: this.displayName,
        asOf: this.asOf,
      },
    ];

    return aggregateRouteQuality({
      routeId: input.routeId,
      segments,
      assessments,
      observations: this.observations,
      sources,
      qualityModelVersion: FUSION_MODEL_VERSION,
      isPrototype: this.isPrototype,
      explanation: this.isPrototype
        ? "Fused assessments from prototype/simulated observations. Not verified real-world road conditions."
        : "Fused assessments from observation evidence. Confidence-aware; unknown when evidence is insufficient.",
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

export function createFusedRoadQualityProvider(
  options: FusedRoadQualityProviderOptions,
): RoadQualityProvider {
  return new FusedRoadQualityProvider(options);
}
