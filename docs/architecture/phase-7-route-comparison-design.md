# Phase 7 — Route Comparison Design

**Status:** Design review (approved for implementation after this document)  
**Date:** 2026-08-09  
**Related:** [`phase-4-road-quality-design.md`](./phase-4-road-quality-design.md), [`phase-6-journey-quality-design.md`](./phase-6-journey-quality-design.md), [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md), [`milestones.md`](./milestones.md), [`../ProblemStatement.md`](../ProblemStatement.md), [`../implementation-plan.md`](../implementation-plan.md)

---

## Objective

Help the user answer:

> “Is it worth taking a slightly longer route to get substantially better road conditions?”

Phase 7 exposes an **explicit tradeoff** among travel time, distance, road quality, poor-road exposure, and quality coverage. It does **not** silently pick a route, and it does **not** invent an opaque multi-factor “best route score.”

```text
Trip
  → RoutingProvider → RouteOption[]
  → RoadQualityProvider → RouteQualityAnalysis → JourneyQualityInsight (per option)
  → RouteComparison + Recommendation (advisory)
  → User selects a route
```

**Out of scope for Phase 7 (unchanged later-phase work):** community reports, real road-condition datasets, OSM way matching, PostGIS, computer vision, phone sensors, GPS tracking, AI/LLM, real-time alerts, turn-by-turn navigation, personalized driving profiles, automatic route switching.

---

## 1. Current routing architecture analysis

Verified against `OsrmRoutingProvider`, `mapOsrmRoute`, `/api/route`, `ClientRoutingProvider`, `useRoutePlanner`, and OSRM HTTP API docs / live demo probes.

### Current OSRM endpoint

```text
GET {OSRM_BASE}/route/v1/{profile}/{lng,lat};{lng,lat}
```

Default base: `https://router.project-osrm.org`  
Default profile: `driving`

### Current request parameters

| Param                   | Value today           | Notes                                                                  |
| ----------------------- | --------------------- | ---------------------------------------------------------------------- |
| `overview`              | `full`                | Full geometry for quality segmentation                                 |
| `geometries`            | `geojson`             | Mapped to RoadSense LonLat line                                        |
| `alternatives`          | `"true"` \| `"false"` | Set from `RouteRequest.alternatives`, **but API/UI never pass `true`** |
| `steps` / `annotations` | not set               | Not needed for MVP                                                     |

Public demo policy (ADR-0001 / provider comments): ~1 req/s, no SLA, identify via User-Agent, TTL cache + rate limiter on server.

### Current `RouteSummary` model

```ts
{
  id: string;
  distanceMeters: number;
  durationSeconds: number;
  geometry: LineStringCoordinates;
  origin: Place;
  destination: Place;
  source: "osrm";
}
```

### Geometry handling

- OSRM GeoJSON `[lon, lat]` → `{ lon, lat }[]` via `mapOsrmGeometry`
- Invalid / short geometry → `OsrmProviderError("InvalidGeometry")`
- Full overview preserved for Phase 4 arc-length segmentation

### Route ID strategy

```text
osrm:{originId}:{destinationId}:{round(distance)}:{round(duration)}
```

**Instance-scoped** to origin/destination places and OSRM metrics — not a stable corridor ID across providers. Fine for comparing options within one trip response; collisions possible if two returned routes share rounded distance+duration (rare; diversity filter + index suffix should harden this in Phase 7).

### Error handling

| Condition                 | Behavior                                               |
| ------------------------- | ------------------------------------------------------ |
| Bad JSON / missing places | `400` + validation code                                |
| `NoRoute`                 | `404`                                                  |
| Rate limit                | `429`                                                  |
| Other provider/HTTP       | `502`                                                  |
| Abort                     | `499`                                                  |
| Cache hit                 | Rewrites origin/destination Places onto cached summary |

### Alternatives today

| Layer                                 | Support                                                         |
| ------------------------------------- | --------------------------------------------------------------- |
| `RouteRequest.alternatives?: boolean` | Declared                                                        |
| OSRM query param                      | Wired when flag is true                                         |
| `mapOsrmRoute`                        | **Only maps `routes[0]`**                                       |
| `getRouteForPlaces`                   | Returns **one** `RouteSummary`; cache stores one                |
| `RouteResult.routes[]`                | Exists, but providers always return length 1                    |
| `/api/route`                          | `{ route: RouteSummary }` singular; never requests alternatives |
| Client + `useRoutePlanner`            | Single `route` state                                            |

