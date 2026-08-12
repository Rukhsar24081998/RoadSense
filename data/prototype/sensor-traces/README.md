# Prototype sensor traces

These JSON files are **simulated / demo IMU+GPS traces** for RoadSense Phase 8.

They must **never** be presented as real road-condition observations or confirmed potholes.

## Format

See `docs/architecture/phase-8-passive-observation-design.md`.

Each file includes `isPrototype: true`, a disclosure string, deterministic `baseTimeIso`, and `samples[]`.

`referenceGeometry` is a short synthetic corridor used by unit tests (not a real Bokaro–Ranchi claim).

## Files

| File                 | Scenario                  |
| -------------------- | ------------------------- |
| normal-road.json     | Calm road                 |
| rough-road.json      | Sustained rough stretch   |
| multi-impact.json    | Nearby impact burst       |
| separate-events.json | Two separated impacts     |
| speed-bump.json      | Short bump-like event     |
| noisy.json           | Noisy / tilted phone      |
| irregular.json       | Missing/irregular samples |
| off-route.json       | Anomaly far from corridor |
