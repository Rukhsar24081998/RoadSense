# MapLibre + OpenFreeMap

| Module                       | Role                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| `constants.ts`               | Default camera + OpenFreeMap Liberty style URL + OSM attribution + fallback map background |
| `createMapLibreMap.ts`       | MapLibre factory; configures v6 worker URL then creates map                                |
| `configureMapLibreWorker.ts` | `setWorkerUrl` for Next.js (required — empty worker = blank map)                           |
| `whenStyleReady.ts`          | Shared gate so custom sources/layers are never attached too early                          |
| `routeOverlay.ts`            | Primary/alternate route GeoJSON source + casing/line layers                                |
| `qualityOverlay.ts`          | Quality casing / fill / highlight GeoJSON layers                                           |

**Renderer:** [MapLibre GL JS](https://maplibre.org/)  
**Tiles/style:** [OpenFreeMap](https://openfreemap.org/) public Liberty style (`https://tiles.openfreemap.org/styles/liberty`)

No API key. Custom RoadSense layers are added only after style ready.