**Conclusion:** The type system already anticipates multiple routes (`RouteResult`), but the live pipeline is strictly single-route. OSRM _can_ return multiple routes when `alternatives=true|n`; RoadSense does not consume them yet.

### Live OSRM probe notes (design evidence, not product guarantees)

- London → Paris with `alternatives=true`: **2** routes returned (metrics can differ substantially).
- Bokaro → Ranchi with `alternatives=3`: **1** route only.

**Implication:** Alternatives are **corridor-dependent**. Phase 7 must degrade gracefully when only one meaningful route exists.

### Can the architecture represent multiple routes?

**Yes, with small changes:**

- Keep `RouteSummary` as the atomic geometry+ETA model.
- Extend provider mapping to return `RouteSummary[]`.
- Extend API/client/planner state from singular `route` to `routes` + `selectedRouteId`.
- Quality pipeline already keys off `routeId` + geometry; run it independently per option.

---

## 2. Alternative-route generation options

### What makes an alternative _meaningful_

Two geometries are **not** alternatives merely because coordinates differ slightly.

A candidate is meaningfully different from the primary (fastest) route when **at least one** holds:

1. **Duration diversity:** \|Δduration\| ≥ ~3 minutes **or** ≥ ~5% of primary duration (whichever is larger for short trips use absolute floor).
2. **Distance diversity:** \|Δdistance\| ≥ ~2 km **or** ≥ ~3% of primary distance.
3. **Path diversity (simple):** estimated shared-corridor fraction below a threshold (MVP: ≤ ~85% overlap — see §6).

If OSRM returns near-duplicates that fail these checks, **drop** them. Prefer honest “no alternative” over fake choice.

### Option 1 — OSRM `alternatives` (same request)

| Dimension     | Assessment                                                                        |
| ------------- | --------------------------------------------------------------------------------- |
| Feasibility   | High — already partially wired                                                    |
| Diversity     | Provider-dependent; often good on dense networks, absent on constrained corridors |
| API limits    | Still **one** HTTP call; respects ~1 req/s better than multi-request              |
| Cost/load     | Best for public demo                                                              |
| Reliability   | No SLA; sometimes returns 1 route even when `alternatives=n`                      |
| Complexity    | Low–medium (map N routes, filter, cache shape change)                             |
| Portfolio fit | Excellent                                                                         |
| Migration     | Comparison engine stays provider-agnostic if it consumes `RouteOption[]`          |

### Option 2 — Multiple routing requests with different parameters

E.g. avoid highways, bias weight, waypoint nudges, exclude polygons.

| Dimension     | Assessment                                                          |
| ------------- | ------------------------------------------------------------------- |
| Feasibility   | Medium; OSRM public demo offers limited knobs without custom graphs |
| Diversity     | Can force different corridors when alternatives empty               |
| API limits    | **N requests** — hostile to ~1 req/s demo                           |
| Complexity    | Higher (param matrix, sequencing, throttling)                       |
| Portfolio fit | Poor for public OSRM; useful later with self-hosted OSRM            |

### Option 3 — Another open routing provider

| Dimension              | Assessment                               |
| ---------------------- | ---------------------------------------- |
| Feasibility            | Possible but ADR-0001 locks OSRM for now |
| Diversity              | Provider-specific                        |
| Cost/load / complexity | New adapter + policy review              |
| Portfolio fit          | Scope creep for Phase 7                  |
| Migration              | Belongs in future provider swap, not MVP |

### Option 4 — Provider abstraction for alternatives later

`RoutingProvider.getRoutes()` already returns `RouteResult`. Phase 7 should **finish** that contract (map all routes, request alternatives) rather than invent a parallel abstraction.

### Recommended MVP approach

**OSRM alternatives in a single proxied request** (`alternatives=true` or `alternatives=2` for up to one primary + one alternate), map **all** returned routes to `RouteSummary[]`, then apply a **RoadSense diversity filter**.

Do **not** fire extra routing requests against the public demo in MVP.

If zero alternatives survive filtering: show single-route journey quality only, with clear copy that a better-road comparison is unavailable for this corridor.

