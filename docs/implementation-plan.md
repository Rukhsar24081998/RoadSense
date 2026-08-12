# RoadSense — Phase-Wise Implementation Plan

> **Status:** Planning document only. No application code should be written until Phase 0 begins.  
> **Source of truth for product intent:** [`ProblemStatement.md`](./ProblemStatement.md)

---

## 1. Product Goal

RoadSense is a **road-quality intelligence layer** on top of a global navigation/mapping system.

It helps users:

1. Search for any origin and destination.
2. See a real navigation route on a global map.
3. See road-quality information associated with that route.
4. Understand upcoming poor / moderate / good road sections.
5. Compare routes using **travel time and road quality**.
6. Receive **passive** road-condition information during navigation without manually photographing the road while driving.

RoadSense is **not**:

- A pothole-reporting app as the primary product
- A replacement for global mapping/navigation infrastructure
- An autonomous driving or vehicle-control system
- A claim of worldwide live road-quality coverage from day one

**North-star outcome:** Make road condition as understandable and actionable as travel time.

---

## 2. Architecture Evolution

RoadSense should evolve in layers. Early phases validate the navigation UX and road-quality _presentation_; later phases replace mocked data sources without rewriting the product surface.

```text
┌─────────────────────────────────────────────────────────────────┐
│                        Client (Web / Mobile)                     │
│  Map · Search · Route UI · Quality Overlay · Alerts · Compare   │
└───────────────────────────────▲─────────────────────────────────┘
                                │ HTTP / WebSocket (later)
┌───────────────────────────────┴─────────────────────────────────┐
│                         API Gateway / BFF                        │
│     routes · geocode proxy · quality-on-route · compare · auth   │
└───────────────▲───────────────────────────▲─────────────────────┘
                │                           │
┌───────────────┴──────────┐   ┌────────────┴─────────────────────┐
│   Navigation Providers    │   │   Road-Quality Intelligence       │
│  Map SDK · Geocoding ·    │   │  Segment store · Scoring engine   │
│  Directions / Routing ·   │   │  Evidence fusion · Freshness      │
│  Map matching (later)     │   │  Confidence · Alerts              │
└──────────────────────────┘   └────────────▲─────────────────────┘
                                            │
                     ┌──────────────────────┼──────────────────────┐
                     │                      │                      │
              ┌──────┴──────┐      ┌────────┴────────┐    ┌───────┴────────┐
              │ Prototype / │      │ Community +     │    │ CV / Sensors / │
              │ synthetic   │      │ open datasets   │    │ experimental   │
              │ (labelled)  │      │ (V1+)           │    │ (future)       │
              └─────────────┘      └─────────────────┘    └────────────────┘
```

### Evolution stages

| Stage      | What is real                                                                                    | What is mocked / synthetic                                  | Goal                                        |
| ---------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------- |
| **MVP**    | Global map, geocoding, routing, location                                                        | Road-quality segments & scores (clearly labelled demo data) | Validate “quality on a real route” UX       |
| **V1**     | Above + quality metrics, comparison, passive alerts, community reports, selective open datasets | CV, sensors, advanced personalization                       | Useful decision support with mixed evidence |
| **Future** | Multi-source fusion, personalization, richer validation                                         | —                                                           | Continuously improving intelligence layer   |

### Architectural principles

1. **Do not build a mapping engine.** Use a commercial or open mapping provider for tiles, geocoding, and directions.
2. **Keep data sources modular.** Road quality is produced behind a provider interface so synthetic → community → datasets → CV → sensors can be swapped or composed.
3. **Route-aware, not marker-first.** Quality attaches to route segments, not a disconnected pin dump.
4. **Confidence and freshness are first-class fields**, even when early scores are demo-only.
5. **Prefer simple MVP solutions.** No premature ML pipelines, microservices sprawl, or custom map renderer.
6. **Global by design.** No hard-coded city pairs (e.g. Bokaro → Ranchi). Demo scenarios may _illustrate_ regions but the product path must accept arbitrary places.

### What should be real vs mocked initially

| Component                         | MVP                             | Notes                              |
| --------------------------------- | ------------------------------- | ---------------------------------- |
| Map rendering                     | **Real**                        | Provider SDK                       |
| Geocoding / place search          | **Real**                        | Provider API                       |
| Directions / route geometry       | **Real**                        | Provider API                       |
| Device / browser location         | **Real** (with permission)      | Fallback: manual origin            |
| Road segment geometry along route | **Derived real**                | Sampled/split from route polyline  |
| Road-quality scores & hazards     | **Mock / synthetic (labelled)** | Replaceable provider               |
| Route comparison ranking          | **Real logic on mock data**     | Same API later with real evidence  |
| Navigation voice guidance         | **Optional / provider**         | Not required for MVP               |
| Auth                              | **Mock or deferred**            | Needed before community write APIs |
| CV / sensors                      | **Out of MVP/V1 core**          | Experimental later                 |

---

## 3. Phase-by-Phase Implementation Plan

---

### Phase 0 — Project setup & architecture

#### 1. Objective

Establish a maintainable repository, tooling, environment configuration, coding conventions, and the core architectural decisions needed before product features begin.

#### 2. User-facing outcome

No end-user product yet. The team can run a blank app shell locally with documented setup.

#### 3. Technical work

- Choose target platform for MVP (recommendation: **web app first** for faster map/routing iteration; mobile wrapper later if needed).
- Choose stack (recommendation below in §9).
- Initialize frontend app, lint/format, env config, folder structure.
- Decide mapping provider, routing provider, and backend shape (BFF vs frontend-only for early phases).
- Document ADR-style decisions: provider choice, coordinate system (WGS84), quality score scale (0–100), quality bands.
- Set up secrets handling (`.env.example`, never commit keys).
- Define CI baseline (install, lint, typecheck, unit tests).

#### 4. Files/components

