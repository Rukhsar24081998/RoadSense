# Phase 8 — Passive Observation Detection Design

**Status:** Design review (approved for implementation after this document)  
**Date:** 2026-08-09  
**Related:** [`phase-4-road-quality-design.md`](./phase-4-road-quality-design.md), [`phase-6-journey-quality-design.md`](./phase-6-journey-quality-design.md), [`phase-7-route-comparison-design.md`](./phase-7-route-comparison-design.md), [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md), [`milestones.md`](./milestones.md), [`../ProblemStatement.md`](../ProblemStatement.md), [`../implementation-plan.md`](../implementation-plan.md)

---

## Objective

Establish a **technically credible MVP foundation** for passive road-condition detection so RoadSense can eventually turn phone GPS + motion signals into `RoadQualityObservation` evidence — without requiring the driver to photograph or manually report every bad-road section.

```text
Phone / SensorTrace (replay)
  → preprocessing + anomaly detection
  → RoughnessEvent (internal)
  → RoadQualityObservation (sourceKind: sensor)
  → route-relative association → RoadSegment
  → (later) Assessment fusion
```

Phase 8 is **pipeline + replay + observation production**. It is **not** a production ML pothole detector, not live driving alerts, and not automatic score rewriting from a single noisy spike.

---

## Scope note vs `implementation-plan.md`

| Document                          | “Phase 8” historically meant                                           |
| --------------------------------- | ---------------------------------------------------------------------- |
| `implementation-plan.md`          | Passive **navigation look-ahead alerts** (consume existing quality)    |
| `implementation-plan.md` Phase 12 | Sensor-based roughness exploration                                     |
| **This design**                   | Passive **observation detection foundation** (produce sensor evidence) |

This design **pulls forward the sensor-observation foundation** needed by the product insight, while keeping **look-ahead alerts** and **assessment fusion** out of Phase 8. Alerts remain a later consumer of quality data; fusion remains Phase 13 territory.

---

## 1. Current architecture analysis

RoadSense already has the correct layered model (Phases 4–7):

```text
RouteSummary
  → RoadSegment[]          (arc-length fromMeters/toMeters)
  → RoadQualityObservation[]  (evidence)
  → RoadQualityAssessment[]   (belief)
  → RouteQualityAnalysis
  → JourneyQualityInsight
```

Relevant facts from the codebase:

| Piece                                    | Status                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| `EvidenceSourceKind` includes `"sensor"` | Already defined                                                                     |
| `RoadQualityObservation`                 | Evidence row with `trust`, `isPrototype`, optional meter range + `location`         |
| `ObservationKind`                        | `pothole_cluster` \| `rough_surface` \| `waterlogging` \| `construction` \| `other` |
| Association                              | Meter-range overlap → segments (`observations.ts`)                                  |
| `RoadQualityProvider`                    | `analyzeRoute` → full analysis; prototype fixtures only today                       |
| Linear geometry helpers                  | `buildCumulativeRoute`, `pointAtDistance`, haversine in `geoDistance.ts`            |
| Route comparison (Phase 7)               | Consumes journey insights; independent of observation producers                     |

**How a future sensor observation enters the system:**

```text
Journey (selected RouteSummary)
  → Sensor / Observation Producer  (NEW in Phase 8)
  → RoadQualityObservation[]       (existing type, sourceKind: "sensor")
  → assign to RoadSegment via meters (existing)
  → Assessment / RouteQualityAnalysis (existing pipeline; fusion rules later)
  → JourneyQualityInsight (unchanged derivation)
```

**Do not** create a parallel quality score model for sensors. Sensors are another **evidence producer**.

---

## 2. Phase 8 problem definition

### Product problem

Drivers cannot safely photograph or tap-report every hazard while moving. Passive signals should eventually contribute evidence.

### Engineering problem (Phase 8)

Prove we can:

1. Ingest a time-ordered sensor stream (initially **replayed fixtures**).
2. Detect **possible** road anomalies with a deterministic, testable algorithm.
3. Deduplicate spikes that belong to one physical event.
4. Attach events to a route via GPS → meter linear reference.
5. Emit valid `RoadQualityObservation` rows with honest confidence and prototype labelling.
6. Keep assessment/score mutation conservative (or deferred).

### Non-goals (Phase 8)

- Confirmed pothole classification
- ML / CV / external AI
- Live browser background tracking as the primary path
- Real-time “anomaly ahead” driving alerts
- PostGIS / OSM way matching
- Auto-updating segment scores from one observation
- Native production mobile app rewrite

