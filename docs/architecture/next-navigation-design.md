# Next — In-journey navigation experience (design review)

**Status:** Approved for implementation (decisions locked 2026-08-09)  
**Implementation:** Done (prototype Navigation Mode — slices 1–10)  
**Date:** 2026-08-09  
**Type:** Product + architecture design  
**Related:** [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md), [`phase-6-journey-quality-design.md`](./phase-6-journey-quality-design.md), [`../ProblemStatement.md`](../ProblemStatement.md)

---

## 1. Objective

Evolve RoadSense from a **route planner** into a **usable navigation experience** whose core promise is:

> While I'm driving, RoadSense should tell me about poor road conditions ahead without requiring me to interact with the phone.

This design covers:

1. Start Journey / Start Navigation
2. Use current location
3. Navigation-mode UI
4. Moving user location marker
5. Camera-follow behavior
6. Route progress
7. Look-ahead road-quality warnings
8. Poor/moderate alerts before the driver reaches that section
9. Arrival detection
10. End Journey
11. Navigation-mode mobile-first layout

---

## 2. Approved product decisions (locked)

| Topic               | Decision                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Auto re-route       | **Defer.** Off-route pauses look-ahead alerts only. Preserve existing route. No new routing behavior.                         |
| TTS / voice         | **Defer.** Visual alerts only. Architecture stays open for future voice delivery.                                             |
| Moderate vs poor    | **Poor = primary/prominent.** Moderate = secondary, less intrusive. Bands unchanged.                                          |
| Look-ahead distance | **~800 m** fixed for this implementation; **configurable** for later evolution. No speed-scaling yet.                         |
| Platform            | Planning: desktop + mobile. Navigation: **mobile-first**, usable on desktop. **One** nav architecture.                        |
| Driver interaction  | Alerts are **passive/informational**. No required taps. No photos, pothole reporting, or other driver input for this feature. |

---

## 3. Non-goals (explicit)

| Out of scope now                           | Why                                                |
| ------------------------------------------ | -------------------------------------------------- |
| Phase 11 as previously defined             | Replaced by this navigation track                  |
| Auto re-route / new OSRM behavior          | Deferred (approved)                                |
| Text-to-speech                             | Deferred (approved)                                |
| Speed-scaled look-ahead                    | Deferred (approved)                                |
| Computer vision                            | Deferred                                           |
| Live sensor capture UI                     | Deferred                                           |
| Community / manual reporting while driving | Deferred — safety                                  |
| PostGIS / OSM way matching                 | Deferred                                           |
| New mapping / routing provider             | Keep MapLibre + OpenFreeMap + OSRM + Nominatim     |
| New road-quality model                     | Reuse existing fusion → assessment → insight stack |
| Separate mobile vs desktop nav codebases   | One shared mode                                    |
| Redesign of the working map renderer       | Planning-mode map behavior stays intact            |

---

## 4. Architecture constraint (unchanged)

```text
OSRM
  → RouteSummary
  → RoadSegment[]
  → RoadQualityAssessment[]   (Phase 9 fusion; NYC/prototype providers)
  → RouteQualityAnalysis
  → JourneyQualityInsight
```

**Navigation session consumption path (approved):**

```text
GPS
  → route geometry
  → progressMeters
  → current RoadSegment
  → existing RoadQualityAssessment
  → JourneyQualityInsight
  → look-ahead sections
  → navigation alert (visual)
```

Navigation mode **consumes** this stack. It does not invent parallel quality scores, bands, or overlays.

**Do not change:** MapLibre, OpenFreeMap, OSRM, `RoadSegment` model, Phase 9 fusion, existing quality overlay (`roadsense-quality`).

Map layers already in use remain the presentation surface:

- `roadsense-route` / casing — navigation polyline
- `roadsense-quality` — band-colored segments
- HTML markers — planning endpoints; navigation adds a **live location** marker

---

## 5. Product mode distinction

### Planning mode — “Where should I go?”

- Search origin / destination
- Use current location (as a place, optional)
- Get route
- Compare routes
- Inspect road quality on the map
- Review journey quality in the planner panel

Planning supports **desktop and mobile**. The existing large trip planner + map exploration remains appropriate here.