```text
/
├── apps/web/                 # or src/ if single-package
├── packages/shared/          # optional shared types (later)
├── docs/
│   ├── ProblemStatement.md
│   ├── implementation-plan.md
│   └── architecture/
│       └── adr-0001-stack-and-providers.md
├── .env.example
├── README.md
└── package.json / lockfile
```

Likely modules: `src/app`, `src/components`, `src/lib/config`, `src/lib/providers`, `src/types`.

#### 5. Dependencies

None (project start).

#### 6. Acceptance criteria

- App boots locally with documented commands.
- Environment variables documented; no secrets in git.
- Architecture decisions recorded (map provider, MVP scope boundary).
- Lint/typecheck pass on empty shell.

#### 7. Testing

- Smoke: `dev` and `build` succeed.
- CI pipeline runs on a sample PR.

#### 8. Risks / unknowns

- Provider pricing and free-tier limits may force early API-key strategy.
- Web vs mobile choice affects map SDK APIs and location permissions.
- Over-scoping Phase 0 with unnecessary infra (k8s, multi-region, etc.).

---

### Phase 1 — Global map integration

#### 1. Objective

Integrate the mapping provider and render a working global interactive map.

#### 2. User-facing outcome

User opens RoadSense and sees a pan/zoomable world map with stable load performance.

#### 3. Technical work

- Integrate map SDK (tiles, controls, attribution).
- Configure default camera (world or user-region fallback).
- Handle map load errors and missing API keys gracefully.
- Ensure mobile and desktop layout for full-bleed map canvas.
- Comply with provider attribution and ToS.

#### 4. Files/components

- `src/components/map/MapView.tsx`
- `src/components/map/MapControls.tsx`
- `src/lib/map/mapProvider.ts`
- `src/styles/map.css` (or equivalent)
- Provider script/loader utilities

#### 5. Dependencies

Phase 0 complete; mapping API key available.

#### 6. Acceptance criteria

- Interactive global map renders without hard-coded city lock-in.
- Zoom/pan works; attribution visible.
- Clear error state when API key missing/invalid.

#### 7. Testing

- Manual: load map on desktop and mobile viewport.
- Automated: component smoke test with mocked map SDK if feasible.
- Verify no console hard failures on cold load.

#### 8. Risks / unknowns

- Map SDK bundle size and performance on low-end devices.
- Key restriction (HTTP referrer / domain) misconfiguration in preview environments.
- Licensing: display/attribution requirements.

---

### Phase 2 — Search & geocoding

#### 1. Objective

Allow users to search for arbitrary origins and destinations and convert them into coordinates.

#### 2. User-facing outcome

User can type place names / addresses for origin and destination worldwide and select results.

#### 3. Technical work

- Place autocomplete or search UI (debounce, keyboard nav, loading/empty states).
- Geocoding API integration (forward geocode).
- Reverse geocode for “use current location” label (optional but useful).
- Normalize result model: `{ id, label, lat, lng, country?, bbox? }`.
- Rate-limit awareness and client-side caching of recent searches.
- Prefer proxying geocode through a thin backend later if keys must stay server-side; frontend-direct acceptable only if provider allows and keys are restricted.

#### 4. Files/components

- `src/components/search/PlaceSearchInput.tsx`
- `src/components/search/SearchPanel.tsx`
- `src/lib/geocoding/geocodingClient.ts`
- `src/types/place.ts`
- Optional: `server/api/geocode.ts` (BFF)

#### 5. Dependencies

Phase 1 (map exists to preview selected pins).

#### 6. Acceptance criteria

- Arbitrary global places resolve to coordinates (not limited to one country/city pair).
- Selecting origin/destination drops markers / recenters appropriately.
- Invalid/no-results handled clearly.
- Current location can set origin when permission granted (or graceful denial).

#### 7. Testing

- Unit: debounce, result mapping, error handling.
- Manual: search cities across continents; ambiguous names; non-ASCII place names.
- Rate-limit behavior under rapid typing.

#### 8. Risks / unknowns

- Geocoding quality varies by region.
- Cost/rate limits on autocomplete.
- Privacy: storing search history locally vs server.

---

### Phase 3 — Routing & navigation foundation

#### 1. Objective

Generate real routes, display route geometry, distance, ETA, and (where available) current location context.

#### 2. User-facing outcome

User picks origin → destination, sees a real route polyline, distance, duration, and basic trip summary. Optionally starts a simple “follow route” navigation mode with live location.

#### 3. Technical work

- Directions/routing API integration (driving profile default).
- Request alternate routes if provider supports them (needed later for comparison; fetch now or in Phase 7).
- Decode/store polyline; fit bounds to route.
- Display distance, ETA, and basic maneuver list (optional for MVP UI).
- Live location watch during “active journey” mode.
- Error cases: no route, network failure, permission denied.
- Abstract `RoutingProvider` interface for swappability.

#### 4. Files/components

- `src/lib/routing/routingClient.ts`
- `src/lib/routing/polyline.ts`
- `src/components/route/RouteLayer.tsx`
- `src/components/route/RouteSummary.tsx`
- `src/components/nav/ActiveNavigationBar.tsx`
- `src/types/route.ts`
- Optional BFF: `server/api/directions.ts`

#### 5. Dependencies

Phases 1–2.

#### 6. Acceptance criteria

- Real routes for arbitrary global OD pairs (where roads exist).
- Route geometry rendered accurately on the map.
- Distance and ETA shown.
- Active mode updates user position when permission granted.
- No hard-coded demo corridor required for core flow.

#### 7. Testing

- Manual: short urban, long highway, cross-city, unreachable destinations.
- Unit: polyline decode, duration/distance formatting.
- Integration: mocked directions API responses.

#### 8. Risks / unknowns

- Directions API cost scales with usage.
- Alternate-route availability differs by provider/region.
- Background location on mobile browsers is limited; set expectations for web MVP.
- Safety: discourage heavy interaction while driving (large tap targets, glanceable UI).

---

### Phase 4 — Road-quality data model

#### 1. Objective

