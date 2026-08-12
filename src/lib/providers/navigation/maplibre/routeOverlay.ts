import type * as maplibregl from "maplibre-gl";

import { whenStyleReady } from "@/lib/providers/navigation/maplibre/whenStyleReady";
import type { RouteSummary } from "@/types/route";

export const ROUTE_SOURCE_ID = "roadsense-route";
export const ROUTE_LAYER_ID = "roadsense-route-line";
export const ROUTE_CASING_LAYER_ID = "roadsense-route-casing";
export const ALT_ROUTE_SOURCE_ID = "roadsense-route-alt";
export const ALT_ROUTE_LAYER_ID = "roadsense-route-alt-line";

export type RouteFeatureCollection = {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: { id: string; source: string };
    geometry: { type: "LineString"; coordinates: [number, number][] };
  }>;
};

export function emptyRouteCollection(): RouteFeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

/**
 * Convert RouteSummary.geometry (LonLat[]) into MapLibre GeoJSON [lon, lat].
 */
export function lineFeatureCollection(route: RouteSummary | null): RouteFeatureCollection {
  if (!route || route.geometry.length < 2) {
    return emptyRouteCollection();
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {
          id: route.id,
          source: route.source,
        },
        geometry: {
          type: "LineString",
          coordinates: route.geometry.map((point) => [point.lon, point.lat] as [number, number]),
        },
      },
    ],
  };
}

function logRouteRenderDebug(route: RouteSummary | null, collection: RouteFeatureCollection): void {
  if (process.env.NODE_ENV === "production") {
    return;
  }
  const feature = collection.features[0];
  const coordinates = feature?.geometry.coordinates ?? [];
  console.info("ROUTE_RENDER_DEBUG", {
    routeId: route?.id ?? null,
    geometryCount: route?.geometry.length ?? 0,
    featureCount: collection.features.length,
    coordinateCount: coordinates.length,
    firstCoordinate: coordinates[0] ?? null,
    lastCoordinate: coordinates.length > 0 ? coordinates[coordinates.length - 1]! : null,
  });
}

export function ensureRouteLayers(map: maplibregl.Map): boolean {
  try {
    if (!map.getSource(ALT_ROUTE_SOURCE_ID)) {
      map.addSource(ALT_ROUTE_SOURCE_ID, {
        type: "geojson",
        data: emptyRouteCollection(),
      });
    }

    if (!map.getLayer(ALT_ROUTE_LAYER_ID)) {
      map.addLayer({
        id: ALT_ROUTE_LAYER_ID,
        type: "line",
        source: ALT_ROUTE_SOURCE_ID,
        layout: {
          "line-join": "round",
          "line-cap": "round",
          visibility: "visible",
        },
        paint: {
          "line-color": "#5b6b7c",
          "line-width": ["interpolate", ["linear"], ["zoom"], 6, 2.5, 12, 4, 16, 6],
          "line-opacity": 0.65,
          "line-dasharray": [1.2, 1.6],
        },
      });
    }

    if (!map.getSource(ROUTE_SOURCE_ID)) {
      map.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: emptyRouteCollection(),
      });
    }

    if (!map.getLayer(ROUTE_CASING_LAYER_ID)) {
      map.addLayer({
        id: ROUTE_CASING_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-join": "round",
          "line-cap": "round",
          visibility: "visible",
        },
        paint: {
          "line-color": "#1e3a5f",
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 5.5, 10, 8, 14, 10.5, 17, 12],
          "line-opacity": 0.32,
        },
      });
    }

    if (!map.getLayer(ROUTE_LAYER_ID)) {
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-join": "round",
          "line-cap": "round",
          visibility: "visible",
        },
        paint: {
          "line-color": "#1f6feb",
          "line-width": ["interpolate", ["linear"], ["zoom"], 5, 4.5, 10, 7, 14, 10, 17, 12],
          "line-opacity": 1,
        },
      });
    }

    return Boolean(map.getSource(ROUTE_SOURCE_ID) && map.getLayer(ROUTE_LAYER_ID));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/style|load/i.test(message)) {
      return false;
    }
    throw error;
  }
}

