import * as maplibregl from "maplibre-gl";

import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_MAX_ZOOM,
  DEFAULT_MAP_MIN_ZOOM,
  DEFAULT_MAP_ZOOM,
  MAP_FALLBACK_BACKGROUND,
  MAP_STYLE_URL,
  OSM_ATTRIBUTION,
} from "@/lib/providers/navigation/maplibre/constants";
import { configureMapLibreWorker } from "@/lib/providers/navigation/maplibre/configureMapLibreWorker";
import { whenStyleReady } from "@/lib/providers/navigation/maplibre/whenStyleReady";

export type CreateMapLibreMapOptions = {
  container: HTMLElement;
  onError?: (message: string) => void;
  /** Fires after the style document is mutable — safe for addSource/addLayer. */
  onLoad?: (map: maplibregl.Map) => void;
};

export type MapLibreMapHandle = {
  /** Low-level MapLibre map — keep usage inside maplibre modules / MapView. */
  map: maplibregl.Map;
  destroy: () => void;
};

/**
 * Creates a MapLibre GL JS map with OpenFreeMap OSM-derived tiles.
 * Callers must invoke `destroy()` on unmount to avoid leaks.
 *
 * MapLibre v6: worker URL must be configured before constructing Map,
 * otherwise vector tiles / GeoJSON never parse (blank basemap, no route lines).
 */
export function createMapLibreMap(options: CreateMapLibreMapOptions): MapLibreMapHandle {
  configureMapLibreWorker();
  options.container.style.backgroundColor = MAP_FALLBACK_BACKGROUND;

  const map = new maplibregl.Map({
    container: options.container,
    style: MAP_STYLE_URL,
    center: DEFAULT_MAP_CENTER,
    zoom: DEFAULT_MAP_ZOOM,
    minZoom: DEFAULT_MAP_MIN_ZOOM,
    maxZoom: DEFAULT_MAP_MAX_ZOOM,
    attributionControl: false,
    cooperativeGestures: false,
    fadeDuration: 0,
  });

  map.addControl(
    new maplibregl.AttributionControl({
      compact: true,
      customAttribution: OSM_ATTRIBUTION,
    }),
    "bottom-right",
  );
  map.addControl(
    new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }),
    "top-right",
  );
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 120 }), "bottom-left");

  const handleError = (event: { error?: Error }) => {
    const message = event.error?.message ?? "MapLibre failed to load the map.";
    if (/abort|Cancel/i.test(message) && !/style|Failed to fetch|NetworkError/i.test(message)) {
      return;
    }
    options.onError?.(message);
  };

  map.on("error", handleError);

  let readyNotified = false;
  const cancelStyleWait = whenStyleReady(map, () => {
    if (readyNotified) {
      return;
    }
    readyNotified = true;
    map.resize();
    const canvas = map.getCanvas();
    canvas.style.backgroundColor = MAP_FALLBACK_BACKGROUND;

    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __roadsenseMap?: maplibregl.Map }).__roadsenseMap = map;
      try {
        const style = map.getStyle();
        console.info("MAP_STYLE_DEBUG", {
          styleLoaded: map.isStyleLoaded() === true,
          styleUrl: MAP_STYLE_URL,
          sourceCount: style?.sources ? Object.keys(style.sources).length : 0,
          layerCount: style?.layers?.length ?? 0,
          sourceIds: style?.sources ? Object.keys(style.sources) : [],
        });
      } catch (error) {
        console.info("MAP_STYLE_DEBUG", { error: String(error) });
      }
    }

    options.onLoad?.(map);
  });

  return {
    map,
    destroy: () => {
      cancelStyleWait();
      if (process.env.NODE_ENV !== "production") {
        const exposed = window as unknown as { __roadsenseMap?: maplibregl.Map };
        if (exposed.__roadsenseMap === map) {
          delete exposed.__roadsenseMap;
        }
      }
      map.off("error", handleError);
      map.remove();
    },
  };
}
