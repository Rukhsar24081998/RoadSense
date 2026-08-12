import type { AnalyzeRouteInput, RoadSegment, RouteQualityAnalysis } from "@/types/roadQuality";

/**
 * Road Quality Provider interface (Phase 4).
 *
 * UI and route-analysis orchestration depend on this interface only.
 * Concrete sources implement this contract and can be swapped later.
 *
 * Layered flow:
 *   Route → RoadSegment[] → observations → assessments → RouteQualityAnalysis
 */
export interface RoadQualityProvider {
  readonly id: string;
  readonly displayName: string;
  /** When true, consumers must show a prototype/simulated-data disclaimer. */
  readonly isPrototype: boolean;

  /**
   * Analyze a route into the layered quality model and journey aggregate.
   * Implementations should segment by arc-length meters, not vertex index.
   */
  analyzeRoute(input: AnalyzeRouteInput): Promise<RouteQualityAnalysis>;

  /**
   * Optional: expose segmentation alone for callers that need RoadSegment[]
   * without running assessment. Defaults may be provided by concrete providers.
   */
  segmentize?(input: AnalyzeRouteInput): RoadSegment[];
}
