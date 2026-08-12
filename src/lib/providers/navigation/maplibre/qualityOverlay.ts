import type * as maplibregl from "maplibre-gl";

import { whenStyleReady } from "@/lib/providers/navigation/maplibre/whenStyleReady";
import {
  emptyQualityCollection,
  type QualityFeatureCollection,
} from "@/lib/quality/toQualityGeoJson";

export const QUALITY_SOURCE_ID = "roadsense-quality";
export const QUALITY_LAYER_ID = "roadsense-quality-line";
export const QUALITY_CASING_LAYER_ID = "roadsense-quality-casing";
export const QUALITY_HIGHLIGHT_LAYER_ID = "roadsense-quality-highlight";

/** Band → presentation color (data-driven via feature.properties.band). */
export const QUALITY_BAND_COLORS = {
  good: "#22c55e",
  moderate: "#f59e0b",
  poor: "#ef4444",
  unknown: "#94a3b8",
} as const;

export function qualityLineColorExpression(): maplibregl.ExpressionSpecification {
  return [
    "match",
    ["get", "band"],
    "good",
    QUALITY_BAND_COLORS.good,
    "moderate",
    QUALITY_BAND_COLORS.moderate,
    "poor",
    QUALITY_BAND_COLORS.poor,
    "unknown",
    QUALITY_BAND_COLORS.unknown,
    QUALITY_BAND_COLORS.unknown,
  ];
}

/** Thin condition strip — sits under the primary blue navigation route. */
export function qualityLineWidthExpression(): maplibregl.ExpressionSpecification {
  return ["interpolate", ["linear"], ["zoom"], 5, 2.5, 10, 4, 14, 5.5, 17, 7];
}

export function qualityCasingWidthExpression(): maplibregl.ExpressionSpecification {
  return ["interpolate", ["linear"], ["zoom"], 5, 4, 10, 6, 14, 8, 17, 10];
}

/**
 * Slightly wider strip used in Navigation Mode so band colors peek beside the
 * opaque blue remaining stroke (same idea as the look-ahead alert accent).
 * Still thinner overall than a competing multicolored primary route.
 */
export function navigationQualityLineWidthExpression(): maplibregl.ExpressionSpecification {
  return ["interpolate", ["linear"], ["zoom"], 5, 4, 10, 7, 14, 11, 17, 15];
}

export function navigationQualityCasingWidthExpression(): maplibregl.ExpressionSpecification {
  return ["interpolate", ["linear"], ["zoom"], 5, 6, 10, 10, 14, 14, 17, 18];
}

/**
 * Ensure quality GeoJSON source + casing/fill/highlight layers exist.
 * Places quality beneath the navigation route when `beforeLayerId` is set.
 * Returns false if the style is not ready yet.
 */
export function ensureQualityLayer(
  map: maplibregl.Map,
  options?: { beforeLayerId?: string },
): boolean {
  try {
    if (!map.getSource(QUALITY_SOURCE_ID)) {
      map.addSource(QUALITY_SOURCE_ID, {
        type: "geojson",
        data: emptyQualityCollection(),
        lineMetrics: false,
      });
    }

    const beforeId =
      options?.beforeLayerId && map.getLayer(options.beforeLayerId)
        ? options.beforeLayerId
        : undefined;

    if (!map.getLayer(QUALITY_CASING_LAYER_ID)) {
      map.addLayer(
        {
          id: QUALITY_CASING_LAYER_ID,
          type: "line",
          source: QUALITY_SOURCE_ID,
          layout: {
            "line-join": "round",
            "line-cap": "round",
            visibility: "visible",
          },
          paint: {
            "line-color": "#334155",
            "line-width": qualityCasingWidthExpression(),
            "line-opacity": 0.18,
          },
        },
        beforeId,
      );
    }

    if (!map.getLayer(QUALITY_LAYER_ID)) {
      map.addLayer(
        {
          id: QUALITY_LAYER_ID,
          type: "line",
          source: QUALITY_SOURCE_ID,
          layout: {
            "line-join": "round",
            "line-cap": "round",
            visibility: "visible",
          },
          paint: {
            "line-color": qualityLineColorExpression(),
            "line-width": qualityLineWidthExpression(),
            "line-opacity": ["match", ["get", "band"], "unknown", 0.45, 0.75],
          },
        },
        beforeId,
      );
    }

    if (!map.getLayer(QUALITY_HIGHLIGHT_LAYER_ID)) {
      map.addLayer(
        {
          id: QUALITY_HIGHLIGHT_LAYER_ID,
          type: "line",
          source: QUALITY_SOURCE_ID,
          filter: ["==", ["get", "segmentId"], ""],
          layout: {
            "line-join": "round",
            "line-cap": "round",
            visibility: "visible",
          },
          paint: {
            "line-color": "#ffffff",
            "line-width": ["interpolate", ["linear"], ["zoom"], 6, 5, 14, 9, 17, 12],
            "line-opacity": 0.95,
            "line-blur": 0.2,
          },
        },
        beforeId,
      );
    }

    // Keep quality stack immediately beneath the primary route when requested.
    if (beforeId) {
      if (map.getLayer(QUALITY_CASING_LAYER_ID)) {
        map.moveLayer(QUALITY_CASING_LAYER_ID, beforeId);
      }
      if (map.getLayer(QUALITY_LAYER_ID)) {
        map.moveLayer(QUALITY_LAYER_ID, beforeId);
      }
      if (map.getLayer(QUALITY_HIGHLIGHT_LAYER_ID)) {
        map.moveLayer(QUALITY_HIGHLIGHT_LAYER_ID, beforeId);
      }
    }

    return Boolean(map.getSource(QUALITY_SOURCE_ID) && map.getLayer(QUALITY_LAYER_ID));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/style|load/i.test(message)) {
      return false;
    }
    throw error;
  }
}

