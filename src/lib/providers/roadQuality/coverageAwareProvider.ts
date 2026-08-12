import { createNycDatasetRoadQualityProvider } from "@/lib/providers/roadQuality/dataset/nycDatasetProvider";
import {
  createPrototypeRoadQualityProvider,
  type RoadQualityProvider,
} from "@/lib/providers/roadQuality";
import type { AnalyzeRouteInput, RouteQualityAnalysis } from "@/types/roadQuality";

export type CoverageAwareRoadQualityProviderOptions = {
  nyc?: ReturnType<typeof createNycDatasetRoadQualityProvider>;
  prototype?: RoadQualityProvider;
};

/**
 * Worldwide default composition:
 * - Route intersects NYC coverage → real snapshot evidence + Phase 9 fusion
 * - Otherwise → existing prototype fixtures (explicitly labelled)
 *
 * Never mixes prototype fixtures into NYC real-evidence assessments.
 */
export class CoverageAwareRoadQualityProvider implements RoadQualityProvider {
  readonly id = "coverage-aware";
  readonly displayName = "Coverage-aware road quality (NYC real + worldwide prototype)";
  /** Composition may serve prototype routes; individual analyses set isPrototype. */
  readonly isPrototype = false;

  private readonly nyc: ReturnType<typeof createNycDatasetRoadQualityProvider>;
  private readonly prototype: RoadQualityProvider;

  constructor(options: CoverageAwareRoadQualityProviderOptions = {}) {
    this.nyc = options.nyc ?? createNycDatasetRoadQualityProvider();
    this.prototype = options.prototype ?? createPrototypeRoadQualityProvider();
  }

  async analyzeRoute(input: AnalyzeRouteInput): Promise<RouteQualityAnalysis> {
    if (this.nyc.coversRoute(input)) {
      return this.nyc.analyzeRoute(input);
    }
    return this.prototype.analyzeRoute(input);
  }
}

export function createCoverageAwareRoadQualityProvider(
  options: CoverageAwareRoadQualityProviderOptions = {},
): RoadQualityProvider {
  return new CoverageAwareRoadQualityProvider(options);
}