### Navigation mode — “What’s ahead of me?”

- Current location / live puck
- Route progress
- Follow camera
- Upcoming road-quality condition
- Poor (primary) / moderate (secondary) look-ahead alerts
- Off-route state (alerts paused)
- End Journey

**When Navigation Mode starts, the large planning panel must not dominate the map.** Collapse, hide, or replace it with thin nav chrome. Same underlying map instance and layers.

**Rule:** Entering navigation must not break planning. Ending navigation returns to planning with the same route summary available (unless the user clears the trip).

| Concern     | Planning                             | Navigation                                                  |
| ----------- | ------------------------------------ | ----------------------------------------------------------- |
| Purpose     | Decide the route                     | Follow the route safely                                     |
| Primary UI  | Planner panel + map                  | Map-first; thin status + alert banner                       |
| Camera      | Pan/zoom + fitBounds                 | Follow user; Recenter after pan                             |
| Location    | Search (+ optional current place)    | Continuous GPS                                              |
| Quality UI  | Summary, comparison, segment inspect | Glanceable look-ahead only                                  |
| Interaction | Full trip controls                   | End Journey / Recenter only — no alert interaction required |
| Voice       | N/A                                  | None in this implementation                                 |

---

## 6. Journey lifecycle

```text
Planning
  → (route selected + quality available)
  → Start Journey
  → NavigationActive
  → (optional: OffRoute / LowAccuracy degraded states)
  → Arrived | UserEnded
  → End Journey cleanup
  → Planning
```

### 6.1 Start Journey / Start Navigation

**Preconditions (all required):**

1. Selected `RouteSummary` with `geometry.length >= 2`
2. `RouteQualityAnalysis` / `JourneyQualityInsight` for that route (or explicit “quality unavailable — navigate with route only” confirm)
3. Geolocation permission granted (dev-only simulated progress is not a production path)
4. User confirms Start Journey (explicit CTA — never auto-start)

**On start:**

- Switch UI chrome to navigation layout (planner no longer dominates)
- Bind live GPS watcher
- Create/update live location marker
- Enable camera-follow
- Initialize progress + look-ahead from existing analysis
- Reset `AlertMemory` for this journey session

### 6.2 End Journey

**Triggers:**

- User taps End Journey
- Arrival detected (see §13)
- Fatal location permission revocation mid-trip (end with message)

**On end:**

- Stop GPS watcher
- Disable camera-follow; restore planning camera affordances
- Clear live marker / alert banners / progress chrome / off-route state
- Restore planning chrome
- Preserve route + quality panel for review

---

## 7. Current location

### 7.1 Source

Browser **Geolocation API** (`watchPosition`):

- `enableHighAccuracy: true`
- Reasonable `maximumAge` (e.g. 1–2 s) and `timeout`
- No third-party location SDK

### 7.2 “Use current location” in planning

- **Use current location** as Origin (destination remains search-based unless later extended)
- Same Place model; label e.g. “Current location”
- Does **not** start navigation by itself

### 7.3 Live location in navigation

Continuous updates feed: puck → snap/progress → camera → look-ahead.

---

## 8. GPS → route meters (progress model)

### 8.1 Route meter axis

Precompute once at Start Journey from `RouteSummary.geometry`:

- Cumulative distance along the LineString: `s ∈ [0, route.distanceMeters]`
- Segment boundaries from existing `RoadSegment[]`

**Prefer OSRM `distanceMeters` as the progress denominator**; scale geometry arc-length if needed.

### 8.2 Snap GPS to route

Each fix `(lng, lat, accuracyMeters, timestamp)`:

1. Nearest point on `RouteSummary.geometry`
2. Accept if snap distance ≤ `maxSnapMeters` (default **35 m**; widen with poor accuracy — §14)
3. Compute `progressMeters`; light smoothing (reject large backward jumps unless off-route)

```text
GPS fix
  → nearest point on RouteSummary.geometry
  → progressMeters
  → current RoadSegment (by meter range)
  → remainingMeters = route.distanceMeters - progressMeters
```

### 8.3 Current route segment

`currentSegment` = `RoadSegment` whose `[fromMeters, toMeters)` contains `progressMeters`.

