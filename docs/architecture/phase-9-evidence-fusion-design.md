# Phase 9 — Evidence Aggregation & Assessment Fusion Design

**Status:** Design review (approved for implementation after this document)  
**Date:** 2026-08-09  
**Related:** [`phase-4-road-quality-design.md`](./phase-4-road-quality-design.md), [`phase-6-journey-quality-design.md`](./phase-6-journey-quality-design.md), [`phase-7-route-comparison-design.md`](./phase-7-route-comparison-design.md), [`phase-8-passive-observation-design.md`](./phase-8-passive-observation-design.md), [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md), [`milestones.md`](./milestones.md), [`../ProblemStatement.md`](../ProblemStatement.md), [`../implementation-plan.md`](../implementation-plan.md)

---

## Objective

Phase 8 can emit passive `RoadQualityObservation` rows. Phase 9 answers:

> **When do multiple observations become meaningful evidence about a road?**

Central principle:

> **Observation ≠ Assessment.**  
> An observation is evidence. An assessment is RoadSense’s current belief about a `RoadSegment` given available evidence.

Phase 9 designs a **deterministic, explainable, versioned** evidence-aggregation layer that can produce (or refine) `RoadQualityAssessment` without claiming certainty the data cannot support.

```text
RoadSegment
  → Observations[] (any sourceKind)
  → independence / spatial / freshness aggregation
  → RoadQualityAssessment (belief)
  → RouteQualityAnalysis → JourneyQualityInsight (unchanged derivation)
```

---

## Scope note vs `implementation-plan.md`

| Document                          | “Phase 9” historically meant                                   |
| --------------------------------- | -------------------------------------------------------------- |
| `implementation-plan.md`          | **Community reporting** UI + persistence                       |
| `implementation-plan.md` Phase 13 | Full multi-source intelligence / fusion engine                 |
| **This design**                   | **Evidence aggregation foundation** (Observation → Assessment) |

This design **pulls forward the fusion foundation** needed once sensors (and later community/datasets) produce observations. **Community reporting UX/auth/DB** remains deferred (plan Phase 9). Full calibrated fusion remains Phase 13 territory; Phase 9 is the smallest defensible MVP layer.

---

## 1. Current architecture analysis

### How Phase 4 creates the layered model today

| Step                       | Implementation                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RoadSegment[]`            | `segmentizeRoute` — arc-length tessellation (~500 m); id = route + meter range                                                                                |
| `RoadQualityObservation[]` | Fixture templates → fractions → meters; `sourceKind: "prototype"`; linked by overlap                                                                          |
| `RoadQualityAssessment[]`  | **Template score/band by max meter overlap** via `createPrototypeAssessment`; observations are **linked** (`observationIds`) but **do not compute** the score |
| `RouteQualityAnalysis`     | `aggregateRouteQuality` — known-only length-weighted mean of segment scores                                                                                   |

### Observation fields (current)

`id`, `kind`, `severity`, `summary`, optional `location` / `corridor`, optional `fromMeters`/`toMeters`, `sourceKind`, `sourceLabel`, `observedAt`, `trust` (0–1), `isPrototype`, optional `segmentId`.

### Assessment fields (current)

`segmentId`, `score` (0–100 or null), `band`, `confidence`, `freshness`, `observationIds[]`, `sources[]`, `qualityModelVersion`, `method` (`prototype_template` | `unknown` | `fused`).

### How prototype observations influence assessments

**Weakly.** Overlapping observations are attached for provenance. The numeric score comes from **assessment templates**, not from observation fusion. Linked sensor-style kinds would not change scores today either.

### Sensor observations (Phase 8)

- Produced by replay pipeline with `sourceKind: "sensor"`, `isPrototype: true`, trust ≤ 0.45.
- Shown in a developer replay panel.
- **Explicitly excluded from mutating** `PrototypeRoadQualityProvider` assessments / journey scores.
- Clustering already reduces spikes → observations within one trace; independence across journeys is **not** modeled yet.

### Where fusion inserts

```text
TODAY:
  segments + fixture templates → assessments
  (+ observations attached)

PHASE 9 INSERT:
  segments + observations[]
    → fuseSegmentAssessment()   // NEW
    → assessments (method: "fused" when used)
  journey aggregate formula UNCHANGED
