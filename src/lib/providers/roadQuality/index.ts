export type { RoadQualityProvider } from "@/lib/providers/roadQuality/types";
export {
  PrototypeRoadQualityProvider,
  createPrototypeRoadQualityProvider,
} from "@/lib/providers/roadQuality/prototype/prototypeProvider";
export {
  FusedRoadQualityProvider,
  createFusedRoadQualityProvider,
} from "@/lib/providers/roadQuality/fused/fusedProvider";
export {
  NycDatasetRoadQualityProvider,
  createNycDatasetRoadQualityProvider,
} from "@/lib/providers/roadQuality/dataset/nycDatasetProvider";
export {
  CoverageAwareRoadQualityProvider,
  createCoverageAwareRoadQualityProvider,
} from "@/lib/providers/roadQuality/coverageAwareProvider";

/**
 * Composition: CoverageAware (NYC real snapshots + worldwide prototype).
 * Fused / prototype remain available for tests and demos.
 */
