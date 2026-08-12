# RoadSense datasets

Local **snapshot** evidence for real road-condition observations.

Navigation (map / geocode / OSRM) remains worldwide. Real road-condition evidence is
**geographically bounded** — currently NYC demo corridor only.

**Canonical NYC real-data demo (manual search):** Grand Central Terminal → SoHo.
See [`docs/demo-script.md`](../../docs/demo-script.md) and [`nyc/README.md`](nyc/README.md).
Bokaro → Ranchi remains the canonical **prototype** demo.

## Layout

```text
data/datasets/
  README.md
  nyc/
    README.md
    manifest.json
    pavement-ratings.snapshot.json
    street-condition-potholes.snapshot.json
```

## Rules

- Snapshots are ingested offline — **no runtime SODA calls** during routing.
- Observations become `RoadQualityObservation` with `sourceKind: "dataset"` and `isPrototype: false`.
- Phase 9 fusion produces assessments — datasets do **not** invent RoadSense scores.
- Always preserve attribution and license notes in each region README / manifest.

## Refresh

```bash
node scripts/refresh-nyc-snapshots.mjs
```