---

## 3. Sensor capability analysis

### Signals that matter conceptually

| Signal                     | Role                                   |
| -------------------------- | -------------------------------------- |
| Timestamp                  | Ordering, clustering                   |
| GPS (lat/lon)              | Geographic + route association         |
| Speed                      | Context for magnitude interpretation   |
| Accelerometer (ax, ay, az) | Primary roughness / impact proxy       |
| Gyroscope                  | Optional; orientation / rotation noise |
| Heading                    | Optional; future map-matching aid      |
| GPS accuracy               | Confidence down-weight                 |

### Web / PWA (current Next.js app)

| Capability                          | Reality                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `Geolocation`                       | Available with permission; accuracy varies; background unreliable       |
| `DeviceMotionEvent` / accelerometer | Partial; iOS often requires user gesture + HTTPS; sampling inconsistent |
| Gyroscope / orientation             | Browser-dependent; often noisy or gated                                 |
| Continuous drive capture            | **Not reliable** across browsers, especially backgrounded tabs          |
| Battery / mount control             | Poor                                                                    |

**Explicit statement:** The current Next.js web application **cannot** be treated as a dependable cross-browser sensor capture platform for production-grade passive detection. It remains the right **product shell** and **replay/demo host**.

### Native mobile (future)

| Capability                 | Reality                                               |
| -------------------------- | ----------------------------------------------------- |
| High-rate IMU + GPS        | Strong (with permission)                              |
| Foreground journey capture | Feasible                                              |
| Background tracking        | Possible with careful UX/OS policy; privacy-sensitive |
| Consistent sampling        | Much better than web                                  |

### Portfolio MVP practical path

1. **Phase 8 core:** deterministic **replay** of prototype sensor traces in the web app.
2. **Optional later:** experimental opt-in web capture (best-effort, labelled experimental).
3. **Later:** native companion for real capture → same observation schema.

---

## 4. Recommended MVP signal strategy

### Alternatives compared

| Approach                   | Complexity     | Browser feasibility                      | Data needs | False positives             | Portfolio value    | Extensibility   |
| -------------------------- | -------------- | ---------------------------------------- | ---------- | --------------------------- | ------------------ | --------------- |
| 1. Accelerometer-only      | Low            | Weak without GPS association             | Low        | High                        | Low (no geography) | Poor            |
| **2. Accelerometer + GPS** | **Medium-low** | **Replay: excellent; live web: limited** | **Low**    | **Medium**                  | **High**           | **Strong**      |
| 3. Accel + gyro + GPS      | Medium         | Harder on web                            | Medium     | Slightly better orientation | Medium             | Good            |
| 4. ML classifier           | High           | Needs labelled drives                    | High       | Unknown until trained       | Misleading for MVP | Good later      |
| 5. External CV             | High           | Offline of phone drive                   | Imagery    | Different failure modes     | Separate track     | Parallel source |

### Recommendation (ONE MVP)

**Accelerometer + GPS**, processed with **deterministic signal processing**, fed primarily by **prototype replay traces**.

Gyroscope is **optional metadata** in the trace format but **not required** for MVP detection. ML and CV are deferred.

---

## 5. Sensor normalization approach

Phone orientation is unknown (flat, tilted, dash mount, pocket).

### Recommended simplest defensible MVP

1. **Use acceleration magnitude**  
   \(a = \sqrt{a_x^2 + a_y^2 + a_z^2}\)  
   Orientation-agnostic first approximation.

2. **Estimate gravity** with a slow exponential moving average (EMA) of magnitude **or** of the 3-axis vector, then compute **dynamic acceleration**:  
   \(a_{dyn} = |a - g_{est}|\)  
   (vector form preferred when axes available: \(a_{dyn} = \| \mathbf{a} - \mathbf{g}_{est} \|\)).

3. **Window statistics** (e.g. 0.5–1.0 s): RMS of \(a_{dyn}\), peak \(a_{dyn}\), optional jerk \(\Delta a / \Delta t\).

4. **Do not** assume a fixed phone axis (“Z = vertical”) in MVP.

5. Skip high-pass IIR sophistication beyond EMA gravity removal unless tests demand it.

This is imperfect (mount resonance, suspension differences) but honest, testable, and orientation-tolerant enough for a prototype.

---

## 6. Speed handling

Same peak at 5 km/h ≠ same meaning at 80 km/h.

