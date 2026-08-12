import type {
  RoadQualityAssessment,
  RoadQualityBand,
  RoadSegment,
  RouteQualityAnalysis,
} from "@/types/roadQuality";

export type QualityFeatureProperties = {
  segmentId: string;
  qualityScore: number | null;
  band: RoadQualityBand;
  confidence: number;
  freshness: string;
  observationCount: number;
  prototype: boolean;
  /** Presentation-only: joined source labels for map popup. */
  sourceLabels: string;
  method: string;
};

export type QualityFeature = {
  type: "Feature";
  properties: QualityFeatureProperties;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
};

export type QualityFeatureCollection = {
  type: "FeatureCollection";
  features: QualityFeature[];
};

export function emptyQualityCollection(): QualityFeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

/**
 * Convert layered route-quality analysis into one GeoJSON FeatureCollection.
 * Presentation only — does not compute scores.
 */
export function toQualityGeoJson(analysis: RouteQualityAnalysis): QualityFeatureCollection {
  const assessmentBySegment = new Map(
    analysis.assessments.map((assessment) => [assessment.segmentId, assessment]),
  );

  const features: QualityFeature[] = [];

  for (const segment of analysis.segments) {
    const feature = segmentToQualityFeature({
      segment,
      assessment: assessmentBySegment.get(segment.id),
      isPrototype: analysis.isPrototype,
    });
    if (feature) {
      features.push(feature);
    }
  }

  return { type: "FeatureCollection", features };
}

export function segmentToQualityFeature(params: {
  segment: RoadSegment;
  assessment: RoadQualityAssessment | undefined;
  isPrototype: boolean;
}): QualityFeature | null {
  const { segment, assessment, isPrototype } = params;

  if (segment.geometry.length < 2) {
    return null;
  }

  const band: RoadQualityBand = assessment?.band ?? "unknown";
  const qualityScore = assessment?.score ?? null;

  return {
    type: "Feature",
    properties: {
      segmentId: segment.id,
      qualityScore,
      band,
      confidence: assessment?.confidence ?? 0,
      freshness: assessment?.freshness ?? "",
      observationCount: assessment?.observationIds.length ?? 0,
      prototype: isPrototype,
      sourceLabels: (assessment?.sources ?? []).map((entry) => entry.label).join(" · "),
      method: assessment?.method ?? "unknown",
    },
    geometry: {
      type: "LineString",
      coordinates: segment.geometry.map((point) => [point.lon, point.lat]),
    },
  };
}

/**
 * Overlay data for the current route, or empty when route/analysis is missing or mismatched.
 */
export function resolveQualityOverlay(
  routeId: string | null | undefined,
  analysis: RouteQualityAnalysis | null | undefined,
): QualityFeatureCollection {
  if (!routeId || !analysis) {
    return emptyQualityCollection();
  }
  if (analysis.routeId !== routeId) {
    return emptyQualityCollection();
  }
  return toQualityGeoJson(analysis);
}