Design the domain model for road segments, quality, hazards, observations, confidence, and freshness—independent of any single data source.

#### 2. User-facing outcome

No major UX change yet. Internal contracts exist so UI and services can integrate against stable types.

#### 3. Technical work

- Define entities and enums:
  - `RoadSegment` (id, geometry or start/end along route, length_m, optional OSM/way refs later)
  - `RoadQualityAssessment` (score 0–100, band, confidence, freshness, sources[])
  - `Hazard` / `RoadIssue` (type, severity, geometry/point, reported_at)
  - `Observation` (source type, payload ref, timestamp, trust weight)
  - `EvidenceSource` (`prototype` | `community` | `dataset` | `vision` | `sensor` | …)
- Define route-analysis DTOs: segment qualities along a route, aggregates, explanations.
- Decide persistence: start with JSON fixtures + in-memory; design schema for Postgres/PostGIS (or equivalent) without requiring full DB in MVP if unnecessary.
- Document score bands (e.g. Good / Moderate / Poor) as product copy, not immutable science.
- Version the schema (`quality_model_version`).

#### 4. Files/components

- `src/types/roadQuality.ts`
- `docs/architecture/road-quality-model.md`
- `server/db/schema.sql` or ORM models (if backend introduced)
- `packages/shared/src/roadQuality.ts` (if monorepo)
- Fixture folder: `data/prototype/` (empty until Phase 5)

#### 5. Dependencies

Phase 3 strongly recommended (so segmentization matches real route geometry). Can start in parallel after Phase 0 for types-only work.

#### 6. Acceptance criteria

- Documented model covering segment, quality, hazard, observation, confidence, freshness.
- TypeScript (or shared) types compile and are used by at least one stub service.
- Clear distinction between **route geometry** (from navigator) and **quality evidence** (from RQ layer).

#### 7. Testing

- Unit tests for band mapping, freshness decay helpers (even if stubbed).
- Schema validation tests for fixture JSON.

#### 8. Risks / unknowns

- Matching quality data to provider polylines without stable global segment IDs is hard.
- Over-modeling early (full graph DB) vs under-modeling (only route-relative segments).
- **Recommendation:** MVP uses **route-relative segments** (slice polyline into N-meter chunks); later map-match to durable network IDs.

---

### Phase 5 — Prototype road-quality layer

#### 1. Objective

Create clearly labelled demo/synthetic road-quality data and display it as an overlay on real routes.

#### 2. User-facing outcome

On a real route, the user sees color-coded road-quality sections and a visible **“Demo / prototype data”** label. They understand where along the journey roads are good/moderate/poor—without mistaking it for live global truth.

#### 3. Technical work

- Implement `PrototypeRoadQualityProvider` that:
  - Accepts a route polyline
  - Segments it (fixed length or curvature-aware simple split)
  - Assigns synthetic scores via deterministic rules (e.g. seeded noise, scripted scenarios)
- Render segmented polyline coloring (good/moderate/poor).
- Legend + prototype disclaimer in UI (non-removable for synthetic sources).
- Optional: scripted demo scenarios for presentations (still global-capable under the hood).
- **Do not fabricate claims of real-world conditions.**

#### 4. Files/components

- `src/lib/quality/providers/prototypeProvider.ts`
- `src/lib/quality/segmentizeRoute.ts`
- `src/components/quality/QualityRouteLayer.tsx`
- `src/components/quality/QualityLegend.tsx`
- `src/components/quality/PrototypeDataBanner.tsx`
- `data/prototype/scenarios/*.json`
- `server/api/quality-on-route.ts` (optional BFF)

#### 5. Dependencies

Phases 3–4.

#### 6. Acceptance criteria

- Real routes show quality overlays from the prototype provider.
- Demo data is unmistakably labelled in UI.
- Works for arbitrary OD pairs (synthetic generation must be route-based, not city hard-coded).
- Provider interface allows swapping implementation later.

#### 7. Testing

- Unit: segmentization length sums ≈ route length; deterministic seeds stable.
- Visual QA: color contrast, legend, disclaimer on mobile.
- Regression: disabling prototype provider fails closed with empty/unknown quality, not fake “perfect roads” silently.

#### 8. Risks / unknowns

- Users may still misread demo data as real—mitigate with persistent labelling.
- Color accessibility (red/green) needs patterns or labels, not color alone.
- Performance of many polyline segments on long journeys.

---

### Phase 6 — Road-quality route analysis

#### 1. Objective

Calculate route-level road-quality metrics and explain poor-road exposure in human terms.

#### 2. User-facing outcome

User sees a route summary like:

- Road quality score (e.g. 51/100)
- km of poor / moderate / good road
- Count of hazard clusters (from prototype hazards)
- Short explanation of what drives the score
- Confidence / freshness summary (“Based on prototype data”)

#### 3. Technical work

- Aggregation service: weighted average by segment length; exposure metrics.
- Explanation builder (templated, not LLM-required).
- UI cards/panels for metrics (secondary viewport—not cluttering hero map unnecessarily).
- API: `POST /quality/analyze-route` with polyline → analysis DTO.
- Keep scoring transparent and versioned.

#### 4. Files/components

- `src/lib/quality/analyzeRoute.ts`
- `src/lib/quality/scoring.ts`
- `src/lib/quality/explain.ts`
- `src/components/quality/RouteQualitySummary.tsx`
- `src/components/quality/ExposureBreakdown.tsx`
- Tests under `src/lib/quality/__tests__/`

#### 5. Dependencies

Phase 5.

#### 6. Acceptance criteria

- Every analyzed route returns score, band, exposure breakdown, and source/freshness metadata.
- Metrics update when route changes.
- Explanations remain accurate for prototype data and state data provenance.

#### 7. Testing

- Unit tests for aggregations and edge cases (zero-length, single segment, all-good).
- Snapshot/Golden tests for explanation strings.
- Manual UX review for glanceability.

#### 8. Risks / unknowns