### MVP rules

| Speed                       | Behavior                                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unknown / missing           | Allow detection with **reduced trust** (cap confidence); mark `speedContext: "unknown"` in event metadata                                        |
| &lt; ~8 km/h                | Suppress impact-style detections (parking lot / idle phone movement) unless RMS stays elevated over a longer window (optional “crawl roughness”) |
| ~8–120 km/h                 | Normal detection; optionally scale threshold lightly with speed (e.g. slightly higher peak threshold at higher speed)                            |
| Implausible GPS speed jumps | Treat speed as unreliable → fall back to unknown-speed policy                                                                                    |

**Do not** build a physics vehicle model. A small piecewise threshold table is enough.

---

## 7. GPS association

### Phase 8 approach: route-relative linear referencing (current prototype)

Compatible with Phase 4:

```text
Sensor event GPS (lat, lon)
  → nearest point on selected RouteSummary geometry
  → meter position along route
  → optional ±δ meter corridor
  → RoadQualityObservation.fromMeters / toMeters
  → overlap → RoadSegment
```

### Future approach (not Phase 8)

OSM way IDs / network identity via map matching + PostGIS — **deferred**. Observation rows already allow `location` + meters; later `networkRef` can be added without changing the evidence concept.

### Off-route / poor GPS

| Condition                                                    | Behavior                                                                                     |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Distance to polyline &gt; threshold (e.g. 40–75 m)           | Emit **unassociated** observation (location only) **or** drop for MVP route-bound mode       |
| Horizontal accuracy worse than threshold (e.g. &gt; 30–50 m) | Keep event but lower trust; widen meter window                                               |
| No active route                                              | Allow orphan observations for future offline aggregation; MVP replay always supplies a route |

**MVP default:** route-bound association only (observations without a nearby route meter are discarded or flagged `unassociated` in tests, not shown as segment evidence).

---

## 8. Route-relative linear referencing (algorithm)

Given selected route `R` and event at time `T` with GPS `P`:

1. Build cumulative arc-length for `R.geometry` (existing `buildCumulativeRoute`).
2. Find nearest point on polyline to `P` (reuse equirectangular segment search similar to Phase 7 diversity helper).
3. Convert nearest point → `meter` along route.
4. If nearest distance &gt; `maxSnapMeters`, mark unassociated.
5. Create observation window:  
   `fromMeters = max(0, meter - halfWidth)`  
   `toMeters = min(routeLength, meter + halfWidth)`  
   MVP `halfWidth ≈ 25–50 m` (covers GPS lag + short anomaly length).
6. Set `location` to GPS (or snapped point — prefer **raw GPS** in observation; snapped used only for meters).
7. After segments exist, set `segmentId` when unique overlap; if multiple, prefer max overlap length.

**Assumptions:** user is following the selected RoadSense route; GPS is roughly contemporaneous with IMU samples; single active journey.

---

## 9. Observation taxonomy

### Principle

A sensor spike is a **possible road anomaly**, never a confirmed pothole.

### Smallest MVP taxonomy

Keep existing kinds; **add one** sensor-native kind:

| Kind                | Use                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `rough_surface`     | Sustained elevated RMS (stretch of roughness)                                            |
| `vibration_anomaly` | **NEW** — short impact / spike cluster (possible bump, joint, pothole, braking artifact) |
| Existing others     | Unchanged for community/prototype                                                        |

**Do not** add `pothole_candidate` / `speed_bump_candidate` as separate kinds in MVP — those claim semantics we cannot defend. Encode nuance in `summary` + severity + trust.

User-facing copy examples:

- “Possible rough-road vibration (sensor, prototype)”
- “Possible impact anomaly (sensor, prototype)”

Never: “Pothole detected.”

---

## 10. Confidence strategy

Observation `trust` (0–1) remains **evidence weight**, separate from journey score prominence (Phase 6).

### MVP trust inputs (multiplicative or min-of caps)

| Factor                      | Effect                                                                       |
| --------------------------- | ---------------------------------------------------------------------------- |
| Peak / RMS vs threshold     | Stronger signal → higher base trust (capped)                                 |
| Speed context known         | Slight boost vs unknown                                                      |
| GPS accuracy good           | Slight boost; poor accuracy lowers trust                                     |
| Cluster size (after dedupe) | Single spike: low–medium; repeated consistent spikes in cluster: medium      |
| Prototype / replay          | Always `isPrototype: true`; trust still computed but UI discloses simulation |

