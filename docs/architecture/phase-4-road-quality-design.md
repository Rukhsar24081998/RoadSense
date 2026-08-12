# Phase 4 — Road Quality Data Model & Route Segmentation

**Status:** Approved for implementation  
**Date:** 2026-08-09  
**Related:** [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md), [`../ProblemStatement.md`](../ProblemStatement.md), [`../implementation-plan.md`](../implementation-plan.md)

---

## Objective

Introduce the foundation for RoadSense’s Road Quality Intelligence Layer:

```text
Route (OSRM RouteSummary)
  → RoadSegment[]
  → RoadQualityObservation[]
  → RoadQualityAssessment[]
  → RouteQualityAnalysis
```

Phase 4 is **types, segmentation, fixtures, and provider contracts only**.  
No MapLibre quality overlay (Phase 5). No OSM way matching. No PostGIS.

---

## Layer separation

| Concept                    | Question it answers                            |
| -------------------------- | ---------------------------------------------- |
| **RoadSegment**            | What physical stretch of _this_ route is this? |
| **RoadQualityObservation** | What evidence exists about condition?          |
| **RoadQualityAssessment**  | What does RoadSense currently believe?         |
| **RouteQualityAnalysis**   | What does that mean for the whole journey?     |

Do **not** collapse observations or assessments into `RoadSegment`.

---

## RoadSegment (MVP)

| Field          | Required | Notes                                                  |
| -------------- | -------- | ------------------------------------------------------ |
| `id`           | yes      | Derived from route + meter range, **not** chunk index  |
| `routeId`      | yes      | Scopes identity to the active journey                  |
| `fromMeters`   | yes      | Inclusive start along route                            |
| `toMeters`     | yes      | Exclusive/end along route (segment length = to − from) |
| `geometry`     | yes      | Valid LineString coordinates for the span              |
| `lengthMeters` | yes      | `toMeters - fromMeters` (geometry-derived)             |
| `source`       | yes      | `route_derived` for Phase 4                            |

### Deferred (do not add yet)

Road name, classification, surface, OSM `networkRef`, lanes, elevation.

### Why not chunk numbers as IDs?

Equal-length tessellation (~500 m) is only a **presentation/scoring parameter**. Chunk indices change when OD, geometry density, or target length change. **Linear reference** (`fromMeters` → `toMeters`) is the association key.

Suggested id pattern:

```text
`${routeId}:${Math.round(fromMeters)}-${Math.round(toMeters)}`
```

---

## Linear referencing & segmentation

1. Compute cumulative arc length along the route polyline (haversine).
2. Tessellate at a target length (prototype default: 500 m).
3. Interpolate boundary positions when they fall between vertices.
4. Emit one `RoadSegment` per meter range with sliced geometry.

OSRM overview geometry supports this. It does **not** provide durable real-world road IDs.

---

## RoadQualityObservation

Evidence row (not belief):

- `id`, `kind`, `severity`, `summary`
- `location` and/or `corridor` (optional)
- optional `fromMeters` / `toMeters` (route-relative association)
- `sourceKind` (`prototype` | `community` | `dataset` | `vision` | `sensor`)
- `sourceLabel`, `observedAt`, `trust` (0–1), `isPrototype`
- optional `segmentId` after assignment

Future community / vision / sensor / dataset producers share this shape. Phase 4 only emits **prototype** observations.

---

## RoadQualityAssessment

Belief about one segment:

- `segmentId`
- `score` (0–100, or `null` when unknown)
- `band` (`good` | `moderate` | `poor` | `unknown`)
- `confidence`, `freshness`
- `observationIds[]`
- `sources[]`
- `qualityModelVersion`
- `method` (e.g. `prototype_template`)

Prototype scoring is **deterministic and simple**: fixture templates supply score/band for meter (or fraction) ranges; observations are linked by overlapping ranges. No sophisticated fusion yet.

---

## RouteQualityAnalysis

Journey aggregate built from segments + assessments (+ observations for provenance):

- length-weighted score / band
- exposure meters by band
- `segments`, `observations`, `assessments`
- `isPrototype`, `explanation`, `qualityModelVersion`
- confidence / freshness / sources

---

## Prototype association (hybrid MVP)

**Primary:** route-relative meter ranges (fractions in fixtures convert via route length).  
**Extensible:** spatial snap → linear reference → segment (helper reserved; not OSM).  
**Deferred:** OSM way IDs, Overpass, PostGIS.

Prototype/synthetic data must always set `isPrototype: true` and never claim live road conditions.

---

## MapLibre boundary

Keep `roadsense-route` as the navigation line. Phase 5 adds a **separate** quality source/layer. Phase 4 does not recolor the map.

---

## Future migration

```text
route_derived segments
  → optional networkRef (OSM way) via map matching
  → PostGIS tables for segments + observations
  → multi-source assessment fusion (Phase 13)
```

Adding a new evidence source = new Observation producer + assessment weights — not a new segment model.

---

## Out of scope (Phase 4)

Map overlay, colored segments, community reporting, CV, sensors, GPS tracking, OSM API, PostGIS/Postgres, AI, route comparison, navigation alerts.