Band/assessment from existing `RoadQualityAssessment`. **Alerts are about ahead**, not nagging about pavement already under the wheels.

---

## 9. Look-ahead road-quality warnings

### 9.1 Purpose

Inform the driver of **upcoming** less-than-good road so they can adjust attention — without map study or required interaction.

### 9.2 Look-ahead window (configurable)

| Parameter              | Default | Notes                                                              |
| ---------------------- | ------- | ------------------------------------------------------------------ |
| `lookaheadMeters`      | **800** | Fixed for this ship; configurable for later (no speed scaling yet) |
| `minAlertLengthMeters` | **80**  | Ignore tiny blips                                                  |
| `alertLeadMinMeters`   | **150** | Approaching cue band                                               |
| `passClearMeters`      | **40**  | Clear after leaving section                                        |

Prefer Phase 6 **`JourneyQualitySection`** merges for calmer alerts; fall back to segment ranges if needed.

```text
window = (progressMeters, progressMeters + lookaheadMeters]
candidates = sections in window
             where band ∈ {poor, moderate}
             and lengthMeters >= minAlertLengthMeters
```

Selection priority:

1. Nearest **poor** section in window (primary)
2. Else nearest **moderate** section (secondary)

Unknown never alerts. Bands remain those from `RoadQualityAssessment`.

### 9.3 Alert urgency (not equal)

| Band         | Role              | Presentation                                    |
| ------------ | ----------------- | ----------------------------------------------- |
| **Poor**     | Primary warning   | Stronger banner/weight; “Poor road ahead”       |
| **Moderate** | Secondary warning | Quieter / less intrusive; “Moderate road ahead” |
| Unknown      | No alert          | —                                               |

Do **not** treat moderate and poor as equally urgent.

### 9.4 When an alert appears

All must hold:

1. `NavigationActive` and **not** OffRoute / unusable LowAccuracy
2. Candidate in look-ahead window
3. `0 < (fromMeters - progressMeters) ≤ lookaheadMeters`
4. Section+band not already in `AlertMemory`

**Content (visual only — no TTS in this implementation):**

- Band label (Poor / Moderate)
- Distance ahead (e.g. “in 400 m”)
- Optional length (“for about 200 m”)
- Optional small provenance hint if space (prototype vs real) — not interactive

No “tap for details”, maps-to-open, or swipe actions as part of the alert.

### 9.5 When an alert disappears

Any of:

1. `progressMeters >= toMeters + passClearMeters`
2. Superseded by a nearer higher-priority candidate (poor beats moderate)
3. Off-route or GPS unusable
4. Journey ended

Optional dismiss is **not required**. If offered later, it must not be the primary path and still writes `AlertMemory`.

### 9.6 AlertMemory (no spam)

Per journey session:

```text
AlertMemory: Set<sectionKey:band>
```

- When an alert is **shown**, add the key
- Never re-alert that section+band in the same journey
- Loops / U-turns: still suppress (quieter is safer)

### 9.7 Future voice (not implemented)

Keep a clean alert event shape (`band`, `distanceMeters`, `sectionKey`, `message`) so TTS can subscribe later without redesigning look-ahead. **This implementation delivers visual only.**

### 9.8 Safety

- Alerts are **passive and informational**
- Do **not** require the driver to tap
- Do **not** encourage interaction while driving
- No photos, manual pothole reporting, or other driver-generated input for this feature
- Glanceable: large type, high contrast, short copy

---

## 10. Moving user location marker

- Distinct from A/B markers (puck + optional accuracy halo)
- Snapped when on-route; raw when off-route
- Halo ≈ `accuracyMeters` (clamped)
- Does not replace route/quality GeoJSON layers
- Demote or hide planning A marker during nav; destination pin may remain small

---

## 11. Camera-follow behavior

**Default:** center on location; bearing from heading when moving; zoom in a comfort band (~15–17 urban).

**User pan:** pause follow; show Recenter; auto-resume after idle (~8–12 s) or on Recenter.

**Unchanged:** planning fitBounds / free exploration when not navigating; same MapLibre + OpenFreeMap stack.

---

## 12. Route progress UI

Glanceable only:

- Remaining distance (+ simple ETA from remaining fraction × duration OK)
- Thin progress fraction `progressMeters / distanceMeters`
- Active look-ahead one-liner when an alert is showing

