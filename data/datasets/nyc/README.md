# NYC road-condition snapshots

## Coverage

Real road-condition evidence for RoadSense Phase 10 is limited to a **New York City demo corridor** bbox (`west, south, east, north`):

```text
[-74.03, 40.68, -73.96, 40.78]
```

(Geographic filter used when building the Fair/Poor pavement + 311 snapshots.)

Worldwide navigation still works outside this bbox. Outside NYC, this provider returns **no** real observations (prototype fixtures may still apply via the default composition path, clearly labelled).

## Canonical NYC real-data demo

**Grand Central Terminal, New York City → SoHo, New York City**

Use this OD for portfolio / runbook demonstrations of **real** NYC evidence. See [`docs/demo-script.md`](../../../docs/demo-script.md).

It is chosen because the OSRM path stays on local streets that overlap Fair/Poor pavement LineStrings in this snapshot (unlike FDR-heavy Midtown → Lower Manhattan paths, which correctly stay almost entirely unknown).

### What the demo demonstrates

- Real NYC DOT pavement evidence (Fair/Poor surveyed blocks)
- Route-aligned observations under current association rules
- Partial **known vs unknown** coverage (unknown ≠ good)
- Provenance labels (NYC DOT / 311)

### How to read scores

- Journey scores use **only known portions** with overlapping evidence.
- They are **not** a neighborhood-wide “SoHo quality” rating.
- The snapshot is a **partial** Fair/Poor inventory, not complete citywide pavement truth.

The product does **not** hard-code this OD — search any origin/destination as usual.

## Sources

| Role      | Dataset                            | ID          | File                                      |
| --------- | ---------------------------------- | ----------- | ----------------------------------------- |
| Primary   | NYC DOT Street Pavement Ratings    | `6yyb-pb25` | `pavement-ratings.snapshot.json`          |
| Secondary | NYC 311 Street Condition / Pothole | `erm2-nwe9` | `street-condition-potholes.snapshot.json` |

See `manifest.json` for `retrievedAt`, record counts, and attribution.

## Provenance / licensing

- NYC Open Data FAQ: _“There are no restrictions on the use of Open Data.”_
- NYC.gov Terms of Use and Open Data Overview disclaimer still apply (informational; no warranty).
- Attribution: City of New York / NYC DOT / 311.
- Snapshots are **modified subsets** (geographic filter + Fair/Poor pavement filter + field reduction) for the portfolio prototype.

## Normalization versions

- Pavement: `nyc-pavement-1.0.0` — Fair/Poor only (`1 ≤ systemrating < 8`); latest inspection per `oftcode`.
- 311: `nyc-311-pothole-1.0.0` — Street Condition + descriptor Pothole; prefers non-closed; point lat/lon required.

## Refresh (offline only)

```bash
node scripts/refresh-nyc-snapshots.mjs
```

Do **not** call SODA from `/api/route` or client route analysis at runtime.