**Hard caps for Phase 8:** sensor observation trust ≤ `0.45` (experimental). Never alone rewrite a high-confidence prototype/community assessment in MVP.

Confidence is **not** folded into the 0–100 score formula.

---

## 11. Deduplication strategy

One physical event → many IMU spikes.

### Deterministic MVP clustering

1. Detect raw peak crossings (candidate hits).
2. **Temporal cluster:** merge hits within `Δt ≤ 1.5–2.0 s`.
3. **Spatial cluster:** merge if GPS distance ≤ `15–25 m` (or meter-along-route ≤ same).
4. Emit **one** `RoughnessEvent` / observation per cluster (peak = max; duration = first→last).
5. **Cooldown:** after emitting, suppress new clusters of same class within `~30–50 m` / `~3–5 s` unless magnitude is substantially higher (e.g. ≥ 1.5×).

No DB required — in-memory for a journey / replay pass.

---

## 12. Observation → assessment boundary

**Critical separation:**

| Layer                                | Phase 8 responsibility                              |
| ------------------------------------ | --------------------------------------------------- |
| Detection → `RoadQualityObservation` | **In scope**                                        |
| Assessment score/band mutation       | **Out of scope** for automatic single-event updates |

### Minimum evidence rule (policy for later fusion; document now)

- 1 sensor observation → candidate evidence only (listable, linkable).
- Repeated independent journeys / many clusters → future fusion may nudge assessment with low weight.
- Phase 8 prototype provider may **optionally** attach sensor observations into `RouteQualityAnalysis.observations` for demo provenance **without** changing template scores.

**Recommended Phase 8 behavior:** produce observations; show a post-journey count; **do not** change known-only distance-weighted scores from sensor events alone.

---

## 13. Replay / simulation design

### Why first-class

Desktop validation without driving; deterministic tests; portfolio demos; no dependence on flaky web IMU.

### Fixture format (`data/prototype/sensor-traces/`)

```json
{
  "id": "trace-demo-rough-01",
  "version": "0.1.0-prototype",
  "isPrototype": true,
  "disclosure": "Simulated sensor trace for RoadSense prototype. Not real road-condition data.",
  "routeHint": {
    "label": "Synthetic corridor A",
    "optionalRouteId": null
  },
  "sampleHz": 50,
  "samples": [
    {
      "t": 0.0,
      "lat": 23.6693,
      "lon": 86.1511,
      "speedMps": 12.5,
      "ax": 0.1,
      "ay": 0.05,
      "az": 9.81,
      "accuracyM": 8
    }
  ]
}
```

Optional fields: `gx, gy, gz`, `headingDeg`.

### Replay engine

```text
SensorTrace JSON
  → SensorTracePlayer (deterministic, no wall-clock required)
  → same pipeline as live capture would call
  → RoughnessEvent[] → RoadQualityObservation[]
```

All outputs: `sourceKind: "sensor"`, `isPrototype: true`, sourceLabel like `"Prototype sensor replay"`.

UI must show the same prototype disclosure family as Phase 5–7.

---

## 14. Future mobile architecture

```text
Now (Phase 8):
  Next.js app
    → SensorTrace replay
    → Observation pipeline
    → existing RoadQuality types / optional demo panel

Next:
  Optional experimental web capture (foreground only, explicit consent)
    → same pipeline

Later:
  Native app (or Capacitor wrapper)
    → permissioned IMU+GPS session
    → on-device feature extraction preferred
    → upload Observation DTOs (not raw continuous dumps by default)
    → same RoadQualityObservation schema
```

**The Next.js app is not rewritten** into a mobile app in Phase 8.

---

## 15. Privacy and safety principles

1. **Consent first** — no sensor/GPS capture without clear opt-in.
2. **Purpose limitation** — road-quality evidence only.
3. **Minimize raw retention** — prefer derived events/observations over indefinite raw IMU storage.
4. **No background tracking in Phase 8.**
5. **Anonymize** before any future multi-user aggregation (no unnecessary device identifiers in fixtures).
6. **Passive UX** — no UI that asks the driver to tap, photograph, or “confirm pothole” while moving.
7. **Safety copy** — sensor insights are informational; driver remains responsible.
8. Replay fixtures contain no real PII.

---

## 16. Provider architecture

### Smallest extension

Do **not** invent a second quality model.

