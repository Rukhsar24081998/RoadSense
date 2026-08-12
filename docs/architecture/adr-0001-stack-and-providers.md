# ADR-0001 — Stack and provider architecture

**Status:** Accepted (mapping provider amended 2026-08-09)  
**Date:** 2026-08-09  
**Phase:** 0–1 — Project setup & global map  
**Related:** [`../ProblemStatement.md`](../ProblemStatement.md), [`../implementation-plan.md`](../implementation-plan.md)

---

## Context

RoadSense is a road-quality intelligence layer on top of a global navigation/mapping system. The product must:

- Work for arbitrary origins and destinations (not hard-coded geographies)
- Show real routes from a mapping/routing provider
- Attach road-quality information through a swappable data layer
- Start simple (JSON fixtures) and remain deployable on Vercel
- Avoid premature infrastructure (databases, Docker, separate API frameworks, ML stacks)
- Prefer an open/free mapping stack that does **not** require a paid account or payment method for portfolio/prototype use

This ADR locks the decisions required for Phase 0–1 and the planned Phase 2–3 providers.

---

## Decisions

### 1. Frontend: Next.js + TypeScript + Tailwind CSS

**Decision:** Use the Next.js App Router (Next.js 16) with TypeScript and Tailwind CSS v4.

**Why:**

- Fast iteration for a map-centric web MVP
- First-class Vercel deployment compatibility
- Strong TypeScript ergonomics for shared domain types (places, routes, quality)
- Tailwind keeps Phase 0 styling lightweight without a heavy design system

**Consequences:**

- Web-first MVP (native mobile deferred)
- Prefer React Server Components where appropriate; map/GPS UI will be client components later

---

### 2. Mapping: open stack (MapLibre + OSM-derived tiles) — amended

**Supersedes:** earlier decision to use Mapbox as the sole MVP mapping provider.

**Decision:** Use an open/free mapping stack for the MVP:

| Concern                  | Provider                                                       | Phase       |
| ------------------------ | -------------------------------------------------------------- | ----------- |
| Map rendering            | **MapLibre GL JS**                                             | 1 (current) |
| Basemap tiles / style    | **OpenFreeMap** public instance (OSM-derived vector tiles)     | 1 (current) |
| Geocoding / place search | **Nominatim** (or equivalent OSM-based geocoder)               | 2           |
| Directions / routing     | **OSRM** public demo (`router.project-osrm.org`) for prototype | 3           |
| Map matching             | Open/OSRM-compatible options if needed                         | later       |

**Why OpenFreeMap for Phase 1 tiles/style:**

- Public instance is free: no registration, no API keys, no payment method
- Commercial use allowed; project is open source (MIT); map data from OpenStreetMap
- Serves MapLibre-compatible style URLs (e.g. `https://tiles.openfreemap.org/styles/liberty`)
- Suitable for a small portfolio prototype; prefer donations/self-host if traffic grows
- Avoids `tile.openstreetmap.org` direct usage, which OSM’s tile usage policy discourages for app-like heavy clients

**Why not Mapbox:**

- Requires account/payment method for continued access beyond free trial limits
- Not viable for this project’s constraints

**Consequences:**

- MapLibre-specific code lives under `src/lib/providers/navigation/maplibre/`
- Application UI depends on `NavigationProvider` / normalized types (`Place`, `RouteSummary`), not MapLibre/OSRM SDK types
- **No map API key** is required for Phase 1
- Must display OpenStreetMap attribution (and style-provided attribution)
- Respect Nominatim/OSRM usage policies when those phases begin (rate limits, User-Agent, caching)

**Phase boundary:** Phase 1 = MapLibre map. Phase 2 = Nominatim place search. Phase 3 = OSRM routing (proxied, throttled, cached; demo endpoint only).

### OSRM demo endpoint limitations (Phase 3)

Default base URL: `https://router.project-osrm.org`

Documented constraints from the OSRM demo-server wiki:

- Reasonable, non-commercial / showcase use
- Do not exceed ~1 request per second
- No uptime, latency, or data-freshness guarantees
- Not appropriate for production traffic

RoadSense mitigations: server proxy, identifying User-Agent, throttle + cache, configurable `OSRM_BASE_URL`, explicit user-triggered route requests only.

---

### 3. Road quality: modular `RoadQualityProvider` interface

**Decision:** All road-quality reads go through `RoadQualityProvider`.

```text
UI
 ↓
Navigation / Route Logic
 ↓
Provider Interfaces
 ↓
External Providers / Data Sources
```

**Why:**

- UI must not embed road-quality business logic or source-specific assumptions
- Sources will evolve: prototype → community → datasets → vision → sensors
- Route analysis and comparison should keep working when the source changes

**Initial implementation:**

- `PrototypeRoadQualityProvider` backed by clearly labelled JSON fixtures in `data/prototype/`
- Fixtures always set `isPrototype: true`
- UI (when built) must label prototype/simulated data and never present it as live conditions

**Not implemented yet:**

- Community reports provider
- Open/geographic dataset provider
- Computer vision provider
- Sensor-derived roughness provider