---

## 3. Recommended routing strategy

1. Trip planner requests routes with `alternatives: true`.
2. Server OSRM provider issues **one** GET with `alternatives=true` (or `2`).
3. Mapper emits `RouteSummary[]` sorted by ascending duration (OSRM typically ranks by weight; RoadSense **re-labels** fastest by duration).
4. Diversity filter removes near-duplicates relative to the fastest route.
5. Cap at **2 displayed options** for MVP UI: **Fastest** + **Better roads** candidate (best quality among remaining after quality analysis — see §9).
6. If only one remains → single-route UX.

**Note vs `implementation-plan.md` Phase 7:** that plan mentions ranking modes with a simple weighted score (`fastest` / `balanced` / `best_roads`). This design **rejects opaque weighted ranking for MVP** in favor of explicit tradeoffs (product principle alignment). Mode selector remains a future option, not Phase 7 default.

---

## 4. RouteOption model

Smallest model that supports comparison without unnecessary abstractions:

```ts
type RouteOptionRole = "fastest" | "alternative";

type RouteOption = {
  /** Same as RouteSummary.id (stable within the trip response). */
  id: string;
  /** Provider-agnostic geometry + travel metrics. */
  summary: RouteSummary;
  /** Rank within the trip: 0 = fastest by duration after sort. */
  rank: number;
  /** Presentation role after labeling. */
  role: RouteOptionRole;
};
```

Optional later (not required for MVP): `providerRouteIndex`, `weight` from OSRM.

**Trip-level selection (UI/state, not in RouteOption):**

```ts
selectedRouteId: string; // user choice; default = fastest.id
```

Do **not** invent a separate `Trip` database entity. In-memory planner state is enough:

```text
origin, destination
→ options: RouteOption[]
→ selectedRouteId
→ insightsByRouteId: Record<string, JourneyQualityInsight>
→ comparison: RouteComparison | null
```

---

## 5. Route comparison model

```ts
type RouteTradeoffDeltas = {
  durationSeconds: number; // candidate − baseline (positive = slower)
  distanceMeters: number;
  qualityScore: number | null; // null if either score null
  poorRoadMeters: number; // candidate − baseline (negative = less poor)
  poorRoadPercent: number;
  lessThanGoodMeters: number;
  knownCoveragePercent: number; // candidate − baseline
};

type RecommendationStatus =
  | "recommend_alternative" // Case A / D style
  | "prefer_fastest" // Case B / worse alt
  | "marginal" // small gains / borderline time
  | "uncertain" // Case C coverage
  | "unavailable"; // no meaningful alternative

type RouteComparison = {
  baselineRouteId: string; // fastest
  candidateRouteId: string | null; // better-roads contender, if any
  deltas: RouteTradeoffDeltas | null;
  recommendation: {
    status: RecommendationStatus;
    /** Human-readable; built from deltas + coverage gates — not a fused score. */
    summary: string;
    bullets: string[]; // e.g. "+8 min", "13 km less poor road", "+19 quality"
  };
  /** Explicit: no opaque composite score field. */
};
```

`RouteComparison` is **advisory**. It never forces `selectedRouteId`.

---

## 6. Route diversity strategy

### MVP check (simple, no map-matching)

Against fastest route `A` and candidate `B`:

1. **Metric gates** (duration/distance thresholds in §2).
2. **Overlap estimate (lightweight):**
   - Sample ~50–100 points along each geometry (arc-length).
   - For each sample on `B`, find nearest distance to polyline `A` (and optionally vice versa).
   - Count fraction of `B` samples within **~75–100 m** of `A` → `overlapFraction`.
3. Reject if `overlapFraction > 0.85` **and** duration/distance deltas are also small.

This is intentionally approximate — good enough to drop near-duplicates, not cadastral-grade corridor analysis.

### Trusting OSRM’s alternatives signal

OSRM’s alternative search is designed to find **distinct** routes when the graph allows it. RoadSense may **use** that as a generation source, but must **not** treat “returned by OSRM” as proof of meaningful user choice. Always apply RoadSense diversity + quality comparison.

**Limitation:** On many OD pairs the public service returns only one route. That is expected; UX must explain it.

---

## 7. Road-quality analysis per route

**Do not** create a parallel quality model for alternatives.

Per option:

```text
RouteSummary
  → RoadSegment[]
  → Observation[] / Assessment[]
  → RouteQualityAnalysis
  → summarizeJourneyQuality() → JourneyQualityInsight
```

Representation:

```ts
insights: Map<routeId, JourneyQualityInsight>;
// or Record<string, JourneyQualityInsight>
```

Map overlay uses quality GeoJSON for the **selected** route only in MVP (see §12). Panel may show both insights’ headline metrics without rendering both overlays at once.

Score formula, bands, prominence, confidence/freshness separation: **unchanged** from Phase 4/6.

---

## 8. Comparison metrics

### Travel

| Metric                          | Source              |
| ------------------------------- | ------------------- |
| Duration / distance             | `RouteSummary`      |
| Duration delta / distance delta | candidate − fastest |

### Road quality (from `JourneyQualityInsight.metrics`)

| Metric                      | Use                                            |
| --------------------------- | ---------------------------------------------- |
| Quality score               | Primary comparison number when coverage allows |
| Quality score delta         | Tradeoff bullet                                |
| Poor-road distance & %      | Primary “exposure” signal                      |
| Less-than-good distance & % | Secondary exposure                             |
| Known / unknown coverage %  | Eligibility + uncertainty copy                 |

### Confidence / freshness

Remain **separate metadata** (Phase 6). They:

- Do **not** alter the known-only score.
- **Do** gate recommendation confidence (e.g. very low confidence → prefer `uncertain` / softer language).
- Appear as disclosure, not as a folded score component.

---

## 9. Recommendation framework

### Product rule

- **Never** silently choose for the user.
- Default selection = **Fastest**.
- Recommendation is a callout the user can accept by selecting the other card.

### No opaque best-route score

Do **not** implement:

```text
routeScore = 0.4·ETA + 0.3·quality + 0.2·distance + 0.1·confidence
```

Present **explicit tradeoffs** instead.

### Selecting the “Better roads” candidate

Among diverse alternatives (non-fastest):

1. Drop options that fail coverage eligibility for comparison (§10).
2. Prefer higher `metrics.score` (known-only).
3. Tie-break: lower poor-road meters → lower less-than-good → shorter duration.
4. If none qualify → `unavailable` / single-route UI.

### Deterministic status rules (MVP)

Let `Δt` = candidate duration − fastest (seconds).  
Let `Δq` = candidate score − fastest score (points).  
Let `Δpoor` = candidate poor meters − fastest poor meters (negative = improvement).

**Coverage gate first** (§10). If failed → `uncertain` or `unavailable`.

Then:

| Case         | Condition (illustrative thresholds)                              | Status                  |
| ------------ | ---------------------------------------------------------------- | ----------------------- |
| **D**        | `Δt ≤ 0` and (`Δq ≥ 5` or `Δpoor ≤ −1000`)                       | `recommend_alternative` |
| **A**        | `Δt ≤ 10 min` and (`Δq ≥ 15` or `Δpoor ≤ −8000`)                 | `recommend_alternative` |
| **Marginal** | `Δt ≤ 15 min` and (`Δq ≥ 8` or `Δpoor ≤ −3000`) but below Case A | `marginal`              |
| **B**        | `Δt > 20 min` or (`Δq < 5` and `Δpoor > −2000`)                  | `prefer_fastest`        |
| Else         | Between thresholds                                               | `marginal`              |

Thresholds live in a small config object (`ROUTE_COMPARISON_OPTIONS`) — tunable, not personalized.

### Example copy

```text
Better-road route
+8 min · 13 km less poor road · +19 quality points
```

Case C / uncertain:

```text
Quality looks higher on the alternate, but coverage is limited —
treat the comparison cautiously.
```

---

## 10. Unknown / coverage handling

Align with Phase 6 prominence; **do not** change known-only scores.