```text
ObservationProducer (interface)
  - PrototypeFixtureProducer   (existing, via RoadQualityProvider)
  - SensorObservationProducer  (NEW)  // replay or live → RoadQualityObservation[]
  - (later) Community / Vision / Dataset producers

RoadQualityProvider
  - remains the analysis façade
  - may compose producers when fusing (later)
```

Phase 8 MVP can keep `PrototypeRoadQualityProvider` unchanged for scores, and run `SensorObservationProducer` **alongside** for demo/tests. A thin `CompositeRoadQualityProvider` is optional and **not required** if UI only shows sensor results in a separate post-journey panel.

Avoid a heavy `RoadObservationProvider` name unless it stays a tiny interface:

```ts
interface ObservationProducer {
  readonly id: string;
  readonly isPrototype: boolean;
  produceForRoute(input: {
    route: RouteSummary;
    trace?: SensorTrace;
  }): Promise<RoadQualityObservation[]>;
}
```

---

## 17. Future data-source compatibility

All sources converge on `RoadQualityObservation`:

| Source            | `sourceKind` | Notes   |
| ----------------- | ------------ | ------- |
| Fixtures          | `prototype`  | Today   |
| Sensors           | `sensor`     | Phase 8 |
| Community         | `community`  | Later   |
| Vision            | `vision`     | Later   |
| External datasets | `dataset`    | Later   |

Assessment fusion (Phase 13) weighs `trust`, freshness, and source kind — still one segment belief model.

---

## 18. Real-world limitations

A phone vibration spike **may** indicate:

- pothole, rough asphalt, speed bump, expansion joint
- hard braking / acceleration
- door slam, phone handling, loose mount
- vehicle suspension / tire differences
- gravel intentional surface

Therefore:

> **Sensor anomaly ≠ confirmed pothole.**

Product language, confidence caps, and assessment boundaries must preserve this uncertainty. Vehicle and mount variance dominate; cross-phone calibration is out of MVP scope.

---

## 19. Alternatives considered

| Alternative                         | Verdict                                                      |
| ----------------------------------- | ------------------------------------------------------------ |
| Live web sensors as Phase 8 primary | Reject — unreliable across browsers                          |
| Accel-only without GPS              | Reject — not route-aware                                     |
| Immediate ML classifier             | Reject — data/label burden; false precision                  |
| CV dashcam as Phase 8               | Reject — different track; violates passive-phone MVP         |
| Auto score updates from one spike   | Reject — trust destruction                                   |
| Full native app rewrite now         | Reject — unnecessary for foundation                          |
| Look-ahead alerts as Phase 8 core   | Defer — consumes quality; separate from detection foundation |

---

## 20. Recommended MVP architecture

```text
SensorTrace (fixture | future live buffer)
  ↓
SensorPreprocessor
  (magnitude, gravity EMA, windows, speed context)
  ↓
AnomalyDetector
  (thresholds, speed gates)
  ↓
EventClusterer (dedupe)
  ↓
RoutePositionResolver
  (GPS → meters on RouteSummary)
  ↓
ObservationBuilder
  → RoadQualityObservation (sourceKind: sensor, isPrototype)
  ↓
validateObservation()
  ↓
Demo / tests / optional analysis.observations append
  ↓
(Assessment fusion explicitly deferred)
```

### Layer responsibilities

| Module          | Responsibility                                      |
| --------------- | --------------------------------------------------- |
| Preprocessor    | Orientation-tolerant features                       |
| Detector        | Candidate spikes / rough windows                    |
| Clusterer       | One physical event → one event                      |
| Resolver        | Geography → linear reference                        |
| Builder         | Map to existing observation schema                  |
| Provider façade | Unchanged scoring unless explicitly composing later |

---

## 21. File / module plan

**Create (when implementing — not now):**

| Path                                                        | Purpose                                                        |
| ----------------------------------------------------------- | -------------------------------------------------------------- |
| `docs/architecture/phase-8-passive-observation-design.md`   | This document                                                  |
| `src/types/sensor.ts`                                       | `SensorSample`, `SensorTrace`, `RoughnessEvent`, speed context |
| `src/lib/sensors/preprocessSensorSamples.ts`                | Magnitude, gravity EMA, windows                                |
| `src/lib/sensors/detectAnomalies.ts`                        | Threshold detection + speed gates                              |
| `src/lib/sensors/clusterSensorEvents.ts`                    | Temporal/spatial dedupe                                        |
| `src/lib/sensors/resolveRoutePosition.ts`                   | GPS → meters on route                                          |
| `src/lib/sensors/buildSensorObservations.ts`                | Event → `RoadQualityObservation`                               |
| `src/lib/sensors/replaySensorTrace.ts`                      | Deterministic player                                           |
| `src/lib/sensors/ObservationProducer.ts`                    | Tiny producer interface                                        |
| `data/prototype/sensor-traces/*.json`                       | Prototype traces + README disclosure                           |
| Colocated `*.test.ts`                                       | Pipeline unit tests                                            |
| Optional UI: `src/components/sensors/SensorReplayPanel.tsx` | Post-journey “N possible anomalies” demo (non-driving)         |