```

**Smallest extension:** keep types; add an assessment builder that consumes observations; keep prototype provider behavior as default for demos; allow an optional fused path for experiments / later composition.

The existing assessment model is **not wrong** — it is a prototype belief source. Fusion is an alternative/complementary `method`, already anticipated by `"fused"`.

---

## 2. Evidence model (smallest defensible)

### Clarified terms

| Term                          | Meaning                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| **Observation**               | Stored evidence row (`RoadQualityObservation`) from any producer                               |
| **Independent evidence unit** | Internal aggregation concept: one or more observations collapsed when they are not independent |
| **Assessment**                | RoadSense belief for one segment                                                               |

### Do we need a persisted `Evidence` type?

**No for MVP.** A separate Evidence table/object adds ceremony without product gain.

Use:

1. Observations as the durable evidence rows.
2. An **in-memory** `IndependentEvidenceGroup` during fusion (not required in API responses).
3. Assessment as the published belief.

If later persistence needs “group ids,” add optional `evidenceGroupId` on observations — not a new quality model.

---

## 3. Source trust (priors)

Sources must not be equal. Priors are **explicit configuration**, versioned with the quality model — not hidden magic.

### Recommended MVP priors (`SOURCE_TRUST_PRIORS`)

| `sourceKind` | Prior  | Rationale                                                                   |
| ------------ | ------ | --------------------------------------------------------------------------- |
| `prototype`  | `0.05` | Demo/synthetic only; must never dominate “real” belief                      |
| `sensor`     | `0.25` | Experimental; high FP rate; Phase 8 cap already ≤ 0.45 on observation trust |
| `community`  | `0.30` | Useful but spam/bias risk until corroborated                                |
| `vision`     | `0.35` | Depends on detector confidence; start conservative                          |
| `dataset`    | `0.55` | Verified/historical open data can be stronger when licensed & dated         |

**Effective observation weight (conceptual):**

```text
w = prior(sourceKind) × observation.trust × freshnessFactor × independenceFactor
```

capped so no single observation exceeds a global max contribution (e.g. `0.35`).

- Deterministic
- Explainable (“sensor prior 0.25 × trust 0.40 × freshness 0.9”)
- Versioned via `qualityModelVersion` / fusion config version
- Testable with golden fixtures

Prototype priors stay near-zero so synthetic data cannot silently become “verified.”

---

## 4. Multiple observations from one journey

One physical event → many observations after imperfect clustering must not count as many independent proofs.

### MVP independence key (within journey)

Collapse observations into one **independent unit** when **all** hold:

| Rule                          | MVP default                               |
| ----------------------------- | ----------------------------------------- |
| Same `sourceKind`             | required                                  |
| Same anomaly polarity family  | rough/vibration vs “good-claim” (future)  |
| Meter midpoints within        | **40 m**                                  |
| `observedAt` within           | **5 s** (or same trace-relative window)   |
| Same journey / trace identity | same `traceId` / `journeyId` when present |

**Identity fields (add lightly when implementing):** optional observation metadata or parseable provenance in `sourceLabel` / future `attrs`:

- `journeyId` (anonymous session/trip id)
- `traceId` (sensor replay/capture id)
- `sessionId` (anonymous device-session — **not** PII)

Phase 8 observations already encode trace id in `sourceLabel` / observation id — fusion should parse or add structured optional fields.

**Effect:** 4 spikes → 1 independent unit with slightly higher internal corroboration bonus (small), still **one journey’s evidence**.

---

## 5. Multiple journeys

Repeated anomalies across **independent journeys** are much stronger than repeats within one journey.

### MVP rule

Independent units with different `journeyId` (or different `traceId` when journey missing), overlapping the same segment (or midpoints within **75 m**), same adverse family, within a freshness window:

| Independent journeys (adverse) | Effect                                                   |
| ------------------------------ | -------------------------------------------------------- |
| 1                              | Candidate only — usually **insufficient** for known poor |
| 2                              | May produce **low-confidence** known assessment          |
| 3+                             | Stronger confidence (diminishing returns)                |

Count **journeys**, not raw observations.

---

## 6. Multiple users / devices

100 observations from one phone ≠ 20 phones × 2 observations.

### MVP approach (no PII)

- Prefer **`sessionId`** / **`journeyId`** as independence dimensions (opaque UUIDs).
- Cap contribution per `(sourceKind, sessionId)` per segment per day (e.g. max **1** independent unit toward the journey count).
- Do **not** store phone numbers, accounts, or hardware serials in MVP fusion inputs.
- If only `traceId` exists (Phase 8 replay), treat each trace as one session.

**Portfolio honesty:** true multi-user independence needs persistence; Phase 9 MVP can implement the **algorithm** on in-memory multi-journey fixtures without a production user DB.

---

## 7. Spatial matching (route-relative)

Continue Phase 4 linear referencing. **No OSM / PostGIS.**

### Contribution rule

Observation contributes to segment if meter ranges overlap:

```text
obs.from < segment.to && segment.from < obs.to
```

(existing `observationOverlapsMeters`).

### MVP refinements

| Topic              | Rule                                                                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minimum overlap    | Optional: require overlap ≥ **10 m** or ≥ **5%** of observation length to ignore grazing touches                                                                                          |
| Missing meters     | If no meter range: do not fuse into route segments (orphan evidence)                                                                                                                      |
| Multi-segment span | Observation may contribute to **each** overlapping segment with weight × `(overlap / observationLength)` (normalized share). Diminishing: total weight across segments ≤ full unit weight |
| Corridor           | Prefer meters; `location` alone insufficient for fusion without snap                                                                                                                      |

---

## 8. Temporal freshness

Do **not** implement `displayScore = score × freshness × confidence`.

### MVP

Freshness is a **factor on evidence weight** and a **field on assessment**, not a multiplier on the journey-level known-only mean after scores exist.

```text
ageDays = now - observedAt
freshnessFactor =
  ageDays ≤ 30   → 1.0
  ageDays ≤ 180  → 0.7
  ageDays ≤ 365  → 0.4
  else           → 0.15  (near-expired; still explainable)