| Situation                                                                   | Rule                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Either route `prominence === "none"` (0% known)                             | No quality ranking; `unavailable` for better-roads claim                                                                                                                                                                                |
| Candidate `knownCoveragePercent < 10%` (`limited`)                          | Do not recommend as better; `uncertain`                                                                                                                                                                                                 |
| Fastest known ≥ 50% but candidate known &lt; 50% and scores favor candidate | Allow display of both scores with **unequal coverage warning**; recommendation ≤ `uncertain` / `marginal` — never confident `recommend_alternative` unless both ≥ `qualified` (≥10%) **and** candidate not worse-covered by a large gap |
| Unequal coverage: \|Δ known %\| ≥ 40 points                                 | Cap status at `uncertain`; show both coverage %                                                                                                                                                                                         |
| Both `primary` (≥50%)                                                       | Full recommendation rules apply                                                                                                                                                                                                         |
| Both `qualified` (10–50%)                                                   | Allow recommendation but softer copy (“based on partial data”)                                                                                                                                                                          |

**Never** auto-present a high score with 20% known as strictly “better” than a lower score with 95% known.

---

## 11. UI/UX design

### Preference model (MVP)

**A — Always show Fastest + Better roads when available.**

Reject for MVP:

- B — Preference questionnaire
- C — Fastest / Better roads / Balanced mode selector

Rationale: portfolio clarity, zero personalization debt, matches Problem Statement example.

### Panel structure (one job: decide)

When two options exist:

```text
FASTEST                          BETTER ROADS
1h 16m · 95 km                   1h 24m · 101 km
Road quality 62/100              Road quality 81/100
Poor roads 19 km                 Poor roads 6 km
Known coverage …                 Known coverage …

[Select]                         [Select]

RoadSense
Better-road route — +8 min · 13 km less poor · +19 quality
```

Keep Phase 6 detail (distribution, worst poor section) for the **selected** route below the cards — not duplicated for both unless space allows a single expanded section.

### Single-route fallback

Keep existing journey quality panel. Add one line: “No meaningfully different alternative for this trip.”

### Prototype disclosure

Retain prototype labelling from Phase 6 on quality numbers.

---

## 12. Map architecture

Today:

| Layer            | ID                                                           |
| ---------------- | ------------------------------------------------------------ |
| Navigation route | `roadsense-route` / `roadsense-route-line`                   |
| Quality overlay  | `roadsense-quality` / `roadsense-quality-line` (under route) |

### Phase 7 proposal (minimal)

| Layer                 | Role                                      |
| --------------------- | ----------------------------------------- |
| `roadsense-route-alt` | Non-selected option(s), muted stroke      |
| `roadsense-route`     | Selected option, strong stroke (existing) |
| `roadsense-quality`   | Quality for **selected** route only       |

Behavior:

- Selecting a card swaps which geometry is “primary” vs “alt” and recomputes/swaps quality GeoJSON via existing `useRouteQuality(selectedRoute)`.
- Fit bounds to **union** of displayed options once when results arrive.
- Optional: clickable alt line selects that option (nice-to-have; card click is enough for MVP).

Do **not** render two quality overlays simultaneously in MVP (visual clutter + double analysis display complexity).

---

## 13. API architecture

Prefer **minimal change** to `/api/route` — no new framework, no DB, no PostGIS.

### Recommended response shape

```ts
// Backward-compatible evolution:
{
  routes: RouteSummary[];      // length ≥ 1, sorted by duration ascending
  // optionally keep `route: routes[0]` briefly for old clients — prefer updating client in same PR
}
```

Request body:

```ts
{
  origin: Place;
  destination: Place;
  alternatives?: boolean; // default true in Phase 7 planner
}
```

Server:

1. Pass `alternatives` into `OsrmRoutingProvider`.
2. Map **all** OSRM routes → `RouteSummary[]` (new `mapOsrmRoutes`).
3. Cache key already distinguishes `alt` vs `single`; cache value must become `RouteSummary[]`.

Client `getRouteForPlaces` → `getRoutesForPlaces` returning `RouteResult`.

**Do not** create `/api/routes` unless needed for clarity; extending `/api/route` is enough.

Quality analysis remains **client-side** (or existing client hooks) per route — same as today — to avoid multiplying server complexity. If latency becomes an issue later, batch analysis server-side; not required for MVP.

---

## 14. Performance / API usage

### Routing load

| Step                   | Requests                           |
| ---------------------- | ---------------------------------- |
| Fastest + alternatives | **1** OSRM call                    |
| Extra param matrix     | **0** (MVP)                        |
| Quality                | Local / fixture provider — no OSRM |

### Constraints