export function removeRouteOverlay(map: maplibregl.Map): void {
  for (const layerId of [ROUTE_LAYER_ID, ROUTE_CASING_LAYER_ID, ALT_ROUTE_LAYER_ID]) {
    if (map.getLayer(layerId)) {
      map.removeLayer(layerId);
    }
  }
  for (const sourceId of [ROUTE_SOURCE_ID, ALT_ROUTE_SOURCE_ID]) {
    if (map.getSource(sourceId)) {
      map.removeSource(sourceId);
    }
  }
}

function bringRouteLayersToTop(map: maplibregl.Map): void {
  // Ensure custom route strokes sit above basemap fills/labels.
  if (map.getLayer(ALT_ROUTE_LAYER_ID)) {
    map.moveLayer(ALT_ROUTE_LAYER_ID);
  }
  if (map.getLayer(ROUTE_CASING_LAYER_ID)) {
    map.moveLayer(ROUTE_CASING_LAYER_ID);
  }
  if (map.getLayer(ROUTE_LAYER_ID)) {
    map.moveLayer(ROUTE_LAYER_ID);
  }
}

/**
 * Attach/update primary + alternate route GeoJSON.
 *
 * Preferred lifecycle:
 * - ensure source/layers exist (idempotent)
 * - source.setData(geojson)
 *
 * No cancel token: callers must not abort in-flight applies when unrelated
 * React deps (quality overlay, fit-bounds list identity) change. MapLibre's
 * GeoJSON worker aborts superseded loadData calls; cancel/restart churn can
 * leave the source without paintable tiles.
 */
export function setRouteData(
  map: maplibregl.Map,
  route: RouteSummary | null,
  alternateRoute: RouteSummary | null,
): void {
  const primaryCollection = lineFeatureCollection(route);
  const altCollection = lineFeatureCollection(alternateRoute);
  logRouteRenderDebug(route, primaryCollection);

  const apply = (): boolean => {
    const ok = ensureRouteLayers(map);
    if (!ok) {
      return false;
    }

    const primary = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    const alt = map.getSource(ALT_ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (!primary || !alt) {
      return false;
    }

    // Plain JSON clone avoids any non-cloneable React proxies in the worker.
    primary.setData(JSON.parse(JSON.stringify(primaryCollection)) as RouteFeatureCollection);
    alt.setData(JSON.parse(JSON.stringify(altCollection)) as RouteFeatureCollection);
    bringRouteLayersToTop(map);

    if (process.env.NODE_ENV !== "production") {
      const layer = map.getLayer(ROUTE_LAYER_ID);
      console.info("ROUTE_SOURCE_LAYER_DEBUG", {
        sourceExists: Boolean(map.getSource(ROUTE_SOURCE_ID)),
        sourceType: map.getSource(ROUTE_SOURCE_ID)?.type ?? null,
        layerExists: Boolean(layer),
        layerSource: layer && "source" in layer ? layer.source : null,
        visibility: layer ? map.getLayoutProperty(ROUTE_LAYER_ID, "visibility") : null,
        lineWidth: layer ? map.getPaintProperty(ROUTE_LAYER_ID, "line-width") : null,
        lineOpacity: layer ? map.getPaintProperty(ROUTE_LAYER_ID, "line-opacity") : null,
        lineColor: layer ? map.getPaintProperty(ROUTE_LAYER_ID, "line-color") : null,
        isStyleLoaded: map.isStyleLoaded() === true,
      });
    }

    return true;
  };

  if (apply()) {
    return;
  }

  // Style not mutable yet — retry once when it is. Do not expose a cancel
  // handle; MapView must not abort this when quality state updates.
  whenStyleReady(map, apply);
}
