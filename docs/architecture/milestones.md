# RoadSense product milestones

Implementation is organized around three major milestones. Detailed phase breakdown lives in [`../implementation-plan.md`](../implementation-plan.md). Locked stack decisions live in [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md).

---

## Milestone 1 — Navigation Foundation (Phases 0–3)

> A user can open RoadSense, search for ANY origin and destination in the world, and see a real route between them.

Includes:

- Global MapLibre map (OpenFreeMap / OSM-derived tiles)
- Place search, origin & destination selection, geocoding (Nominatim or equivalent — Phase 2)
- Real route generation and rendering (OSRM or equivalent — Phase 3)
- Distance and ETA
- Basic current-location capability where appropriate

Must **not** be hard-coded to Bokaro, Ranchi, India, or any specific geography.

**Phase 1 status:** interactive global map without an API key.  
**Phase 2 status:** place search / geocoding via Nominatim (proxied).  
**Phase 3 status:** origin/destination routing via OSRM demo (proxied).  
**Phase 4 status:** road-quality data model + arc-length route segmentation.  
**Phase 5 status:** prototype road-quality overlay on MapLibre (`roadsense-quality`) + trip summary (labelled).  
**Phase 6 status:** journey-quality insight (sections, distribution, exposure, prominence) — see [`phase-6-journey-quality-design.md`](./phase-6-journey-quality-design.md).

---

## Milestone 2 — Road Intelligence Layer (Phases 4–6)

> A real navigation route can be segmented and RoadSense can display road-quality information on top of that route.

Initial data: labelled prototype/simulated JSON via `RoadQualityProvider`.

**Phase 4 (done):** layered model `RoadSegment` → `Observation` → `Assessment` → `RouteQualityAnalysis`, arc-length segmentation, prototype fixtures. See [`phase-4-road-quality-design.md`](./phase-4-road-quality-design.md).

**Phase 5 (done):** separate MapLibre quality source/layer, route-quality summary, prototype disclosure. Unknown ≠ good.

**Phase 6 (done):** `JourneyQualityInsight` — contiguous sections, distribution, poor exposure, worst poor section, coverage prominence. Overlay remains segment-based.

UI targets (later):

- Route comparison (Phase 7)
- Navigation alerts (Phase 8)
- Clear prototype labelling (already required)

---

## Milestone 3 — Route Quality Decision (Phase 7)

> RoadSense can help the user compare travel time against road quality.

Communicate trade-offs (e.g. fastest vs better roads). Do not blindly force the better-quality route.

**Phase 7 status:** route comparison / advisory trade-offs implemented earlier in the planner.

---

## Milestone 4 — In-journey Navigation Mode

> After a route is planned, the driver can Start Journey and receive passive visual road-quality information ahead.

Design: [`next-navigation-design.md`](./next-navigation-design.md) (**Approved**).

**Status: implemented (prototype)**

Includes:

- Start Journey / End Journey mode switch (planning UI minimized in nav)
- Browser Geolocation provider abstraction + navigation puck
- Snap to existing route geometry → `progressMeters` / remaining
- Follow camera with Recenter (no 3D/heading nav)
- ~800 m look-ahead on existing `JourneyQualitySection` data (poor primary, moderate secondary)
- `AlertMemory` (no repeat spam after passing a section)
- Off-route: “road alerts paused” — no auto-reroute
- Degraded states: permission denied, unavailable, poor accuracy

Does **not** include: TTS, auto-reroute, new quality model, community reporting, CV/ML, PostGIS/OSM matching.
