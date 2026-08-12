/**
 * MapLibre + OpenFreeMap defaults.
 * Camera is global — not locked to any city or country.
 *
 * Style source: OpenFreeMap public instance (OSM-derived vector tiles).
 * @see https://openfreemap.org/
 */

/** OpenFreeMap Liberty — roads, places, water, landcover, labels (no API key). */
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

/**
 * Fallback style background while tiles load.
 * Matches Liberty's background layer so a failed/slow tile fetch does not
 * show the app's dark page color through a transparent canvas.
 */
export const MAP_FALLBACK_BACKGROUND = "#f8f4f0";

/** Approximate world view (WGS84 lon/lat). Prefer a readable continental zoom. */
export const DEFAULT_MAP_CENTER: [number, number] = [20, 20];

/** Higher than a pure world view so land/water context is visible before a trip. */
export const DEFAULT_MAP_ZOOM = 2.4;

export const DEFAULT_MAP_MIN_ZOOM = 0;
export const DEFAULT_MAP_MAX_ZOOM = 20;

/**
 * Fallback attribution if a style omits it.
 * OpenFreeMap styles normally inject OSM attribution into MapLibre automatically.
 */
export const OSM_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors · <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>';
