import type * as maplibregl from "maplibre-gl";

import {
  QUALITY_CASING_LAYER_ID,
  QUALITY_HIGHLIGHT_LAYER_ID,
  QUALITY_LAYER_ID,
} from "@/lib/providers/navigation/maplibre/qualityOverlay";
import type { LonLat } from "@/types/geo";

export const NAV_PROGRESS_SOURCE_ID = "roadsense-nav-progress";
export const NAV_COMPLETED_LAYER_ID = "roadsense-nav-completed";
export const NAV_REMAINING_LAYER_ID = "roadsense-nav-remaining";
export const NAV_ALERT_LAYER_ID = "roadsense-nav-alert-section";
export const NAV_CONNECTOR_LAYER_ID = "roadsense-nav-offroute-connector";

export type NavigationProgressGeoJson = {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: {
      kind: "completed" | "remaining" | "alert" | "connector";
      band?: "poor" | "moderate";
    };
    geometry: {
      type: "LineString";
      coordinates: [number, number][];
    };
  }>;
};

function toCoords(points: LonLat[]): [number, number][] {
  return points.map((point) => [point.lon, point.lat] as [number, number]);
}

function lineFeature(
  kind: NavigationProgressGeoJson["features"][number]["properties"]["kind"],
  points: LonLat[],
  band?: "poor" | "moderate",
): NavigationProgressGeoJson["features"][number] | null {
  if (points.length < 2) {
    return null;
  }
  return {
    type: "Feature",
    properties: band ? { kind, band } : { kind },
    geometry: {
      type: "LineString",
      coordinates: toCoords(points),
    },
  };
}

export function emptyNavigationProgressCollection(): NavigationProgressGeoJson {
  return { type: "FeatureCollection", features: [] };
}

export function buildNavigationProgressCollection(input: {
  completed?: LonLat[] | null;
  remaining?: LonLat[] | null;
  alertSection?: LonLat[] | null;
  alertBand?: "poor" | "moderate" | null;
  offRouteConnector?: LonLat[] | null;
}): NavigationProgressGeoJson {
  const features: NavigationProgressGeoJson["features"] = [];
  const completed = lineFeature("completed", input.completed ?? []);
  const remaining = lineFeature("remaining", input.remaining ?? []);
  const alert = lineFeature("alert", input.alertSection ?? [], input.alertBand ?? undefined);
  const connector = lineFeature("connector", input.offRouteConnector ?? []);
  if (completed) features.push(completed);
  if (remaining) features.push(remaining);
  if (alert) features.push(alert);
  if (connector) features.push(connector);
  return { type: "FeatureCollection", features };
}

export function ensureNavigationProgressLayers(map: maplibregl.Map): boolean {
  try {
    if (!map.getSource(NAV_PROGRESS_SOURCE_ID)) {
      map.addSource(NAV_PROGRESS_SOURCE_ID, {
        type: "geojson",
        data: emptyNavigationProgressCollection(),
      });
    }

    if (!map.getLayer(NAV_COMPLETED_LAYER_ID)) {
      map.addLayer({
        id: NAV_COMPLETED_LAYER_ID,
        type: "line",
        source: NAV_PROGRESS_SOURCE_ID,
        filter: ["==", ["get", "kind"], "completed"],
        layout: {
          "line-join": "round",
          "line-cap": "round",
          visibility: "visible",
        },
        paint: {
          "line-color": "#93c5fd",
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 4, 14, 7, 18, 10],
          "line-opacity": 0.28,
        },
      });
    }

    if (!map.getLayer(NAV_REMAINING_LAYER_ID)) {
      map.addLayer({
        id: NAV_REMAINING_LAYER_ID,
        type: "line",
        source: NAV_PROGRESS_SOURCE_ID,
        filter: ["==", ["get", "kind"], "remaining"],
        layout: {
          "line-join": "round",
          "line-cap": "round",
          visibility: "visible",
        },
        paint: {
          // Strong primary navigation stroke — “where I am going”.
          "line-color": "#2563eb",
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 5.5, 14, 9, 18, 13],
          "line-opacity": 1,
        },
      });
    }

    if (!map.getLayer(NAV_ALERT_LAYER_ID)) {
      map.addLayer({
        id: NAV_ALERT_LAYER_ID,
        type: "line",
        source: NAV_PROGRESS_SOURCE_ID,
        filter: ["==", ["get", "kind"], "alert"],
        layout: {
          "line-join": "round",
          "line-cap": "round",
          visibility: "visible",
        },
        paint: {
          "line-color": [
            "match",
            ["get", "band"],
            "moderate",
            "#f59e0b",
            "poor",
            "#ef4444",
            "#ef4444",
          ],
          // Wider than quality strip, narrower than blue — peeks under remaining.
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 7, 14, 12, 18, 16],
          "line-opacity": 0.85,
        },
      });
    }

    if (!map.getLayer(NAV_CONNECTOR_LAYER_ID)) {
      map.addLayer({
        id: NAV_CONNECTOR_LAYER_ID,
        type: "line",
        source: NAV_PROGRESS_SOURCE_ID,
        filter: ["==", ["get", "kind"], "connector"],
        layout: {
          "line-join": "round",
          "line-cap": "round",
          visibility: "visible",
        },
        paint: {
          "line-color": "#f59e0b",
          "line-width": 2.5,
          "line-opacity": 0.85,
          "line-dasharray": [1.5, 1.5],
        },
      });
    }

    return Boolean(map.getSource(NAV_PROGRESS_SOURCE_ID));
  } catch {
    return false;
  }
}

export function setNavigationProgressData(
  map: maplibregl.Map,
  collection: NavigationProgressGeoJson | null,
): void {
  if (!ensureNavigationProgressLayers(map)) {
    return;
  }
  const source = map.getSource(NAV_PROGRESS_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
  source?.setData(collection ?? emptyNavigationProgressCollection());
}

export function removeNavigationProgressOverlay(map: maplibregl.Map): void {
  for (const layerId of [
    NAV_ALERT_LAYER_ID,
    NAV_CONNECTOR_LAYER_ID,
    NAV_REMAINING_LAYER_ID,
    NAV_COMPLETED_LAYER_ID,
  ]) {
    if (map.getLayer(layerId)) {
      map.removeLayer(layerId);
    }
  }
  if (map.getSource(NAV_PROGRESS_SOURCE_ID)) {
    map.removeSource(NAV_PROGRESS_SOURCE_ID);
  }
}

/**
 * Raise nav progress above the base route, with quality peeking under remaining.
 * Order (bottom → top):
 * completed → quality casing/line/highlight → alert accent → strong blue remaining → connector.
 *
 * Each moveLayer() without beforeId appends to the top of the MapLibre stack.
 */
export function raiseNavigationProgressLayers(map: maplibregl.Map): void {
  for (const layerId of [
    NAV_COMPLETED_LAYER_ID,
    QUALITY_CASING_LAYER_ID,
    QUALITY_LAYER_ID,
    QUALITY_HIGHLIGHT_LAYER_ID,
    NAV_ALERT_LAYER_ID,
    NAV_REMAINING_LAYER_ID,
    NAV_CONNECTOR_LAYER_ID,
  ]) {
    if (map.getLayer(layerId)) {
      map.moveLayer(layerId);
    }
  }
}
