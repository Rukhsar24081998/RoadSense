# Prototype road-quality fixtures

These JSON files are **simulated / demo data** for RoadSense Milestone 2 scaffolding.

They must **never** be presented in the product UI as real, live road-condition information.

## Phase 4 shape

Fixtures describe:

1. **Tessellation** — `tessellationMeters` (parameter only; segment identity is meter ranges)
2. **Observations** — evidence templates with `fractionFrom` / `fractionTo`
3. **Assessments** — belief templates with score/band over the same linear reference

The provider converts fractions → meters using the active route’s arc-length, then assigns
observations/assessments onto `RoadSegment`s produced by `segmentizeRoute`.

## Rules

- Always set `"isPrototype": true`
- Prefer deterministic, clearly labelled scenario data
- Do not invent claims about real-world roads
- Replace this provider later via the `RoadQualityProvider` interface

## Files

| File                   | Purpose                                                         |
| ---------------------- | --------------------------------------------------------------- |
| `sample-segments.json` | Phase 4 layered templates for `PrototypeRoadQualityProvider`    |
| `sensor-traces/`       | Phase 8 simulated IMU+GPS traces for passive observation replay |

Phase 5 wires overlays into the map UI; these fixtures alone do not color the map.
Sensor traces produce `RoadQualityObservation` evidence only — they do **not** auto-mutate quality scores.