- Scoring methodology will change; version it early.
- Communicating uncertainty without overwhelming users.
- Avoid implying scientific precision for demo scores.

---

### Phase 7 — Route comparison

#### 1. Objective

Allow users to compare fastest vs better-road routes and understand the time/road-quality trade-off.

#### 2. User-facing outcome

User can view at least two route options (when available), each with ETA and road-quality metrics, and choose consciously—e.g. “7 minutes longer, substantially better roads.”

#### 3. Technical work

- Request alternate routes from directions provider when available.
- Run quality analysis on each candidate.
- Ranking modes: `fastest`, `balanced`, `best_roads` (simple weighted score; keep weights configurable).
- Comparison UI: side-by-side or selectable route cards; highlight trade-off sentence.
- Fallback when provider returns only one route: explain that alternatives are unavailable.
- Do **not** auto-force the smoothest route; default remains informed choice (product principle 8.5).

#### 4. Files/components

- `src/lib/routing/alternates.ts`
- `src/lib/quality/compareRoutes.ts`
- `src/components/compare/RouteComparePanel.tsx`
- `src/components/compare/TradeoffCallout.tsx`
- `src/state/tripPlannerStore.ts` (or equivalent)

#### 5. Dependencies

Phases 3 and 6 (routing + analysis). Alternates support may require Phase 3 extension.

#### 6. Acceptance criteria

- When ≥2 routes exist, user sees time vs quality comparison.
- Selecting a route updates map highlight and summary.
- Trade-off copy is generated from real deltas (minutes, score, poor-km).
- Single-route regions degrade gracefully.

#### 7. Testing

- Unit: comparison ranking, trade-off text, tie-breaking.
- Manual: corridors known to yield alternates vs constrained rural paths.
- Analytics hooks ready (even if no backend yet) for “better-road adoption.”

#### 8. Risks / unknowns

- Many regions lack meaningful alternates.
- “Better roads” on synthetic data can look arbitrary—use scenario fixtures for demos.
- Ranking weights are product-sensitive; keep them explicit and tunable.

---

### Phase 8 — Passive navigation alerts

#### 1. Objective

During an active journey, determine upcoming road-quality issues and surface useful warnings without requiring manual interaction.

#### 2. User-facing outcome

While navigating, the user receives glanceable upcoming alerts (e.g. “Poor road in 800 m — ~1.2 km”) without needing to tap around or take photos.

#### 3. Technical work

- Progress along route: map-match roughly via nearest point on polyline + distance remaining.
- Look-ahead window (configurable, e.g. 500 m–2 km).
- Alert rules: enter poor segment, cluster of hazards, long poor stretch.
- UI: non-blocking banner / sheet; audio optional later; respect quiet mode.
- Deduplicate alerts; cooldown to avoid spam.
- Safety copy: informational only; driver remains responsible.
- Keep interaction minimal (product principle 8.2).

#### 4. Files/components

- `src/lib/nav/routeProgress.ts`
- `src/lib/nav/lookAhead.ts`
- `src/lib/nav/alertEngine.ts`
- `src/components/nav/UpcomingQualityAlert.tsx`
- `src/components/nav/ActiveTripView.tsx`

#### 5. Dependencies

Phases 3, 5–6. Comparison (Phase 7) optional but useful beforehand.

#### 6. Acceptance criteria

- In active mode, alerts fire for upcoming poor sections based on quality layer.
- Alerts include distance-to-issue and brief severity.
- No requirement for user photos or constant UI interaction.
- Prototype provenance still labelled.

#### 7. Testing

- Unit: look-ahead detection, cooldown, off-route handling.
- Simulated location replay along a fixture route.
- Manual: permission denied / GPS jitter behavior.

#### 8. Risks / unknowns

- GPS noise causes false “approaching” alerts.
- Distraction risk—keep alerts sparse and glanceable.
- Browser background GPS limitations.
- Legal/safety disclaimers may be required in some jurisdictions.

---

### Phase 9 — Community reporting

#### 1. Objective

Allow users/passengers to submit road-condition observations and associate them with geographic road segments—as a **data source**, not the whole product. Reporting remains an input; the primary UX stays plan → see quality → navigate.

#### 2. User-facing outcome

A passenger or stopped user can report a condition (pothole cluster, rough surface, waterlogging, construction, other). Reports appear as evidence contributing to segment quality (with low initial trust until corroborated).

#### 3. Technical work

- Auth lite (magic link / OAuth) or anonymous rate-limited reports with abuse controls.
- Report form usable by a passenger; discourage driver data entry while moving (detect speed > threshold → block or warn).
- Store observation with lat/lng, optional heading, timestamp, category, free text, optional photo.
- Snap to nearest segment / route context when submitted from an active trip.
- Moderation basics: rate limits, report flagging, hide obvious spam.
- Privacy: EXIF stripping on photos; retention policy documented.
- Feed observations into quality provider with explicit `source=community` and confidence rules.

#### 4. Files/components

- `src/components/reports/ReportSheet.tsx`
- `src/lib/reports/reportClient.ts`
- `server/api/reports.ts`
- `server/db/observations.*`
- `server/services/snapToSegment.ts`
- `docs/privacy-and-safety.md`

#### 5. Dependencies

Phases 4–6 minimum; auth/backend persistence. Prefer after MVP UX validation (Phases 0–8 partially).

#### 6. Acceptance criteria

- Users can submit observations tied to a location/segment.
- Reports are distinguishable from prototype data in UI and APIs.
- Moving-driver soft-block or warning exists.
- Basic abuse rate limiting in place.

#### 7. Testing

- API tests for create/list; validation; rate limits.
- Snap-to-segment unit tests.
- Privacy checklist for photo uploads.

#### 8. Risks / unknowns

- Spam and vandalism.
- Sparse coverage cold-start.
- Liability around user-generated hazard claims.
- Incentives may bias reporting (only bad roads get reports).

---

### Phase 10 — Real road-condition data