No comparison tables or dense charts in navigation mode.

---

## 13. Arrival detection

Arrive when both:

1. `remainingMeters ≤ arrivalRadiusMeters` (default **40 m**; widen if accuracy poor)
2. Distance GPS → destination ≤ arrival radius

Then: calm “You’ve arrived”; soft auto End Journey with short undo window (~10 s) preferred over forced interaction.

---

## 14. Poor GPS accuracy

| Accuracy          | Behavior                                                          |
| ----------------- | ----------------------------------------------------------------- |
| ≤ 20 m            | Normal snap + alerts                                              |
| 20–50 m           | Widen snap; “Location accuracy limited”; alerts if snap confident |
| > 50 m or stale   | Suppress look-ahead; keep approximate puck                        |
| Permission denied | Cannot Start Journey (or exit nav)                                |

---

## 15. Off route (no auto re-route)

**Detect:** snap distance > `offRouteMeters` (default **50 m**) for several consecutive fixes.

**Approved behavior:**

1. Enter passive state: **“Off route — road alerts paused”**
2. **Pause** road-quality look-ahead alerts
3. **Preserve** the existing planned route (geometry, quality overlay, progress model)
4. Do **not** call OSRM again, do **not** replace the route, do **not** introduce new routing behavior
5. User may End Journey or continue viewing the map; if they return within snap threshold, exit OffRoute and resume look-ahead (still respecting `AlertMemory`)

---

## 16. Layout (one architecture, mobile-first)

### 16.1 Principles

- One primary visual: **map**
- One primary message: alert or quiet “roads look OK ahead”
- Thumb-reachable **End Journey** / **Recenter**
- Large planning panel **must not** dominate during navigation
- Same layout structure on desktop (usable), tuned for mobile first

### 16.2 Suggested chrome

```text
┌─────────────────────────────┐
│  Remaining · ETA            │  ← thin top status
│  [Poor road ahead · 350 m]  │  ← primary alert (if any)
│  [Moderate ahead · 600 m]   │  ← secondary only if no poor / quieter style
│  Off route — alerts paused  │  ← when off-route (replaces alerts)
├─────────────────────────────┤
│                             │
│           MAP               │
│        (follow cam)         │
│             ▲ puck          │
│                             │
├─────────────────────────────┤
│  Recenter     End Journey   │
└─────────────────────────────┘
```

### 16.3 Planning map preserved

Navigation is an **overlay mode** on the existing MapLibre map — not a fork of the renderer.

---

## 17. Data flow (navigation session)

```text
Start Journey
  ├─ RouteSummary (selected)           // unchanged
  ├─ RouteQualityAnalysis + Insight    // existing hooks
  └─ Geolocation watch
        → snap → progressMeters
        → current RoadSegment + assessment
        → camera + puck
        → look-ahead on JourneyQualitySection[] / segments
        → visual alert + AlertMemory
        → OffRoute? → pause alerts, keep route
        → Arrival?
```

No new quality provider. No new fusion formula. No TTS pipeline required now.

---

## 18. Suggested implementation slices

1. **Nav shell** — Start/End Journey, mode switch, planner de-emphasized, mobile-first chrome
2. **Location + puck + follow camera**
3. **Progress meters + snap-to-route**
4. **Look-ahead alerts** (poor primary, moderate secondary) + `AlertMemory`
5. **Arrival + LowAccuracy + OffRoute (“alerts paused”)**
6. **Polish** — Recenter, copy, a11y, reduced-motion

Each slice: `npm run validate` green; planning mode behavior preserved.

---

## 19. Success criteria

- Start Journey works with location permission on a selected route
- Map follows user; puck moves; basemap / route / quality remain visible
- Poor sections get prominent look-ahead; moderate get quieter secondary cues
- `AlertMemory` prevents repeat spam
- Off-route shows passive paused state and **does not** re-route
- Alerts are visual-only and require no taps
- Arrival or End Journey returns cleanly to planning
- MapLibre / OpenFreeMap / OSRM / fusion / quality overlay unchanged in role

---

## 20. Status

**Design approved** with the locked decisions in §2. Application code must not start until an explicit implementation request for a slice above.
