import type * as maplibregl from "maplibre-gl";

/**
 * True when the style JSON is applied and custom sources/layers may be added.
 *
 * Do NOT use `isStyleLoaded()` alone for this: it waits for tiles/glyphs/sprites
 * to finish, which can stay false while the basemap background is already visible.
 * Custom GeoJSON overlays only need the style document to be mutable.
 */
export function isStyleMutable(map: maplibregl.Map): boolean {
  try {
    const style = map.getStyle();
    return Boolean(style && Array.isArray(style.layers));
  } catch {
    return false;
  }
}

/**
 * Run `callback` once custom sources/layers can be attached.
 *
 * - Safe if `load` already fired (does not rely on `map.once("load")` alone).
 * - Safe if the style becomes ready later (`style.load` / `styledata` / poll).
 * - If `callback` returns `false`, keeps waiting (e.g. addSource still threw).
 */
export function whenStyleReady(map: maplibregl.Map, callback: () => void | boolean): () => void {
  let settled = false;
  let pollId: ReturnType<typeof setInterval> | null = null;

  const cleanup = () => {
    map.off("load", attempt);
    map.off("style.load", attempt);
    map.off("styledata", attempt);
    map.off("idle", attempt);
    if (pollId !== null) {
      clearInterval(pollId);
      pollId = null;
    }
  };

  const attempt = () => {
    if (settled) {
      return;
    }
    if (!isStyleMutable(map)) {
      return;
    }

    let result: void | boolean;
    try {
      result = callback();
    } catch {
      // Style may still be mid-swap; keep waiting.
      return;
    }

    if (result === false) {
      return;
    }

    settled = true;
    cleanup();
  };

  map.on("load", attempt);
  map.on("style.load", attempt);
  map.on("styledata", attempt);
  map.on("idle", attempt);
  pollId = setInterval(attempt, 100);
  attempt();

  return () => {
    settled = true;
    cleanup();
  };
}