- Keep `RequestRateLimiter` (~1.1s).
- Cache multi-route responses under the `alt` key.
- Abort in-flight planner requests on OD change (already present).
- If OSRM fails after timeout: surface error; do not fan out retries aggressively.
- Cap alternatives requested (`alternatives=2`) to limit payload size.

### Latency

Expect slightly larger JSON (multiple full geometries). Acceptable for portfolio OD pairs; if needed, could request `overview=full` only for kept routes after a cheap `overview=false` probe — **not** MVP (would double calls).

---

## 15. Future provider migration path

```text
RoutingProvider.getRoutes(request) → RouteResult { routes: RouteSummary[] }
        ↓
toRouteOptions(routes) → RouteOption[]
        ↓
analyze each → JourneyQualityInsight[]
        ↓
compareRoutes(options, insights) → RouteComparison
```

Comparison/recommendation modules import **only** `RouteSummary` / `RouteOption` / `JourneyQualityInsight` — never OSRM types.

When swapping to GraphHopper / Valhalla / commercial:

1. New provider maps into `RouteSummary`.
2. Set `source` union as needed.
3. Comparison engine unchanged.

---

## 16. Alternatives considered

| Alt                                          | Summary                                       | Verdict                   |
| -------------------------------------------- | --------------------------------------------- | ------------------------- |
| **A** Fastest + OSRM alternatives            | One request; filter; compare                  | **MVP**                   |
| **B** Multiple routing requests              | Better forced diversity; burns demo quota     | Defer (self-hosted later) |
| **C** Different routing provider             | Extra stack risk                              | Reject for Phase 7        |
| **D** Abstraction-only without enabling alts | Types already partial; doesn’t deliver UX     | Incomplete                |
| Weighted composite ranking                   | Opaque; conflicts with explicit tradeoff goal | **Reject for MVP**        |
| Always ask preference / 3 modes              | Overbuilt for portfolio                       | Defer                     |

**Chosen:** Alternative A + RoadSense diversity filter + explicit tradeoff recommendation (no fused score).

---

## 17. Proposed architecture (responsibilities)

```text
TripPlanner (UI state)
  → ClientRoutingProvider /api/route
      → OsrmRoutingProvider
          → mapOsrmRoutes → RouteSummary[]
  → toRouteOptions / filterDiverseRoutes → RouteOption[]
  → for each option: existing quality pipeline → JourneyQualityInsight
  → compareRoutes → RouteComparison
  → user selects selectedRouteId
  → MapView(selected + alt geometries, quality for selected)
```

| Module                          | Responsibility                       |
| ------------------------------- | ------------------------------------ |
| Routing provider                | Fetch + normalize geometries/metrics |
| Diversity filter                | Drop near-duplicates                 |
| Quality pipeline                | Unchanged per route                  |
| `compareRoutes`                 | Deltas + candidate pick              |
| `recommendRoute` / status rules | Advisory status + copy               |
| UI                              | Cards, callout, selection            |
| Map                             | Dual route stroke + selected quality |

---

## 18. File / module plan

**Create (proposed):**

| Path                                                     | Purpose                                                         |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| `docs/architecture/phase-7-route-comparison-design.md`   | This document                                                   |
| `src/types/routeComparison.ts`                           | `RouteOption`, deltas, `RouteComparison`, recommendation status |
| `src/lib/routing/mapRouteOptions.ts`                     | Sort/label fastest vs alternative                               |
| `src/lib/routing/filterDiverseRoutes.ts`                 | Overlap + metric diversity                                      |
| `src/lib/routing/compareRoutes.ts`                       | Build deltas + pick candidate                                   |
| `src/lib/routing/recommendRoute.ts`                      | Status + copy from deltas/coverage                              |
| `src/lib/routing/formatRouteTradeoff.ts`                 | Display strings (+8 min, etc.)                                  |
| `src/components/compare/RouteComparePanel.tsx`           | Two-option cards                                                |
| `src/components/compare/TradeoffCallout.tsx`             | Recommendation block                                            |
| Tests colocated `*.test.ts` for filter/compare/recommend |

**Modify:**

