import { fuseSegmentAssessment } from "@/lib/quality/fusion/fuseSegmentAssessment";
import { createFusionConfig } from "@/lib/quality/fusion/sourcePriors";
import type { FusionConfig } from "@/types/evidenceFusion";
import type {
  RoadQualityAssessment,
  RoadQualityObservation,
  RoadSegment,
} from "@/types/roadQuality";

export type FuseRouteAssessmentsInput = {
  segments: RoadSegment[];
  observations: RoadQualityObservation[];
  /** Deterministic as-of for freshness. */
  asOf: string | number;
  config?: Partial<FusionConfig>;
};

/**
 * Fuse observations into one assessment per segment.
 * Multi-segment observations may contribute to each overlapping segment (spatial share).
 */
export function fuseRouteAssessments(input: FuseRouteAssessmentsInput): RoadQualityAssessment[] {
  createFusionConfig(input.config); // validate merge early
  return input.segments.map((segment) => {
    const { assessment } = fuseSegmentAssessment({
      segment,
      observations: input.observations,
      asOf: input.asOf,
      config: input.config,
    });
    return assessment;
  });
}