**Modify (minimal, later implementation):**

| Path                              | Change                                       |
| --------------------------------- | -------------------------------------------- |
| `src/types/roadQuality.ts`        | Add `vibration_anomaly` to `ObservationKind` |
| `src/lib/quality/observations.ts` | Accept new kind in validation if needed      |
| `data/prototype/README.md`        | Point to sensor-trace disclosure             |
| Provider README / ADR note        | Sensor producer planned                      |

**Do not add:** database, PostGIS, native app package, alert engine, ML deps.

---

## 22. Testing strategy

### Preprocessing

- Gravity estimate converges on static phone
- Tilted vs flat traces yield similar \(a_{dyn}\) peaks for same synthetic bump
- Missing samples / irregular Δt handled
- Noise floor does not trigger events

### Detection

- Smooth road → zero/few events
- Rough stretch → `rough_surface`-style sustained events
- Strong impact → `vibration_anomaly`
- Speed-bump-like short cluster → one clustered event
- Hard braking synthetic pattern → suppressed or low-trust if speed-change feature available; otherwise documented FP class

### GPS association

- On-route point → correct meter ± tolerance
- Between vertices → interpolated meter
- Far off-route → unassociated / dropped
- Poor `accuracyM` → lowered trust / wider window

### Deduplication

- Burst of spikes → one observation
- Two events 200 m apart → two observations
- Cooldown suppresses near-duplicate

### Observation creation

- `sourceKind === "sensor"`
- `isPrototype === true`
- trust in range; summary non-claiming
- meters + location present when associated

### Replay

- Same fixture → identical event count, meters, trusts (deterministic)

---

## 23. Risks and mitigations

| Risk                              | Mitigation                                                      |
| --------------------------------- | --------------------------------------------------------------- |
| Web sensor unavailability         | Replay-first MVP; honest docs                                   |
| Phone orientation                 | Magnitude + gravity EMA                                         |
| Vehicle / mount differences       | Low trust caps; prototype labelling                             |
| False positives                   | Speed gates, clustering, non-claiming copy                      |
| GPS drift                         | Snap threshold; accuracy-based trust                            |
| Speed dependency                  | Piecewise thresholds; unknown-speed fallback                    |
| Privacy                           | Consent; no Phase 8 background tracking; minimize raw retention |
| Battery                           | Replay has none; future capture = foreground journey only       |
| Driving distraction               | No interactive driving UI; post-journey summary only            |
| Synthetic mistaken for real       | `isPrototype`, disclosure strings, sourceLabel                  |
| Single observation changes scores | Explicit assessment boundary — no auto score mutation           |
| Scope confusion with alerts       | This design ≠ look-ahead alerts                                 |

---

## Definition of Done (for future Phase 8 implementation)

Phase 8 implementation is complete when:

1. Sensor trace fixture format exists and is labelled prototype/simulated.
2. Deterministic replay runs through preprocess → detect → cluster → resolve → observe.
3. Outputs are valid `RoadQualityObservation` with `sourceKind: "sensor"`.
4. Route-relative meters associate events to the selected route when on-path.
5. Near-duplicate spikes collapse to one observation.
6. Copy never claims confirmed potholes.
7. Assessment scores are **not** auto-updated from a single sensor event.
8. Unit tests cover the strategy sections above.
9. Next.js app remains the host; no native rewrite; no PostGIS/OSM matching/ML/CV/alerts.
10. Typecheck / lint / format / tests / build pass.

---

## Appendix — Product language

| Prefer                     | Avoid                        |
| -------------------------- | ---------------------------- |
| Possible rough-road event  | Pothole detected             |
| Sensor anomaly (prototype) | Confirmed hazard             |
| Treat cautiously           | Your road is safer           |
| Post-journey summary       | Tap to confirm while driving |
| )                          |