| Path                                                            | Change                                                |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| `src/types/route.ts`                                            | Possibly widen helpers only; keep `RouteSummary` core |
| `src/lib/providers/navigation/osrm/mapOsrmRoute.ts`             | Add `mapOsrmRoutes`; unique IDs per index             |
| `src/lib/providers/navigation/osrm/OsrmRoutingProvider.ts`      | Return/cache `RouteSummary[]`; expose multi-route API |
| `src/app/api/route/route.ts`                                    | Accept `alternatives`; return `routes[]`              |
| `src/lib/providers/navigation/routing/clientRoutingProvider.ts` | Multi-route client                                    |
| `src/lib/routing/useRoutePlanner.ts`                            | `routes`, `selectedRouteId`, selection APIs           |
| `src/lib/routing/useRouteQuality.ts`                            | Bound to selected route (likely already)              |
| `src/components/routing/TripPlannerPanel.tsx`                   | Embed compare panel                                   |
| `src/components/map/MapView.tsx` / maplibre helpers             | Alt route layer                                       |
| `src/components/map/MapScreen.tsx`                              | Wire selection                                        |
| Provider README / root README                                   | Document alternatives behavior                        |

**Avoid for Phase 7:** new DB, PostGIS, new backend framework, preference store, `/api/routes` unless necessary.

---

## 19. Testing strategy

### Route alternatives

- One route only → comparison `unavailable`
- Multiple routes mapped → ordered by duration
- Near-duplicate filtered out
- Failed alternative (invalid geometry) skipped; primary still works
- Different durations/distances preserved

### Comparison

- Faster worse roads / slower better roads / faster and better / slower and worse / equal metrics

### Tradeoffs

- Duration, quality, poor-road, less-than-good deltas signed correctly

### Coverage

- Equal coverage, unequal, insufficient, zero known

### Recommendation

- Clearly beneficial (Case A), marginal, excessive time (Case B), uncertain (Case C), faster+better (Case D)

### Route selection

- Default fastest selected
- Switching updates map primary + quality overlay
- Selected alternative remains user-controlled after recommendation

### Regression

- Existing Phase 6 journey metrics unchanged for a given geometry
- Single-route trips still pass current planner tests

---

## 20. Risks and mitigations

| Risk                                             | Mitigation                                                             |
| ------------------------------------------------ | ---------------------------------------------------------------------- |
| Alternatives not genuinely different             | Diversity filter; honest single-route fallback                         |
| OSRM public demo limits / flakiness              | One request; cache; throttle; clear errors                             |
| Synthetic quality looks arbitrary                | Keep prototype disclosure; demo OD fixtures with known narratives      |
| False precision                                  | Round display (minutes, km, integer scores); avoid over-decimal deltas |
| Overconfident recommendations                    | Coverage gates; `uncertain` status; never auto-select                  |
| Unequal data coverage                            | Explicit rules in §10                                                  |
| User preference assumptions                      | No personalization; always show both options                           |
| Too many API calls                               | No multi-request routing in MVP                                        |
| Visual clutter                                   | Max 2 options; quality overlay for selected only                       |
| Opaque comparison score                          | Explicitly forbidden; deltas + status only                             |
| Route ID collisions                              | Append route index to id when mapping multiple OSRM routes             |
| Conflict with implementation-plan weighted modes | This ADR-style design supersedes MVP ranking; modes deferred           |

---

## Definition of Done

Phase 7 is done when:

1. Planner can request and receive **up to two** meaningful `RouteSummary` options via one OSRM alternatives call (or gracefully one).
2. Each option runs through the **existing** quality → journey insight pipeline.
3. UI shows **Fastest** vs **Better roads** with time, distance, quality score, poor-road exposure, and coverage — plus an explicit tradeoff callout.
4. Recommendation status is deterministic, coverage-aware, and **never** auto-forces the route.
5. Map shows selected vs alternate geometry; quality overlay follows selection.
6. `/api/route` returns `routes[]` without new infrastructure.
7. Unit tests cover diversity, comparison, coverage, and recommendation cases above.
8. Prototype disclosure remains visible.
9. No community reports, PostGIS, sensors, navigation alerts, or opaque composite scores.

---

## Appendix — Divergence from implementation-plan Phase 7

`docs/implementation-plan.md` still lists ranking modes with a simple weighted score. For the portfolio MVP, **explicit tradeoffs + advisory recommendation** replace weighted ranking. A future phase may add a “Balanced” _presentation mode_ that only **sorts/filter emphasis**, still without a hidden fused score — or may revisit weights with strong product justification.
)
