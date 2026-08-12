/**
 * MapLibre GL JS v6 requires an explicit worker URL under bundlers.
 * Without it, getWorkerUrl() is "" — vector tiles and GeoJSON never parse,
 * so the basemap stays blank while HTML markers still appear.
 *
 * The worker module imports ./maplibre-gl-shared.mjs as a sibling, so both
 * files must be served from the same same-origin directory (public/maplibre/).
 *
 * @see https://maplibre.org/maplibre-gl-js/docs/ (ESM / setWorkerUrl)
 */
import { setWorkerUrl, getWorkerUrl } from "maplibre-gl";

let configured = false;

export function configureMapLibreWorker(): void {
  if (configured || typeof window === "undefined") {
    return;
  }
  configured = true;

  // Served from /public/maplibre (copied by scripts/copy-maplibre-worker.mjs).
  setWorkerUrl(`${window.location.origin}/maplibre/maplibre-gl-worker.mjs`);

  if (process.env.NODE_ENV !== "production") {
    console.info("MAP_WORKER_DEBUG", {
      workerUrl: getWorkerUrl(),
    });
  }
}