---

### 4. Initial data: JSON fixtures only

**Decision:** Persist and load prototype quality data as JSON files in-repo. No database in Phase 0–MVP foundation.

**Why:**

- Validates UX and architecture before investing in storage
- Keeps Vercel deployment simple
- Avoids fabricating a “live global dataset” illusion via heavy infra

**Explicitly deferred (do not introduce until a phase requires them):**

| Technology                          | Reconsider when                                                                        |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| PostgreSQL                          | Community reports or durable multi-user persistence (≈ Phase 9)                        |
| PostGIS                             | Spatial queries / dataset joins outgrow JSON + simple indexing (≈ Phase 10)            |
| Redis                               | Caching, rate limiting, or session needs appear under real traffic                     |
| Vector database                     | Vision embeddings / similarity search becomes a real requirement (≈ Phase 11+)         |
| Docker                              | Local multi-service complexity appears (DB + workers); not needed for Next.js-only MVP |
| Separate FastAPI (or other) backend | Long-running ingest, ML workers, or non-TS services are required                       |
| AI/ML infrastructure                | Vision/sensor pilots start (Phases 11–12); not part of navigation foundation           |
| Self-hosted tile server             | OpenFreeMap public instance becomes unsuitable (traffic, SLA, or offline needs)        |

---

### 5. Deployment: Vercel-compatible

**Decision:** Keep the app deployable as a standard Next.js project on Vercel.

**Why:**

- Matches the chosen frontend
- Avoids custom servers and containers for the MVP
- Environment variables via Vercel project settings when secrets appear later (never commit secrets)

**Consequences:**

- Prefer serverless-friendly patterns
- No required Docker/Compose for local or production MVP
- Future workers (ingest, CV) may live outside the Next.js app when introduced

---

### 6. Domain conventions (locked early)

| Topic                  | Decision                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| Coordinates            | WGS84 (`lat` / `lng` or `lon` / `lat` as documented per type)                                  |
| Quality score          | 0–100 (higher is better)                                                                       |
| Quality bands          | `good` / `moderate` / `poor` / `unknown`                                                       |
| Segment strategy (MVP) | Arc-length linear reference (`fromMeters`→`toMeters`); tessellation length is a parameter only |
| Geography              | No hard-coded city pairs; demos may _illustrate_ places but core flow is global                |

---

## Product milestones (implementation framing)

### Milestone 1 — Navigation Foundation (Phases 1–3)

A user can open RoadSense, search for **any** origin and destination supported by the open geocoding/routing stack, and see a real route with distance and ETA. Not hard-coded to Bokaro, Ranchi, or any single region.

### Milestone 2 — Road Intelligence Layer (Phases 4–6)

A real route can be segmented and overlaid with road-quality information from the `RoadQualityProvider` (initially prototype JSON, clearly labelled).

### Milestone 3 — Route Quality Decision (Phase 7)

Users can compare travel time against road quality across alternate routes and choose consciously — RoadSense must not blindly force the smoother route.

---

## Architecture sketch

```text
src/
  app/                         # Next.js routes (UI shell)
  components/                  # UI only — no provider SDK lock-in
  lib/
    config/                    # env & app config
    providers/
      navigation/              # NavigationProvider interface
        maplibre/              # MapLibre + OpenFreeMap isolation (Phase 1)
      roadQuality/             # RoadQualityProvider interface
        prototype/             # PrototypeRoadQualityProvider + fixtures schema
  types/                       # Shared domain types
data/
  prototype/                   # Labelled JSON fixtures only
docs/
  architecture/                # ADRs
```

---

## Rejected alternatives (for now)

| Alternative                                            | Why rejected                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------- |
| Mapbox (amended out)                                   | Payment method / paid account required — not viable for this project |
| Building our own map/router                            | Out of scope; high cost; product is intelligence, not basemap        |
| Hitting `tile.openstreetmap.org` directly from the app | Discouraged by OSM tile usage policy for general app traffic         |
| Postgres from day one                                  | Premature; fixtures suffice for prototype quality                    |
| Starting with computer vision                          | Violates plan: navigation + quality architecture first               |
| Hard-coded Bokaro → Ranchi demo as core flow           | Violates global product requirement                                  |

---

## Follow-ups

1. Phase 1 (done): MapLibre + OpenFreeMap global map, OSM attribution
2. Phase 2: Nominatim (or equivalent) behind `GeocodingProvider` — respect usage policy
3. Phase 3: OSRM (or equivalent) behind `RoutingProvider`
4. Phase 4 (done): layered road-quality model + arc-length segmentation — [`phase-4-road-quality-design.md`](./phase-4-road-quality-design.md)
5. Phase 5 (done): prototype quality overlay on dedicated MapLibre source/layer + trip summary
6. Phase 6 (done): journey-quality insight — [`phase-6-journey-quality-design.md`](./phase-6-journey-quality-design.md)
7. Phase 7: route comparison (time vs quality)
8. Revisit deferred data/infra tech only at the phases listed above
