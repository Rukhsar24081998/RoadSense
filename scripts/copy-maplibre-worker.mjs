/**
 * Copy MapLibre v6 worker + shared sibling into public/ for same-origin loading.
 * Required because the worker does: import ... from "./maplibre-gl-shared.mjs"
 */
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "node_modules", "maplibre-gl", "dist");
const outDir = join(root, "public", "maplibre");

const files = ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"];

if (!existsSync(join(dist, "maplibre-gl-worker.mjs"))) {
  console.error("[copy-maplibre-worker] maplibre-gl dist worker not found. Run npm install.");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

for (const file of files) {
  copyFileSync(join(dist, file), join(outDir, file));
}

console.info(`[copy-maplibre-worker] copied ${files.join(", ")} → public/maplibre/`);