export type QualityOverlayDiagnostic = {
  styleLoaded: boolean;
  qualitySource: boolean;
  qualityLayer: boolean;
  qualityCasing: boolean;
  qualityHighlight: boolean;
  visibility: string | null;
  opacity: unknown;
  width: unknown;
  featureCount: number;
  coordinateCount: number;
  firstCoordinate: [number, number] | null;
  lastCoordinate: [number, number] | null;
};

export function inspectQualityOverlay(
  map: maplibregl.Map,
  collection: QualityFeatureCollection | null,
): QualityOverlayDiagnostic {
  const features = collection?.features ?? [];
  const firstGeom = features[0]?.geometry;
  const coords =
    firstGeom && firstGeom.type === "LineString"
      ? firstGeom.coordinates
      : ([] as [number, number][]);
  const layer = map.getLayer(QUALITY_LAYER_ID);

  let coordinateCount = 0;
  for (const feature of features) {
    if (feature.geometry.type === "LineString") {
      coordinateCount += feature.geometry.coordinates.length;
    }
  }

  return {
    styleLoaded: map.isStyleLoaded() === true,
    qualitySource: Boolean(map.getSource(QUALITY_SOURCE_ID)),
    qualityLayer: Boolean(layer),
    qualityCasing: Boolean(map.getLayer(QUALITY_CASING_LAYER_ID)),
    qualityHighlight: Boolean(map.getLayer(QUALITY_HIGHLIGHT_LAYER_ID)),
    visibility: layer ? (map.getLayoutProperty(QUALITY_LAYER_ID, "visibility") as string) : null,
    opacity: layer ? map.getPaintProperty(QUALITY_LAYER_ID, "line-opacity") : null,
    width: layer ? map.getPaintProperty(QUALITY_LAYER_ID, "line-width") : null,
    featureCount: features.length,
    coordinateCount,
    firstCoordinate: (coords[0] as [number, number] | undefined) ?? null,
    lastCoordinate:
      coords.length > 0
        ? ((coords[coords.length - 1] as [number, number] | undefined) ?? null)
        : null,
  };
}

export function setQualityData(
  map: maplibregl.Map,
  collection: QualityFeatureCollection | null,
  options?: { beforeLayerId?: string; selectedSegmentId?: string | null },
): void {
  const data = collection ?? emptyQualityCollection();

  const apply = (): boolean => {
    const ok = ensureQualityLayer(map, options);
    if (!ok) {
      return false;
    }
    const source = map.getSource(QUALITY_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (!source) {
      return false;
    }
    source.setData(JSON.parse(JSON.stringify(data)) as QualityFeatureCollection);
    setQualityHighlight(map, options?.selectedSegmentId ?? null);

    if (process.env.NODE_ENV !== "production") {
      console.info("QUALITY_RENDER_DEBUG", {
        featureCount: data.features.length,
        coordinateCount: data.features.reduce(
          (sum, feature) => sum + feature.geometry.coordinates.length,
          0,
        ),
        sourceExists: Boolean(map.getSource(QUALITY_SOURCE_ID)),
        layerExists: Boolean(map.getLayer(QUALITY_LAYER_ID)),
      });
    }

    return true;
  };

  if (apply()) {
    return;
  }

  whenStyleReady(map, apply);
}

export function setQualityHighlight(map: maplibregl.Map, segmentId: string | null): void {
  if (!map.getLayer(QUALITY_HIGHLIGHT_LAYER_ID)) {
    return;
  }
  map.setFilter(
    QUALITY_HIGHLIGHT_LAYER_ID,
    segmentId ? ["==", ["get", "segmentId"], segmentId] : ["==", ["get", "segmentId"], ""],
  );
}

export function removeQualityOverlay(map: maplibregl.Map): void {
  for (const layerId of [QUALITY_HIGHLIGHT_LAYER_ID, QUALITY_LAYER_ID, QUALITY_CASING_LAYER_ID]) {
    if (map.getLayer(layerId)) {
      map.removeLayer(layerId);
    }
  }
  if (map.getSource(QUALITY_SOURCE_ID)) {
    map.removeSource(QUALITY_SOURCE_ID);
  }
}

/**
 * Navigation stack (bottom → top):
 * completed → quality strip → alert accent → blue remaining → off-route connector.
 *
 * Quality must sit under remaining but above completed, with peek widths, or the
 * opaque blue remaining fully hides RoadSense condition colors.
 */
export function applyNavigationQualityPresentation(map: maplibregl.Map, active: boolean): void {
  if (!map.getLayer(QUALITY_LAYER_ID)) {
    return;
  }

  if (!active) {
    map.setPaintProperty(QUALITY_LAYER_ID, "line-width", qualityLineWidthExpression());
    map.setPaintProperty(QUALITY_CASING_LAYER_ID, "line-width", qualityCasingWidthExpression());
    map.setPaintProperty(QUALITY_LAYER_ID, "line-opacity", [
      "match",
      ["get", "band"],
      "unknown",
      0.45,
      0.75,
    ]);
    return;
  }

  map.setPaintProperty(QUALITY_LAYER_ID, "line-width", navigationQualityLineWidthExpression());
  map.setPaintProperty(
    QUALITY_CASING_LAYER_ID,
    "line-width",
    navigationQualityCasingWidthExpression(),
  );
  map.setPaintProperty(QUALITY_LAYER_ID, "line-opacity", [
    "match",
    ["get", "band"],
    "unknown",
    0.55,
    0.9,
  ]);
}
