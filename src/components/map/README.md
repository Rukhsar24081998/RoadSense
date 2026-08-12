# Map UI components

MapLibre map + origin/destination markers + navigation route + road-quality overlay.

| Module      | Role                                                     |
| ----------- | -------------------------------------------------------- |
| `MapScreen` | Map-first shell + overlay trip planner                   |
| `MapCanvas` | Client-only dynamic import (`ssr: false`)                |
| `MapView`   | MapLibre lifecycle; renders GeoJSON only (no score math) |
| `MapLegend` | Compact Good/Moderate/Poor/Unknown legend                |

MapLibre layer stack (above basemap):

```text
roadsense-route-alt-line
roadsense-quality-casing
roadsense-quality-line
roadsense-quality-highlight
roadsense-route-casing
roadsense-route-line
(+ HTML A/B endpoint markers)
```

Quality GeoJSON: `src/lib/quality/toQualityGeoJson.ts` from `RouteQualityAnalysis`.