#### 1. Objective

Investigate and integrate legitimate/open datasets (road surface, road damage, other geographic attributes). Clearly distinguish historical/static data from live data.

#### 2. User-facing outcome

In supported regions, users may see quality influenced by real datasets, with UI stating data type (e.g. “Historical surface dataset — last updated …”) vs live community signals.

#### 3. Technical work

- Research candidates (examples to evaluate, not presuppose availability/licensing):
  - OpenStreetMap surface/smoothness tags (where present)
  - Government / open road condition or pavement datasets by country/city
  - Research road-damage datasets for offline training later (not live global coverage)
- Build `DatasetRoadQualityProvider` adapters per source.
- Ingest pipeline: download → normalize → spatial index → segment join.
- Provenance fields: license, attribution, as_of date, coverage polygon.
- **Never invent “real” conditions for uncovered areas**—mark `unknown`.
- Keep prototype provider for demos and uncovered regions.

#### 4. Files/components

- `server/ingest/` pipelines
- `server/providers/dataset/*.ts`
- `data/datasets/README.md` (licensing notes)
- `src/components/quality/DataProvenanceBadge.tsx`

#### 5. Dependencies

Phase 4 model; preferably Phase 9 patterns for multi-source display. Legal review of licenses.

#### 6. Acceptance criteria

- At least one real/open source integrated in a **bounded coverage area**.
- UI clearly separates static/historical vs live vs prototype.
- Outside coverage, system shows unknown/prototype—not fabricated “real” scores.

#### 7. Testing

- Spatial join correctness on fixture geometries.
- License attribution appears where required.
- Regression: global routing still works where dataset absent.

#### 8. Risks / unknowns

- Sparse OSM surface tags; uneven government open data.
- License incompatibilities (share-alike, non-commercial).
- Stale municipal data presented as current.
- Joining datasets to provider polylines without a shared road graph.

---

### Phase 11 — Computer vision

#### 1. Objective

Introduce road-damage detection from imagery/video as **one evidence source**, not the product core.

#### 2. User-facing outcome

In pilot flows (likely passenger-assisted or fleet dashcam ingest—not “drivers must photograph while driving”), detected damages become observations with `source=vision`.

#### 3. Technical work

- Offline/batch pipeline first (safer than real-time driver capture).
- Model selection or third-party API evaluation; start with known damage classes.
- Store detections with bounding metadata, confidence, geo-reference strategy.
- Human review loop for early pilots.
- Explicitly **not** requiring drivers to take photos while driving (aligns with passive principle).

#### 4. Files/components

- `services/vision/` (separate package/service)
- `server/providers/visionProvider.ts`
- `docs/experiments/vision-pilot.md`

#### 5. Dependencies

Phases 4, 9–10 patterns; ethical/safety review. **Must not precede** navigation + quality architecture (Phases 0–8).

#### 6. Acceptance criteria

- Pilot can ingest imagery → observations → segment evidence.
- Vision evidence shows confidence and is never sole silent authority without labels.
- No driver-mandatory capture UX while vehicle is moving.

#### 7. Testing

- Precision/recall on labelled pilot set; false positive review.
- Pipeline integration tests with sample images (no claim of global accuracy).

#### 8. Risks / unknowns

- Geo-referencing frames accurately is hard.
- Domain shift across countries/weather/night.
- Compute cost; privacy of bystanders in frames.
- Safety/regulatory issues if framed as real-time driver capture.

---

### Phase 12 — Sensor-based road roughness

#### 1. Objective

Explore GPS + accelerometer (and related phone sensors) for passive roughness inference, including limitations and false-positive handling.

#### 2. User-facing outcome

Opt-in users contribute passive roughness signals that may adjust segment scores over time; UI explains experimental status.

#### 3. Technical work

- Permissioned sensor collection; clear consent UX.
- Signal processing: high-pass / RMS-style roughness proxies; speed filters (ignore low-speed bumps differently).
- False-positive handling: speed bumps, rails, dirt intentional roads, hard braking.
- On-device feature extraction preferred; upload features not raw audio.
- Map-match points to segments; aggregate many trips before trusting.
- Label as experimental; low weight in fusion until validated.

#### 4. Files/components

- `apps/mobile/` or sensor module (web sensors are limited)
- `src/lib/sensors/roughnessPipeline.ts`
- `server/providers/sensorProvider.ts`
- `docs/experiments/sensor-roughness.md`

#### 5. Dependencies

Durable segments / map matching maturity; privacy review. Best after Phase 9–10. Mobile client likely required.

#### 6. Acceptance criteria

- Opt-in collection works end-to-end in a pilot.
- Documented false-positive classes and filters.
- Sensor evidence marked experimental with low default trust.

#### 7. Testing

- Controlled drives over known smooth/poor segments.
- Unit tests for filters; spoofed IMU fixtures.
- Battery impact assessment.

#### 8. Risks / unknowns

- Phone mount variance dominates signal.
- Web platform sensor access is weak → likely native app.
- Privacy perception; battery drain.
- Easy to overfit to one vehicle/phone.

---

### Phase 13 — Road-quality intelligence engine

#### 1. Objective

Combine multiple evidence sources into a confidence-aware, freshness-aware road-quality score.

#### 2. User-facing outcome

Users see a single score/band that reflects fused evidence, with expandable provenance (“3 community reports · OSM surface=asphalt · dataset 2024”).

#### 3. Technical work

- Fusion rules: weighted evidence, time decay, corroboration bonuses, conflict handling.
- Per-segment output: score, confidence, freshness, contributing sources.
- Unknown vs good: absence of complaints ≠ perfect road.
- Online recalculation jobs + on-demand analyze-route.
- Feature flags per source.
- Evaluation harness against labelled corridors.

#### 4. Files/components

- `server/engine/fusion.ts`
- `server/engine/decay.ts`
- `server/engine/confidence.ts`
- `server/engine/evaluate.ts`
- `docs/architecture/scoring-v1.md`