```

- Assessment `freshness` = max `observedAt` among contributing independent units (most recent supporting evidence).
- Soft expiry: units with factor ≤ 0.15 cannot alone make a segment “known.”
- Journey aggregate continues to use min freshness across scored assessments for display metadata (existing behavior).

For prototype/replay demos, `now` may be fixed to fixture `baseTimeIso` for determinism.

---

## 9. Confidence vs trust (keep separate)

| Concept                   | Layer                     | Meaning                                       |
| ------------------------- | ------------------------- | --------------------------------------------- |
| **Source trust (prior)**  | Config per `sourceKind`   | How much we trust the channel type            |
| **Observation trust**     | Per observation (`trust`) | Detector / reporter confidence for this row   |
| **Assessment confidence** | Per segment belief        | Strength of **combined independent** evidence |

Relationship:

```text
assessment.confidence = f( Σ independent units' effective weights, conflict penalty )
∈ [0, 1]
```

**Never** fold these into one number in the UI without labels. Phase 6 prominence remains coverage-based for journey score display and stays separate from fusion confidence.

---

## 10. Evidence strength (ONE MVP approach)

### Recommended: capped weighted independent evidence with diminishing returns

1. Group observations → **independent units** ( §§4–6 ).
2. Each unit gets effective weight `w` ( §3 × freshness ).
3. Sum weights with diminishing returns:

```text
strength = 1 - Π (1 - w_i)    // soft OR; caps at 1
```

4. Map strength + polarity → provisional score/band **only if** thresholds met ( §12 ).
5. `assessment.confidence ≈ strength` after conflict penalty.

**Why this approach:** explainable (“two independent sensor journeys, weights 0.18 and 0.16 → strength ~0.31”), no Bayesian machinery, testable, portfolio-friendly.

**Rejected for MVP:** full Bayesian networks; opaque neural fusion; equal counting of raw observations.

---

## 11. Quality score strategy

### Recommendation: **Option A (refined)**

> Keep the journey score formula (**known-only distance-weighted mean**).  
> Improve **how segment scores are produced** when fusion runs (`method: "fused"`).

| Option                                                          | Verdict                                                |
| --------------------------------------------------------------- | ------------------------------------------------------ |
| A. Keep journey formula; improve segment score production       | **MVP**                                                |
| B. New journey score model                                      | Reject — breaks Phase 6–7 semantics                    |
| C. Leave prototype scores forever; confidence-only side channel | Incomplete — needed for unknown→known, but can coexist |

### Dual-path product behavior (Phase 9 MVP)

1. **Default product path (unchanged):** `PrototypeRoadQualityProvider` — template scores, prototype disclosure.
2. **Fusion path (new, explicit):** `fuseObservationsToAssessments(segments, observations, config)` → assessments with `method: "fused"`.
3. Optional later: composite provider that merges prototype templates with fused overlays under strict rules (prototype still labelled).

**Do not** silently replace demo scores with sensor-fused scores in the main trip planner without clear UI mode / disclosure.

Sensor-only fusion on empty templates:

- May set segment `score`/`band` when evidence sufficient.
- Otherwise leave `score: null`, `band: "unknown"`.

---

## 12. Unknown → known

**Known** means: assessment has a non-null score **and** confidence ≥ `minKnownConfidence` (MVP **0.35**) **and** at least **N independent journeys** of adverse or supportive evidence (MVP **N ≥ 2** for sensor-only; **N ≥ 1** only for high-prior dataset with trust ≥ 0.5 — still conservative).

| Evidence                                                      | Outcome                                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| No observations                                               | `unknown`                                                       |
| 1 low-trust sensor unit                                       | Stay `unknown` (list observation only)                          |
| 2+ independent sensor journeys, adverse, strength ≥ threshold | `known` poor/moderate with **low–medium** confidence            |
| Prototype template only                                       | `known` via `prototype_template` but `isPrototype` journey-wide |

Never invent good/poor from insufficient evidence.

---

## 13. Contradictory evidence

Do not blindly average “rough” and “good.”

### MVP conflict handling

1. Classify units as **adverse** (rough, vibration, pothole_cluster, waterlogging, construction) vs **benign** (future explicit “smooth” reports / dataset good) vs **neutral**.
2. If both adverse and benign independent strength ≥ 0.2:
   - Set `conflict: true` (assessment extension or explanation bit).
   - Prefer **recent higher-prior** polarity for score lean.
   - Apply **confidence penalty** (e.g. × 0.5).
   - If still below known threshold → remain `unknown` with explanation “conflicting evidence.”
3. Sensor absence is **not** benign ( §14 ).

---

## 14. Negative evidence (“no anomaly”)

**Absence of sensor anomalies ≠ good road.**

| Signal                                                   | Interpretation                                                                     |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| No observation on segment                                | Missing evidence → `unknown` (or leave prototype template if using prototype path) |
| Explicit “completed journey, sensors healthy, no events” | Optional future `coverage` metadata — **not** a good score in Phase 9              |
| Detector miss / bad mount                                | Indistinguishable from smooth — do not reward                                      |

Phase 9 must **not** implement “no pothole detected → good.”

---

## 15. Assessment model

Preserve current `RoadQualityAssessment` fields. Minimal additive extensions (optional, only if needed):

| Field                                                                          | Status                              |
| ------------------------------------------------------------------------------ | ----------------------------------- |
| Existing score/band/confidence/freshness/observationIds/sources/version/method | **Keep**                            |
| `method: "fused"`                                                              | **Use** when fusion produces belief |
| `evidenceStrength?: number`                                                    | Optional 0–1 for explainability     |
| `independentEvidenceCount?: number`                                            | Optional                            |
| `conflict?: boolean`                                                           | Optional                            |
| `explanation?: string`                                                         | Optional short reason               |

Avoid duplicating journey-level fields onto every segment unnecessarily.

---

## 16. Prototype data

| Rule                             | Behavior                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| `isPrototype: true` observations | Prior ≈ 0.05; cannot alone create non-prototype “verified” assessments                    |
| Journey `isPrototype`            | True if any contributing assessment/observation is prototype **or** provider is prototype |
| UI                               | Existing disclosure; never “RoadSense verified potholes”                                  |
| Mixing                           | If fused with only prototype+sensor-replay → still prototype journey                      |

Synthetic sensor replay remains prototype even when fused in demos.

---

## 17. Future source compatibility

All producers emit the same observation shape:

```text
Sensor / Community / Vision / Dataset / Prototype
        ↓
RoadQualityObservation
        ↓
fuseSegmentAssessment (shared)
        ↓
RoadQualityAssessment
```

No per-source parallel score models. Source differences live in **priors + trust + freshness + independence**, not separate schemas.

---

## 18. Interaction with Phase 6–7

| Layer                    | Impact                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| JourneyQualityInsight    | Unchanged derivation from `RouteQualityAnalysis`                                           |
| Known-only journey score | Unchanged formula                                                                          |
| Coverage prominence      | Unchanged                                                                                  |
| Route comparison         | Consumes insights; benefits automatically if segment beliefs change under fused provider   |
| Sensor replay UI         | May optionally show “would-be fused assessment” in demo mode without replacing live scores |

---

## 19. Alternatives considered

| Alternative                                 | Verdict                                        |
| ------------------------------------------- | ---------------------------------------------- |
| Persist full Evidence graph                 | Overkill; use independent groups in-memory     |
| Equal observation counting                  | Reject — journey independence required         |
| Replace journey score formula               | Reject — breaks Phase 6–7                      |
| Bayesian fusion                             | Defer to research/Phase 13                     |
| Community reporting as Phase 9 core         | Defer — different product slice; needs auth/DB |
| Auto-fuse sensors into default provider now | Reject — silent demo contamination             |
| Absence → good                              | Reject                                         |

---

## 20. Recommended MVP architecture

```text
Observations[] + RoadSegment[]
        ↓
groupIndependentEvidence(segment)     // journey/trace/session + space/time
        ↓
weightUnits(priors, trust, freshness)
        ↓
strength = 1 - Π(1 - w_i)
        ↓
resolvePolarity + conflict penalty
        ↓
threshold → known score/band OR unknown
        ↓
RoadQualityAssessment (method: fused | unknown)
        ↓
aggregateRouteQuality (existing)
        ↓
summarizeJourneyQuality (existing)
```

### Module responsibilities

| Module                              | Role                                              |
| ----------------------------------- | ------------------------------------------------- |
| `groupIndependentEvidence`          | Deduplicate within journey; count across journeys |
| `weightEvidence`                    | Priors × trust × freshness                        |
| `fuseSegmentAssessment`             | Strength → assessment                             |
| `fuseRouteAssessments`              | Map over segments                                 |
| Prototype provider                  | Unchanged default scores                          |
| Optional `FusedRoadQualityProvider` | Demo/experimental composition                     |

---

## 21. File / module plan (implementation later — do not create now)

| Path                                                              | Purpose                                          |
| ----------------------------------------------------------------- | ------------------------------------------------ |
| `docs/architecture/phase-9-evidence-fusion-design.md`             | This document                                    |
| `src/types/evidenceFusion.ts`                                     | Config, IndependentEvidenceGroup, fusion options |
| `src/lib/quality/fusion/sourcePriors.ts`                          | Versioned priors                                 |
| `src/lib/quality/fusion/groupIndependentEvidence.ts`              | Journey/trace clustering                         |
| `src/lib/quality/fusion/weightEvidence.ts`                        | Weights + freshness                              |
| `src/lib/quality/fusion/fuseSegmentAssessment.ts`                 | Core belief builder                              |
| `src/lib/quality/fusion/fuseRouteAssessments.ts`                  | Route-level map                                  |
| `src/lib/quality/fusion/*.test.ts`                                | Golden scenarios                                 |
| Optional `src/lib/providers/roadQuality/fused/`                   | Experimental provider                            |
| Optional observation attrs: `journeyId` / `traceId` / `sessionId` | Structured independence                          |

**Avoid:** database, PostGIS, auth, community UI, ML.

---

## 22. Testing strategy

### Independence

- 4 near-duplicate same-trace observations → 1 unit
- Same location, two traces → 2 units
- Session cap: many units same session → 1 toward journey count

### Spatial

- Overlap contributes; grazing below min overlap ignored
- Multi-segment span distributes weight

### Freshness

- Recent vs year-old weights differ
- Expired alone cannot create known

### Known threshold

- 1 sensor unit → unknown
- 2+ independent adverse → known with low confidence

### Conflict

- Adverse + benign → reduced confidence / possible unknown

### Prototype

- Prototype-only fusion remains disclosed; prior cannot dominate

### Regression

- Default prototype provider scores unchanged
- Phase 6–7 tests still pass

### Determinism

- Same inputs → same assessments

---

## 23. Risks and mitigations

| Risk                                | Mitigation                                          |
| ----------------------------------- | --------------------------------------------------- |
| False precision from fusion         | High known thresholds; low sensor prior; disclosure |
| Prototype treated as real           | Near-zero prior; journey `isPrototype`              |
| One phone floods evidence           | Session/journey caps                                |
| Absence treated as good             | Explicit non-policy                                 |
| Breaking demo UX                    | Default provider unchanged                          |
| Overbuilding Phase 13 early         | Soft-OR weights only; no DB                         |
| Conflict averaging                  | Conflict penalty + prefer unknown                   |
| Missing journey ids on Phase 8 rows | Parse trace id; add optional fields                 |

---

## Definition of Done (future Phase 9 implementation)

1. Independent-evidence grouping is deterministic and tested.
2. Source priors are explicit and versioned.
3. Freshness affects weight/confidence, not opaque score multiplication.
4. Sensor (and other) observations can produce `method: "fused"` assessments when thresholds met.
5. Insufficient evidence leaves `unknown`.
6. Absence of anomalies does not imply good.
7. Default prototype scoring path remains intact for Phase 4–7 UX.
8. No community auth/DB, PostGIS, OSM matching, ML, or live alerts.
9. Tests + typecheck + lint + format + build pass.

---

## Appendix — Worked examples

### A. One sensor observation

1 independent unit, strength low → **unknown** assessment; observation listable.

### B. Four spikes, one trace, 20 m, 3 s

1 independent unit → same as A.

### C. Three journeys, ~47.2 km adverse sensor

3 units → strength crosses threshold → **poor/moderate**, confidence moderate-low, `method: "fused"`, prototype if traces synthetic.

### D. Sensor rough + dataset good, both mid strength

Conflict → confidence cut; possibly **unknown** with explanation rather than averaged “moderate.”
)
