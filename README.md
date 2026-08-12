# RoadSense

RoadSense is a **road-quality intelligence layer** on top of a global navigation/mapping system. It helps people understand what the road will be like along a journey — not just how long the trip will take.

This repository includes **Navigation Mode** (Start Journey) on top of the existing route planner and road-quality pipeline: live GPS → route progress → ~800 m look-ahead visual alerts. See [`docs/architecture/next-navigation-design.md`](docs/architecture/next-navigation-design.md).

## Product milestones

1. **Navigation Foundation** — search any origin/destination and see a real route
2. **Road Intelligence Layer** — show labelled prototype road-quality on that route
3. **Route Quality Decision** — compare travel time vs road quality
4. **In-journey Navigation Mode** — Start Journey, progress, look-ahead road alerts (implemented)

See [`docs/architecture/milestones.md`](docs/architecture/milestones.md) and [`docs/implementation-plan.md`](docs/implementation-plan.md).

## Stack (locked)

| Area                | Choice                                                         |
| ------------------- | -------------------------------------------------------------- |
| Frontend            | Next.js, TypeScript, Tailwind CSS                              |
| Map rendering       | MapLibre GL JS                                                 |
| Basemap tiles/style | OpenFreeMap (OSM-derived, no API key)                          |
| Geocoding (Phase 2) | Nominatim / OSM-based                                          |
| Routing (Phase 3)   | OSRM / open router                                             |
| Road quality        | Provider interface; prototype fixtures + NYC snapshot evidence |
| Data                | Prototype JSON worldwide; NYC open-data snapshots in coverage  |
| Deploy              | Vercel-compatible Next.js app                                  |

Details: [`docs/architecture/adr-0001-stack-and-providers.md`](docs/architecture/adr-0001-stack-and-providers.md)

## Architecture layering

```text
UI
 ↓
Navigation / Route Logic
 ↓
Provider Interfaces
 ↓
External Providers / Data Sources
```

- UI must not own road-quality business logic.
- MapLibre / tile usage stays under `src/lib/providers/navigation/maplibre/` (plus thin map UI components).
- Quality sources implement `RoadQualityProvider` and can be replaced later.

## Prerequisites

- Node.js 20+
- npm 10+
- Network access to OpenFreeMap tile/style endpoints (no Mapbox account)

## Local setup

```bash
# 1. Install dependencies
npm install

# 2. Optional: configure app display env
cp .env.example .env.local

# 3. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

No mapping API key is required. Nominatim needs only a descriptive User-Agent (configured server-side).

## Demo scenarios (manual search)

Origins and destinations are **not** hard-coded — search any place worldwide. For portfolio demos, use:

| Demo                        | Origin                                | Destination         | What it shows                                                             |
| --------------------------- | ------------------------------------- | ------------------- | ------------------------------------------------------------------------- |
| **Canonical NYC real-data** | Grand Central Terminal, New York City | SoHo, New York City | Real NYC DOT Fair/Poor pavement + 311 evidence; known vs unknown coverage |
| **Canonical prototype**     | Bokaro                                | Ranchi              | Prototype / simulated quality (unchanged)                                 |

Full runbook: [`docs/demo-script.md`](docs/demo-script.md). NYC snapshot notes: [`data/datasets/nyc/README.md`](data/datasets/nyc/README.md).

## Scripts

| Command                | Purpose                                        |
| ---------------------- | ---------------------------------------------- |
| `npm run dev`          | Local development server                       |
| `npm run build`        | Production build                               |
| `npm run start`        | Serve production build                         |
| `npm run typecheck`    | TypeScript (`tsc --noEmit`)                    |
| `npm run lint`         | ESLint                                         |
| `npm run format`       | Prettier write                                 |
| `npm run format:check` | Prettier check                                 |
| `npm run test`         | Unit tests (Vitest)                            |
| `npm run validate`     | typecheck + lint + format check + test + build |

## Environment variables

See [`.env.example`](.env.example).

| Variable                    | Purpose                                               |
| --------------------------- | ----------------------------------------------------- |
| `NEXT_PUBLIC_APP_NAME`      | App display name                                      |
| `NEXT_PUBLIC_APP_ENV`       | Environment label                                     |
| `NOMINATIM_BASE_URL`        | Nominatim endpoint (switchable without client update) |
| `NOMINATIM_USER_AGENT`      | Required app identification for Nominatim             |
| `NOMINATIM_MIN_INTERVAL_MS` | Server throttle (~1 req/s policy)                     |
| `NOMINATIM_CACHE_TTL_MS`    | In-process cache TTL for identical queries            |
| `NOMINATIM_DEFAULT_LIMIT`   | Default search result limit                           |
| `OSRM_BASE_URL`             | OSRM endpoint (demo by default; switchable)           |
| `OSRM_PROFILE`              | Routing profile (`driving` default)                   |
| `OSRM_USER_AGENT`           | App identification for OSRM requests                  |
| `OSRM_MIN_INTERVAL_MS`      | Server throttle (~1 req/s policy)                     |
| `OSRM_CACHE_TTL_MS`         | In-process cache TTL for identical routes             |

No Mapbox token or Nominatim API key is required.

## Repository layout

```text
src/
  app/                      # Next.js App Router (+ /api/geocode/search, /api/route)
  components/map/           # Map UI
  components/navigation/    # Navigation Mode HUD
  components/search/        # Place search panel
  components/routing/       # Trip planner (origin/destination/route)
  lib/
    config/                 # Environment helpers
    navigation/             # Progress, look-ahead, AlertMemory, session hook
    search/                 # Debounce + search controller
    routing/                # Trip validation, formatters, route planner hook
    providers/
      geolocation/          # Browser Geolocation abstraction
      navigation/maplibre/  # MapLibre + OpenFreeMap
      navigation/nominatim/ # Nominatim geocoding (server)
      navigation/osrm/      # OSRM routing (server)
      roadQuality/          # Quality provider interface + prototype
    quality/                # Segmentize, observations, assessments, aggregate
  types/                    # Shared domain types
```

## Current phase vs later work

**Navigation Mode (current milestone):** Start Journey → browser geolocation → snap to existing route geometry → progressMeters → look-ahead on `JourneyQualitySection` → visual poor/moderate alerts. Planning mode unchanged for route search/compare/summary.

**Not yet:** TTS, auto-reroute, community reports while driving, CV/AI, OSM way matching, PostGIS, native sensors

## Attribution & licensing

- Map data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL)
- Basemap hosting/style: [OpenFreeMap](https://openfreemap.org/) (public instance; attribution required; commercial use allowed; donations appreciated)
- Renderer: [MapLibre GL JS](https://maplibre.org/)

The map UI enables MapLibre attribution controls and includes an explicit OSM attribution string.

Routing uses the public OSRM demo server for prototype traffic only (see ADR). Do not treat it as production infrastructure.