#### 5. Dependencies

Phases 4–12 as sources become available; can begin with prototype + community + one dataset only.

#### 6. Acceptance criteria

- Fusion produces stable scores given fixed inputs.
- Confidence drops as evidence ages without refresh.
- Provenance visible to users.
- Engine versioned; changes changelogged.

#### 7. Testing

- Golden tests for fusion scenarios (agreeing sources, conflicts, stale data, unknown).
- Offline evaluation metrics on pilot regions.
- Load tests for analyze-route at expected QPS.

#### 8. Risks / unknowns

- Irreducible uncertainty; users may over-trust a single number.
- Gaming via fake community reports.
- Calibration across geographies.

---

### Phase 14 — Product intelligence & personalization

#### 1. Objective

Explore vehicle type, preferences, road-quality tolerance, and personalized route recommendations.

#### 2. User-facing outcome

User can set preferences (e.g. two-wheeler vs car, “avoid poor roads even if +15 min”) and see recommendations adapted to those preferences.

#### 3. Technical work

- Preference model and settings UI.
- Re-weight comparison ranking using preferences.
- Optional vehicle profiles affecting comfort sensitivity (carefully—avoid unsafe advice).
- Save preferred trade-off threshold.
- Still present the trade-off; do not hide faster rough routes entirely unless user opted into strong avoidance.

#### 4. Files/components

- `src/components/settings/TravelPreferences.tsx`
- `src/lib/personalization/ranking.ts`
- `server/api/preferences.ts`

#### 5. Dependencies

Phase 7 comparison + Phase 13 scoring maturity.

#### 6. Acceptance criteria

- Preferences change recommended route ordering in predictable ways.
- Defaults remain transparent and reversible.
- No implication of vehicle safety certification.

#### 7. Testing

- Unit tests for ranking under preference matrix.
- UX tests: clarity that personalization is preference-based, not ground truth.

#### 8. Risks / unknowns

- Over-personalization reduces trust.
- Two-wheeler vs car comfort differs; data may not support fine claims.
- Accessibility and fairness across user groups.

---

### Phase 15 — Validation, analytics & portfolio polish

#### 1. Objective

Define product metrics, instrumentation, demo scenarios, reliability testing, UX polish, documentation, and final case study materials.

#### 2. User-facing outcome

Polished, demoable product with reliable happy paths, clear provenance, and documented limitations. Suitable for portfolio / case study presentation.

#### 3. Technical work

- Instrument primary metric: **Better-Road Route Adoption** and supporting metrics from problem statement §12.
- End-to-end demo scripts (global OD examples + optional regional story).
- Performance budgets (map interaction, analyze-route latency).
- Accessibility pass, empty/error states, offline soft-fail.
- README, architecture docs, privacy/safety notes, known limitations.
- Load/reliability testing on critical APIs.
- Case study write-up linking problem → architecture → outcomes.

#### 4. Files/components

- `docs/case-study.md`
- `docs/demo-script.md`
- `src/lib/analytics/events.ts`
- Monitoring dashboards (as adopted)
- Final UX polish across existing components

#### 5. Dependencies

MVP complete; preferably V1 features intended for showcase.

#### 6. Acceptance criteria

- Metrics defined and events firing in analytics (or local debug sink).
- Demo script runs without crashes on clean env.
- Limitations and data provenance documented.
- Definition of Done (§12) checklist satisfied for targeted release train.

#### 7. Testing

- Full regression suite; exploratory QA; device matrix.
- Demo dry-run; failure injection (API down, no GPS).

#### 8. Risks / unknowns

- Portfolio pressure to overclaim data realism.
- Metric vanity vs decision-quality insight.
- Scope creep during “polish.”

---

## 4. Dependency Graph

```text
Phase 0  Project setup
   │
   ▼
Phase 1  Global map
   │
   ▼
Phase 2  Search & geocoding
   │
   ▼
Phase 3  Routing & navigation foundation
   │
   ├──────────────────────────────┐
   ▼                              │
Phase 4  Road-quality data model  │ (types can start earlier)
   │                              │
   ▼                              │
Phase 5  Prototype quality layer ◄┘
   │
   ▼
Phase 6  Route analysis / metrics
   │
   ├────────────┐
   ▼            ▼
Phase 7      Phase 8
Compare      Passive alerts
   │            │
   └─────┬──────┘
         ▼
   === MVP COMPLETE ===
         │
         ▼
Phase 9  Community reporting
         │
         ▼
Phase 10 Real / open datasets
         │
         ├────────────┐
         ▼            ▼
Phase 11 CV     Phase 12 Sensors   (can proceed in parallel after 10 foundations)
         │            │
         └─────┬──────┘
               ▼
Phase 13 Intelligence / fusion engine
               │
               ▼
Phase 14 Personalization
               │
               ▼
Phase 15 Validation, analytics, polish
```

**Parallelism notes**

- Phase 4 types can begin once Phase 0 decisions exist.
- Phase 7 and Phase 8 can overlap after Phase 6.
- Phases 11 and 12 are parallel experiments after multi-source plumbing exists.
- Phase 15 polish can start incrementally after MVP, not only at the end.

---

## 5. MVP Definition

**MVP goal:** Validate that road-quality intelligence _on top of real global navigation_ is understandable and useful—even when quality data is labelled prototype data.

### In MVP (Phases 0–8)

| Capability                                               | Included                  |
| -------------------------------------------------------- | ------------------------- |
| Global interactive map                                   | Yes                       |
| Arbitrary origin/destination search                      | Yes                       |
| Real routing, distance, ETA                              | Yes                       |
| Route-relative quality overlay                           | Yes (prototype, labelled) |
| Route-level quality metrics & explanation                | Yes                       |
| Route comparison (time vs quality) when alternates exist | Yes                       |
| Passive upcoming poor-road alerts in active navigation   | Yes                       |
| Community reports                                        | No (V1)                   |
| Real datasets / CV / sensors                             | No (V1 / future)          |
| Personalization                                          | No (future)               |

### MVP non-goals (from problem statement + plan)

- Building a global map or guaranteeing accuracy of every score
- Real-time automatic worldwide pothole detection
- Requiring drivers to photograph roads while driving
- Hard-coding a single corridor as the only supported journey
- Autonomous vehicle control

### MVP success signal

Users can complete: **search → route → understand quality → compare (if available) → receive look-ahead alert in a simulated or real trip**, and correctly understand that quality data is prototype/demo unless otherwise stated.

---

## 6. V1 Definition

**V1 goal:** Move from “convincing prototype UX” to “decision support with mixed real evidence in at least some regions,” while remaining honest about coverage gaps.

### In V1 (adds Phases 9–10, partial 13)

| Capability                                                          | Included                |
| ------------------------------------------------------------------- | ----------------------- |
| Everything in MVP                                                   | Yes                     |
| Community observations as a data source                             | Yes                     |
| At least one legitimate open/geographic dataset in bounded coverage | Yes                     |
| Multi-source provenance in UI                                       | Yes                     |
| Early fusion engine (prototype + community + dataset)               | Yes (lightweight)       |
| CV pipeline                                                         | No (pilot/experimental) |
| Sensor roughness                                                    | No (experimental)       |
| Deep personalization                                                | Limited or deferred     |

### V1 success signal

In a covered region, a user can see quality influenced by non-prototype evidence, understand freshness/confidence, and still use the global router everywhere else without fake “real” scores.

---

## 7. Future / Experimental Roadmap

| Track                         | Phases | Intent                                                       |
| ----------------------------- | ------ | ------------------------------------------------------------ |
| Computer vision evidence      | 11     | Batch/pilot damage detection as one source                   |
| Sensor roughness              | 12     | Opt-in passive inference with strong false-positive controls |
| Full intelligence engine      | 13     | Calibrated fusion, evaluation harness, conflict resolution   |
| Personalization               | 14     | Vehicle/preference-aware ranking                             |
| Portfolio & validation polish | 15     | Metrics, demos, case study, reliability                      |

Additional future ideas (not phased yet):

- Native mobile apps for better background location/sensors
- Fleet / dashcam partnerships for coverage
- Offline packs for downloaded regions
- Integration APIs so other navigation apps could consume RoadSense scores

---

## 8. Data Strategy

### Principles

1. **No fabricated real-world conditions.** Synthetic data must be labelled `prototype` / “Demo data.”
2. **Unknown is a valid state.** Do not treat missing evidence as perfect roads.
3. **Provenance always travels with the score.** Source, as-of time, confidence.
4. **Static ≠ live.** Historical pavement datasets and live reports are different UX and different decay.
5. **Modular providers.** Each source implements a common interface and can be feature-flagged.
6. **Global routing, local quality coverage.** Navigation works worldwide; quality richness varies by region and source availability.

### Source maturity ladder

```text
Prototype (labelled)
    → Community observations
        → Open / government geographic datasets
            → Vision detections (pilot)
                → Sensor roughness (experimental)
                    → Fused intelligence score
```

### Segment strategy

| Stage  | Segment identity                                                                |
| ------ | ------------------------------------------------------------------------------- |
| MVP    | Route-relative slices of the active polyline                                    |
| V1     | Snap observations to route slices + optional OSM way IDs where join is reliable |
| Future | Durable road-network references + map matching                                  |

### Freshness & confidence (conceptual)

- Freshness decays with age (faster for live hazards like waterlogging; slower for surface type).
- Confidence increases with corroboration across sources/users.
- Prototype data: high internal consistency, **explicitly low real-world confidence**, always labelled.

### Licensing, privacy, safety

| Topic            | Guidance                                                                     |
| ---------------- | ---------------------------------------------------------------------------- |
| Map/routing APIs | Track quotas, caching, referrer-restricted keys; show attribution            |
| OSM / open data  | Honor license (e.g. ODbL attribution/share-alike implications)               |
| Community photos | Strip EXIF; retention limits; abuse reporting                                |
| Sensors          | Explicit opt-in; minimize raw data upload                                    |
| Safety           | Informational only; discourage interaction while driving; no vehicle control |
| PII              | Avoid storing precise trails longer than needed; document retention          |

---

## 9. Technology Decisions and Rationale

These are **recommended defaults** for a greenfield MVP. Swap only with an ADR.

| Decision                   | Recommendation                                                                                                                                   | Rationale                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Client                     | Web app (React/Next.js or Vite + React)                                                                                                          | Fastest path to map + routing UX; portfolio-friendly        |
| Language                   | TypeScript end-to-end                                                                                                                            | Shared types for quality model                              |
| Map + geocode + directions | Open stack: MapLibre + OpenFreeMap (Phase 1), Nominatim (Phase 2), OSRM (Phase 3). Mapbox was considered and rejected (payment method required). | Do not build a map engine; keep providers behind interfaces |
| Early backend              | Optional thin BFF in Phase 2–3; required by Phase 9                                                                                              | Hide keys, enforce rate limits, persist reports             |
| DB (when needed)           | Postgres (+ PostGIS if spatial queries justify it)                                                                                               | Proven for geo queries; avoid exotic stores early           |
| Quality providers          | Strategy/interface pattern in-process first                                                                                                      | Simplest modularity without microservices                   |
| Auth                       | Deferred until community reports                                                                                                                 | Avoid auth complexity in MVP                                |
| CV/ML                      | Separate later service                                                                                                                           | Prevents CV from hijacking product identity                 |
| Hosting                    | Simple (Vercel/Netlify/Fly + managed DB)                                                                                                         | Match MVP simplicity                                        |

### Cost & rate-limit awareness

- Autocomplete and directions are the main cost drivers—cache, debounce, and avoid refetching identical OD pairs.
- Monitor monthly free tiers; add server-side quotas before public demos.
- Prefer fetching alternates only when user opens compare, if cost is high.

### Explicitly deferred technologies

- Custom tile server / own road graph
- Real-time multiplayer map
- Kafka-scale streaming (until sensor volume demands it)
- LLM-generated route narratives as a dependency (optional sugar only)

---

## 10. Testing Strategy

### Layered approach

| Layer                | Focus                                           | When                |
| -------------------- | ----------------------------------------------- | ------------------- |
| Unit                 | Segmentize, scoring, fusion, alerts, compare    | Every phase from 4+ |
| Integration          | Geocode/routing clients with mocked HTTP        | Phases 2–3+         |
| Visual / manual      | Map overlays, disclaimers, mobile glanceability | Phases 1, 5–8       |
| Simulation           | Location replay for navigation alerts           | Phase 8             |
| Data QA              | License, coverage, join correctness             | Phase 10+           |
| Offline eval         | Vision/sensor precision, fusion calibration     | Phases 11–13        |
| E2E                  | Search → route → quality → compare → alert      | MVP exit            |
| Analytics validation | Event firing for adoption metrics               | Phase 15            |

### Quality bars before phase exit

1. Acceptance criteria checklist signed off.
2. No known P0 bugs on the happy path.
3. Provenance/labelling correct for the data sources enabled.
4. Cost/rate-limit safeguards reviewed if new external APIs were added.
5. Docs updated for any ADR-level decision changes.

### Safety & UX testing extras

- Distraction review for active navigation UI.
- Color-blind safe encoding for quality bands.
- Permission denial paths (location, later sensors/camera).

---

## 11. Risks and Mitigations

| Risk                                         | Impact                      | Mitigation                                                            |
| -------------------------------------------- | --------------------------- | --------------------------------------------------------------------- |
| Users believe demo data is live global truth | Trust damage                | Persistent prototype labelling; unknown states; honest copy           |
| No meaningful alternate routes in many areas | Weak comparison UX          | Graceful single-route mode; curated demo scenarios for presentations  |
| Map/API costs spike                          | Budget risk                 | Debounce, cache, key restrictions, server quotas                      |
| Segment identity instability                 | Hard to attach durable data | Start route-relative; introduce map matching before heavy persistence |
| Cold-start lack of real quality data         | Empty product feel          | Strong prototype layer + clear roadmap to real sources                |
| Driver distraction / unsafe reporting        | Safety/legal                | Passive alerts; block/warn reporting while moving                     |
| CV/sensor false positives                    | Bad routing advice          | Low trust weights; human review; experimental flags                   |
| Licensing mistakes on datasets               | Legal risk                  | Dataset README + attribution checklist before ingest                  |
| Scope creep into “pothole social network”    | Product drift               | Keep intelligence-on-navigation as primary narrative                  |
| Overbuilding fusion early                    | Delay MVP                   | Prototype provider + simple aggregates first                          |

---

## 12. Definition of Done

### Phase-level DoD

A phase is done only when:

1. Objective and user-facing outcome are met.
2. Acceptance criteria are checked.
3. Tests listed for that phase pass (or are explicitly waived with reason).
4. Risks discovered are documented if unresolved.
5. Interfaces needed by the next phase exist (even if backed by mocks).

### MVP DoD (shippable prototype)

- [ ] Global map, search, and real routing work for arbitrary places.
- [ ] Road-quality overlay and route metrics work on real routes.
- [ ] Demo/prototype data is always labelled.
- [ ] Route comparison works when alternates exist; degrades cleanly otherwise.
- [ ] Passive look-ahead alerts work in active navigation (real or simulated location).
- [ ] Architecture keeps quality providers swappable.
- [ ] README covers setup, keys, limitations, and non-goals.
- [ ] No hard-coded sole corridor dependency for the core user journey.

### V1 DoD

- [ ] Community reporting path live with basic abuse controls and privacy policy notes.
- [ ] At least one real/open dataset integrated in a bounded region with attribution.
- [ ] Provenance distinguishes prototype / community / dataset / live vs historical.
- [ ] Lightweight fusion produces confidence- and freshness-aware scores.
- [ ] Primary product metric instrumentation exists.

### Product vision DoD (longer horizon)

- [ ] Multi-source intelligence improves decision-making without claiming omniscience.
- [ ] Better-Road Route Adoption and perceived journey quality can be measured.
- [ ] Experimental CV/sensor tracks remain optional evidence—not the product’s identity.

---

## Appendix A — Suggested delivery trains

| Train                  | Phases         | Outcome                                        |
| ---------------------- | -------------- | ---------------------------------------------- |
| **Foundation**         | 0–3            | Real global navigate-from-A-to-B               |
| **MVP**                | 4–8            | Road-quality intelligence UX on prototype data |
| **V1**                 | 9–10 + thin 13 | Real evidence begins                           |
| **Experimental**       | 11–12          | New sensors/vision sources                     |
| **Scale intelligence** | 13–14          | Fusion + personalization                       |
| **Polish**             | 15             | Metrics, demos, case study                     |

---

## Appendix B — Mapping to problem statement

| Problem statement section         | Plan coverage                          |
| --------------------------------- | -------------------------------------- |
| §1–3 Core problem                 | Product goal; Phases 5–8               |
| §5 Passive, confidence-aware need | Phases 8, 13; model in Phase 4         |
| §7 Route A vs B example           | Phase 7                                |
| §8 Principles                     | Throughout; enforced in MVP DoD        |
| §9 Initial MVP list               | MVP definition (Phases 0–8)            |
| §10 Future data sources           | Phases 9–12                            |
| §11 Road quality model            | Phases 4, 6, 13                        |
| §12 Success metrics               | Phase 15; instrument from Phase 7      |
| §13 Non-goals                     | MVP/V1 boundaries; risks               |
| §14 Vision                        | Architecture evolution; future roadmap |

---

_End of implementation plan. Next action when ready: begin Phase 0 (project setup & architecture decisions), still without jumping to CV or fabricated “live” global road data._
