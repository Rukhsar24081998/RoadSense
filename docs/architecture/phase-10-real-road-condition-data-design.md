# Phase 10 — Real-World Road-Condition Data Design

**Status:** Implemented (snapshot NYC evidence → Phase 9 fusion)  
**Date:** 2026-08-09  
**Related:** [`phase-4-road-quality-design.md`](./phase-4-road-quality-design.md), [`phase-6-journey-quality-design.md`](./phase-6-journey-quality-design.md), [`phase-7-route-comparison-design.md`](./phase-7-route-comparison-design.md), [`phase-8-passive-observation-design.md`](./phase-8-passive-observation-design.md), [`phase-9-evidence-fusion-design.md`](./phase-9-evidence-fusion-design.md), [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md), [`../ProblemStatement.md`](../ProblemStatement.md), [`../implementation-plan.md`](../implementation-plan.md)

---

## Objective

Phases 8–9 can turn sensor/prototype evidence into `RoadQualityObservation` → fused `RoadQualityAssessment`. Phase 10 asks:

> **Where can RoadSense obtain credible, legally usable, geographically meaningful real-world road-condition observations?**

This document is **research + architecture only**. No application code, no ingestion scripts, no API wiring.

Central principle (unchanged from Phase 9):

> **External data must become evidence, not invent its own quality score.**

```text
Real external source
        ↓
ExternalRoadObservationProvider (+ Normalizer)
        ↓
RoadQualityObservation  (sourceKind: "dataset", isPrototype: false)
        ↓
Phase 9 Evidence Fusion
        ↓
RoadQualityAssessment
        ↓
RouteQualityAnalysis → JourneyQualityInsight → Route Comparison / Overlay
```

---

## Scope note vs `implementation-plan.md`

| Document                 | “Phase 10” historically meant                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `implementation-plan.md` | Investigate + integrate legitimate open datasets                                                                                             |
| **This design**          | Same intent, but **bounded geography first**, **snapshot ingestion first**, and **one primary municipal source** before multi-country sprawl |

---

## 1. Existing architecture (what an external source must plug into)

### Layer contracts already shipped

| Concept                                            | Role                                                       | External source must…                                            |
| -------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------- |
| `RoadSegment`                                      | Route-relative meter range on the **active OSRM polyline** | Not invent permanent network IDs                                 |
| `RoadQualityObservation`                           | Evidence row                                               | Normalize into this shape                                        |
| `RoadQualityAssessment`                            | Belief for one segment                                     | Be produced only via Phase 9 fusion (or remain `unknown`)        |
| `RoadQualityProvider` / `FusedRoadQualityProvider` | Assessment production                                      | Supply observations into fusion; do not invent a parallel scorer |
| Journey / comparison / overlay                     | Product surfaces                                           | Consume fused assessments unchanged                              |

### Observation fields a real source must satisfy (minimum)

From `src/types/roadQuality.ts`:

| Field                        | Required for fusion usefulness                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `kind`                       | Yes — map from defect/condition category                                                        |
| `severity`                   | Yes — map from rating/category or default conservatively                                        |
| `summary`                    | Yes — human-readable provenance                                                                 |
| `location` and/or `corridor` | Yes — at least one geometry for route snap                                                      |
| `fromMeters` / `toMeters`    | Filled **after** route association (not by source)                                              |
| `sourceKind`                 | `"dataset"`                                                                                     |
| `sourceLabel`                | Explicit dataset name + agency                                                                  |
| `observedAt`                 | Yes when available; see §13 if missing                                                          |
| `trust`                      | Configured by normalizer (not “1.0 because official”)                                           |
| `isPrototype`                | **`false`** for real external evidence                                                          |
| Provenance extras            | Prefer stable external IDs in `id` / summary; optional future `externalId` field only if needed |

### What the source must **not** do

- Emit a RoadSense 0–100 score.
- Bypass fusion into overlay/journey/comparison.
- Silently set `isPrototype: true` or mix with synthetic fixtures without disclosure.
- Require PostGIS / OSM way matching for MVP.

### Route association model (already preferred)

```text
External coordinate / corridor geometry
  → project onto active route polyline (nearest point / nearest span)
  → meter range (+ small buffer for points)
  → overlap RoadSegment(s)
  → Observation with fromMeters/toMeters (+ segmentId after assignment)
```

This matches Phase 4/8/9. No durable global road graph for Phase 10 MVP.

---

## 2. What “real road-condition data” means

### Road network data (NOT Phase 10 evidence)

Examples: road name, class, lanes, speed limit, OSM `highway=*`, OSRM geometry.

Useful for routing/context. **Not** pavement condition.

### Road-condition evidence (Phase 10 target)

Examples:

- Potholes / street defects (reported or surveyed)
- Pavement condition ratings / IRI / roughness
- Road damage / cracking categories
- Maintenance work orders that imply defects
- Verified surface-quality observations with location + time

### Explicit exclusions for “primary evidence”

| Source type                                     | Why not primary                        |
| ----------------------------------------------- | -------------------------------------- |
| OSM road geometry alone                         | Network, not condition                 |
| OSM `surface=asphalt` alone                     | Material, not defect/condition         |
| Generic “road hazards” without pavement meaning | Often traffic/incident, not pavement   |
| Research image corpora without routeable geo    | Training assets, not live observations |

---

## 3–6. Candidate research (verified against primary sources)

Verification method: official portal pages, SODA/Socrata dataset metadata, NYC Open Data FAQ/Overview/Terms, Chicago Data Terms, OSM wiki/ODbL materials, GOV.UK DfT pages, data.gov.in catalog pages, FixMyStreet Open311 docs, RDD GitHub/Figshare. Where primary confirmation failed: **Could not verify.**

### Candidate A — NYC DOT Street Pavement Ratings

| Dimension       | Finding                                                                                                                                                                                                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary URL     | https://data.cityofnewyork.us/Transportation/Street-Pavement-Ratings/6yyb-pb25                                                                                                                                                                                                     |
| Agency          | NYC DOT (attribution in dataset metadata)                                                                                                                                                                                                                                          |
| Geography       | New York City (five boroughs); ~47,976 Manhattan segments alone (SODA `count(*)` on 2026-08-09)                                                                                                                                                                                    |
| Relevance       | **Direct** — inspector pavement ratings 1–10; Good / Fair / Poor bands described on dataset page                                                                                                                                                                                   |
| Coordinates     | **Yes** — `the_geom` MultiLineString corridor geometry                                                                                                                                                                                                                             |
| Road identity   | Local `oftcode`, street name from/to; **not** OSM ID                                                                                                                                                                                                                               |
| Temporal        | `inspection` timestamp (verified sample: `2021-07-17…`)                                                                                                                                                                                                                            |
| Severity        | `systemrating` numeric 1–10 (+ category bands in description)                                                                                                                                                                                                                      |
| Freshness       | Metadata Update Frequency: **Monthly**; Data Change Frequency: **Daily**; sample `Last-Modified` header observed 2026-08-01                                                                                                                                                        |
| Completeness    | Surveyed NYC streets (not global; not only complaints)                                                                                                                                                                                                                             |
| Access          | SODA JSON/GeoJSON (`/resource/6yyb-pb25.json`); app tokens recommended for production SODA usage (Socrata docs)                                                                                                                                                                    |
| Cost            | Free public open data (no paid API required for public endpoints)                                                                                                                                                                                                                  |
| License / terms | Socrata `license` field: **None**. NYC Open Data FAQ: _“There are no restrictions on the use of Open Data”_ (https://opendata.cityofnewyork.us/faq/). Overview still applies NYC.gov Terms + informational disclaimer / no warranty (https://opendata.cityofnewyork.us/overview/). |
| Classification  | **GOOD FOR PORTFOLIO MVP** (with City attribution + disclaimer; keep a short legal checklist before any commercial redistribution beyond portfolio)                                                                                                                                |

### Candidate B — NYC 311 Street Condition / Pothole service requests

| Dimension       | Finding                                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary URL     | https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2020-to-Present/erm2-nwe9 (also filtered “Street Condition 311” view `aqxm-wpww`) |
| Geography       | NYC                                                                                                                                                       |
| Relevance       | **Direct defect reports** — verified sample: `complaint_type: "Street Condition"`, `descriptor: "Pothole"`, lat/lon present                               |
| Coordinates     | **Yes** when geocoded (`latitude`, `longitude`, `location` Point)                                                                                         |
| Temporal        | `created_date`, `closed_date`, `resolution_action_updated_date`                                                                                           |
| Severity        | Category/descriptor only — **no numeric severity**; status/resolution text present                                                                        |
| Freshness       | Dataset description: updated **daily**; 2025+ Street Condition/Pothole count sample: **99,279** (SODA count 2026-08-09)                                   |
| Completeness    | **Reported defects only** (crowdsourced 311; duplicates/closed repairs common)                                                                            |
| License / terms | Same NYC Open Data regime as Candidate A                                                                                                                  |
| Classification  | **GOOD FOR PORTFOLIO MVP** as **defect evidence** (lower trust than surveyed ratings)                                                                     |

### Candidate C — NYC Street Pothole Work Orders — Closed (`x9wy-ing4`)

| Dimension      | Finding                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Relevance      | Direct maintenance evidence of pothole work; MultiLineString geometry; `rptdate` / `rptclosed`          |
| Caveat         | Includes very old report dates in samples (e.g. 2004 report closed 2023) — **staleness risk**           |
| Classification | **REQUIRES LICENSE/TERMS REVIEW** same as NYC; **secondary only** if used with strict freshness filters |

### Candidate D — Chicago 311 pothole complaints

| Dimension      | Finding                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Primary URL    | https://data.cityofchicago.org/ (311 Service Requests `v6vf-nfxy`; historical pothole views also exist)                                                                                                      |
| Relevance      | Direct — `sr_type` includes “Pothole in Street Complaint” / “Alley Pothole Complaint”                                                                                                                        |
| Coordinates    | **Yes** when present (`latitude`/`longitude`) — verified 2026 sample                                                                                                                                         |
| Temporal       | `created_date`, `closed_date`, `last_modified_date`                                                                                                                                                          |
| Severity       | Category only                                                                                                                                                                                                |
| License        | Portal license “See Terms of Use”; primary terms: https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html — requires **specific disclaimer** for derivative apps; City may require termination of use |
| Classification | **GOOD FOR PORTFOLIO MVP** _if_ disclaimer UX is implemented; slightly more explicit compliance burden than NYC FAQ wording                                                                                  |

### Candidate E — UK DfT road condition / SCANNER / Road Condition Explorer

| Dimension                                      | Finding                                                                                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary                                        | GOV.UK / data.gov.uk road conditions collection; Road Condition Explorer https://maps.dft.gov.uk/road-condition-explorer/index.html         |
| Relevance                                      | **Direct pavement condition** (RCI / SCANNER) at ~10 m subsections (methodology note)                                                       |
| Geography                                      | England (LA-consented SCANNER subsets for explorer; national stats broader)                                                                 |
| Bulk app-ready geometry download for RoadSense | **Could not verify** a stable public machine API equivalent to NYC SODA for full segment geometries suitable for Vercel demos               |
| License                                        | Official statistics / National Data Library content under **OGL v3.0** (where stated)                                                       |
| Classification                                 | **REQUIRES LICENSE/TERMS REVIEW** for explorer-derived extracts; **strong scientific relevance**, weaker MVP integration path than NYC SODA |

### Candidate F — OpenStreetMap `smoothness` / `surface`

| Dimension      | Finding                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| Relevance      | `smoothness` is **condition-adjacent** (physical usability / regularity); `surface` is mostly **material** |
| Coverage       | Worldwide in theory; **sparse and subjective** in practice (wiki notes verifiability debates)              |
| Coordinates    | Way geometry                                                                                               |
| Temporal       | Object `timestamp` = last edit, **not** survey observation date                                            |
| License        | **ODbL** — attribution + share-alike for derivative databases (OSMF Legal FAQ / ODbL)                      |
| Classification | **REQUIRES LICENSE/TERMS REVIEW** for any redistributed derived DB; **not primary** defect evidence        |

### Candidate G — India MoRTH / NHAI NSV / RAMS / data.gov.in

| Dimension                                       | Finding                                                                                                                                               |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Relevance                                       | Official pavement survey programs exist (NSV / IRI / RAMS discussed in government materials)                                                          |
| data.gov.in catalogs                            | “Roads : Chennai”, “CONDITIONS OF ROADS IN KAKINADA”, pothole keyword search returned **No Result Found** / empty downloads when checked (2026-08-09) |
| Public bulk IRI/defect API for third-party apps | **Could not verify**                                                                                                                                  |
| Classification                                  | **NOT SUITABLE** for Phase 10 primary integration until a concrete downloadable/API dataset + license is verified                                     |

### Candidate H — RDD2022 / Road Damage Detector research images

| Dimension                          | Finding                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| Primary                            | Figshare / sekilab RoadDamageDetector; images under **CC BY-SA 4.0** (project materials) |
| Relevance                          | Image labels for cracks/potholes — **training**, not route-snappable live observations   |
| Coordinates for navigation overlay | **Not available** as a ready observation feed                                            |
| Classification                     | **NOT SUITABLE** as Phase 10 live evidence; optional later for vision R&D                |

### Candidate I — FixMyStreet Open311 read API

| Dimension                                    | Finding                                                                                                           |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Primary                                      | https://www.fixmystreet.com/open311 — documents lat/long, timestamps, service codes; notes API “work in progress” |
| Live probe (2026-08-09)                      | Endpoint returned **HTTP 429** under automated request — rate limits real                                         |
| Bulk reuse / commercial redistribution terms | **Could not verify** beyond Open311 technical docs                                                                |
| Classification                               | **REQUIRES LICENSE/TERMS REVIEW**; interesting for UK demos later, not Phase 10 primary                           |

### Candidate J — Commercial pavement / StreetScore-like APIs

| Dimension                   | Finding                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| Cost / ToS / redistribution | **Could not verify** a free, portfolio-safe, redistributable option suitable for this repo |
| Classification              | **NOT SUITABLE** for Phase 10 MVP without a paid contract                                  |

---

## 7. API vs static dataset (first real-data integration)

| Approach                   | Pros                                                                                   | Cons                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Runtime API**            | Fresher; geographic SoQL filters                                                       | Rate limits; Vercel cold-start fragility; nondeterministic demos; token management |
| **Static snapshot ingest** | Reproducible tests; offline demos; clear licensing copy in-repo; no runtime dependency | Stale until refreshed; ingestion pipeline work                                     |
| **Hybrid**                 | Snapshot for product path + optional refresh script                                    | More moving parts                                                                  |

### Recommendation for first integration

**One-time / periodic snapshot ingestion into local prototype data** (with documented refresh script later).

Runtime NYC SODA queries may exist as a **dev-only refresh tool**, not as the production demo path on Vercel.

---

## 8. Global vs regional strategy

| Option                                                    | Verdict                                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| A — Global real-world source                              | No credible free worldwide pavement evidence verified                                |
| B — India-focused source                                  | Attractive for product story; **not verified** as open, geocoded, licensed bulk data |
| C — One data-rich city/region                             | **Best MVP**                                                                         |
| D — Provider architecture for multiple geographic sources | **Required architecture**, even if only one source ships first                       |

### Recommended MVP strategy: **C + D**

- Map / geocode / route: **worldwide** (unchanged).
- Real road-condition evidence: **NYC only** initially.
- Product must say clearly when a route has **no real dataset coverage**.

This is acceptable and honest.

---

## 9. Data-rich demo corridor

### Canonical portfolio OD (current): **Grand Central Terminal → SoHo** (NYC)

See [`docs/demo-script.md`](../demo-script.md). Snapshot geographic filter remains the Midtown–Downtown Manhattan / Brooklyn **bbox**; the recommended **manual search** demo OD is Grand Central → SoHo (local streets with Fair/Poor pavement overlaps). Prefer this over FDR-heavy Midtown → Lower Manhattan paths, which correctly stay almost entirely unknown under association rules.

**Not** Bokaro → Ranchi, Delhi → Gurgaon, or Mumbai → Pune for _real_ evidence density — India open condition point/line feeds were **not verified**.

Why this NYC corridor / bbox:

1. **Street Pavement Ratings** provide MultiLineString block faces with inspection dates and 1–10 ratings (Fair/Poor subset in snapshot).
2. **311 pothole** reports provide point evidence with timestamps.
3. Licensing/FAQ path is clearer than unverified national India feeds.
4. OSRM routes on local streets (e.g. Park Ave / Broadway toward SoHo) can overlap short Fair/Poor faces → route snap + honest known/unknown storytelling.
5. Freshness: pavement ratings update monthly; 311 daily — good portfolio narrative of survey vs report evidence.

**Portfolio framing:** “Worldwide navigation; real road-condition evidence currently demonstrated in New York City open data (canonical demo: Grand Central → SoHo).”

Keep Bokaro → Ranchi / India corridors for **prototype + sensor replay** demos, explicitly labeled as such.

---

## 10. Normalization into `RoadQualityObservation`

```text
External source record
        ↓
External observation DTO (source-specific, internal)
        ↓
Normalizer (pure functions)
        ↓
RoadQualityObservation
        ↓
Phase 9 fusion
        ↓
RoadQualityAssessment
```

Rules:

1. Normalizer **never** outputs a RoadSense score.
2. Normalizer maps category → `ObservationKind` + `ObservationSeverity` only.
3. `sourceKind` is always `"dataset"`.
4. `isPrototype` is always `false` for these rows.
5. Drop records lacking usable geometry.
6. Preserve external IDs for dedupe/provenance.

---

## 11. External observation adapter (minimum abstraction)

### Chosen abstraction (one interface)

```text
ExternalRoadObservationProvider
```

Responsibilities:

- Own a **coverage bbox / region id** (e.g. `nyc`).
- Load snapshot (or later API) for a route bbox.
- Call normalizer → `RoadQualityObservation[]`.
- Do **not** fuse; do **not** assess.

### Rejected overlapping names

Do not also create `RoadObservationSource` + `DatasetObservationProvider` as parallel public interfaces. If needed internally:

- `loadNycPavementSnapshot()` / `normalizeNycPavementRating()` as private modules behind the single provider.

### Future producers (same observation type)

| Producer           | `sourceKind` | Interface                         |
| ------------------ | ------------ | --------------------------------- |
| Sensor replay      | `sensor`     | existing Phase 8 pipeline         |
| Community          | `community`  | future                            |
| External dataset   | `dataset`    | `ExternalRoadObservationProvider` |
| Vision             | `vision`     | future                            |
| Prototype fixtures | `prototype`  | existing                          |

All emit `RoadQualityObservation` → Phase 9.

---

## 12. Field mapping (primary: NYC Street Pavement Ratings)

| External field                               | RoadSense field                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Midpoint / densified points of `the_geom`    | `location` (optional)                                                                  |
| `the_geom` MultiLineString                   | `corridor`                                                                             |
| `systemrating`                               | `severity` via mapped bands (see below)                                                |
| `inspection`                                 | `observedAt`                                                                           |
| Derived from rating band                     | `kind` (`rough_surface` for fair/poor; optional benign handling for good — see fusion) |
| Constant `"NYC DOT Street Pavement Ratings"` | `sourceLabel`                                                                          |
| `"dataset"`                                  | `sourceKind`                                                                           |
| `oftcode` (+ inspection)                     | `id` / provenance string (e.g. `nyc-pavement:{oftcode}:{inspection}`)                  |
| `onstreetna` / from / to                     | `summary` text only                                                                    |
| OSM ID                                       | **Not available.**                                                                     |
| Numeric RoadSense score                      | **Not mapped.** (fusion only)                                                          |

### Severity mapping (conceptual)

| `systemrating`                  | Band (per NYC description) | `severity`                                                                                                                                                                |
| ------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 8.00–10                         | Good                       | Prefer **omit adverse observation** or emit low-weight supportive note later — MVP: **do not invent “good” observations** unless fusion benign path is explicitly enabled |
| 4.00–7.00                       | Fair                       | `medium` → `kind: "rough_surface"`                                                                                                                                        |
| 1.00–3.00                       | Poor                       | `high` → `kind: "rough_surface"`                                                                                                                                          |
| Missing / `nonratingreason` set | —                          | **Drop**                                                                                                                                                                  |

### Secondary mapping: NYC 311 Pothole

| External field                             | RoadSense field                                                                                                                        |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `latitude` / `longitude`                   | `location`                                                                                                                             |
| corridor geometry                          | **Not available.**                                                                                                                     |
| `descriptor` (`Pothole`, etc.)             | `kind: "pothole_cluster"` (conservative label: reported pothole evidence)                                                              |
| severity numeric                           | **Not available.** → default `severity: "medium"` (or `high` if descriptor implies major defect — only if descriptor text supports it) |
| `created_date`                             | `observedAt`                                                                                                                           |
| `closed_date`                              | Provenance only; if closed + resolved as repaired, prefer **exclude** or heavily down-weight                                           |
| `unique_key`                               | `id` / provenance `nyc-311:{unique_key}`                                                                                               |
| `complaint_type` + `descriptor`            | `summary`                                                                                                                              |
| `"dataset"` / `"NYC 311 Street Condition"` | `sourceKind` / `sourceLabel`                                                                                                           |

---

## 13. Temporal freshness

| Source clock                  | Use as `observedAt`?                                   |
| ----------------------------- | ------------------------------------------------------ |
| Pavement `inspection`         | **Yes** — this is the observation/survey date          |
| 311 `created_date`            | **Yes** — report observation time                      |
| 311 `closed_date`             | No (resolution time)                                   |
| Dataset portal “Last Updated” | **No** — publication/platform refresh, not observation |
| OSM way last-edit time        | **No** as pavement observation time                    |

### If a record has no observation timestamp

- Prefer **drop** for fusion, or
- Ingest with explicit `observedAt` = `null`-equivalent by **not emitting** the observation.

Do not substitute dataset crawl time.

Phase 9 already applies `freshnessFactor` from `observedAt`. Use existing half-life config; optionally tune dataset half-life longer than sensor (config only).

---

## 14. Phase 9 integration (minimal config)

Do **not** redesign fusion.

Existing prior: `dataset: 0.55` (already in fusion config).

### Minimum recommended config tweaks

| Knob                   | Recommendation                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `sourcePriors.dataset` | Keep **0.55** initially                                                                                           |
| Observation `trust`    | Pavement ratings: **0.55–0.70**; 311 open potholes: **0.35–0.50**; closed/repaired: exclude or ≤ **0.20**         |
| Freshness half-life    | Dataset survey: longer than sensor (e.g. months); 311: weeks                                                      |
| Known-threshold        | Phase 9 already allows **N ≥ 1** for high-prior dataset with trust ≥ 0.5 — keep conservative                      |
| Independence           | Treat each external ID as its own journey-less unit; use `traceId`/`sessionId` unset; dedupe by external ID (§15) |
| `method`               | Assessments remain `fused` when fusion path used                                                                  |

No new scoring system.

---

## 15. Deduplication

### Within the same external source

1. **Stable external ID** (`oftcode+inspection`, `unique_key`) → at most one observation per ID in a load.
2. Spatially overlapping same-source same-kind rows within ~25–50 m and same day → collapse to one independent unit (reuse Phase 9 same-journey collapse idea with synthetic `journeyId: "dataset:nyc-pavement"` vs `"dataset:nyc-311"`).

### Across sources

| Pair                                            | Strategy                                                                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Pavement rating + 311 pothole nearby            | **Keep both** — different evidence families (survey rating vs citizen report); Phase 9 independence across source kinds |
| Prototype fixture + real dataset on same meters | Keep both but journey `isPrototype` must remain true if any prototype contributes; UI must show mixed provenance        |
| Sensor replay + dataset                         | Keep both; different `sourceKind` priors                                                                                |
| Same underlying feed mirrored twice             | Prevent by single provider ownership of each dataset ID namespace                                                       |

Avoid double-counting **the same 311 ticket** if also present in a filtered Street Condition view — ingest from **one** 311 extract only.

---

## 16. Prototype vs real evidence

| Flag / field  | Prototype                                     | Real external                                  |
| ------------- | --------------------------------------------- | ---------------------------------------------- |
| `isPrototype` | `true`                                        | `false`                                        |
| `sourceKind`  | `prototype` (or sensor replay currently true) | `dataset`                                      |
| `sourceLabel` | Prototype fixtures / sensor replay            | NYC DOT / NYC 311 …                            |
| UI            | “Prototype/simulated observation”             | “External road-condition data (NYC Open Data)” |

### Behavior

- Real external observations **should affect fused assessments** when the fused provider path is enabled and coverage matches.
- They **must remain separately identifiable** in `sources[]`, observation lists, and UX copy.
- Do **not** silently upgrade a prototype journey to “verified real” if prototype observations still contribute — journey `isPrototype` rules from Phase 9 stay in force.
- Prefer demo modes:
  - **Prototype corridor mode** (India fixtures/sensors)
  - **NYC real-evidence mode** (dataset observations only / dataset+sensor)

---

## 17. RoadSegment association

```text
External coordinate or corridor
        ↓
Active route LineString
        ↓
Nearest route position (haversine / segment projection)
        ↓
Meter range (point → ± buffer, e.g. 15–40 m; corridor → projected start/end)
        ↓
Overlap RoadSegment(s)
        ↓
Observation.fromMeters/toMeters (+ segmentId)
```

### Explicitly deferred

- PostGIS
- OSM way matching
- Permanent network IDs

Unless route snap quality proves unusable on Manhattan grids (unlikely for MVP), stay route-relative.

---

## 18. Data ingestion strategy (pick one for MVP)

### Recommendation: **One-time / periodic ingestion into local data**

Suggested future layout (not created yet):

```text
data/datasets/nyc/
  README.md                 # license, attribution, retrieval date, source URLs
  pavement-ratings.geojson  # filtered bbox snapshot
  street-condition-potholes.geojson
  manifest.json             # asOf, record counts, checksum
```

Why this wins for RoadSense now:

- Deterministic Playwright/unit tests
- Vercel-friendly (no SODA dependency at request time)
- Clear license copy beside files
- Demo reliability

Hybrid refresh scripts can come later.

---

## 19. Caching (if/when API refresh exists)

Design only:

| Topic              | Recommendation                                                                    |
| ------------------ | --------------------------------------------------------------------------------- |
| Request boundaries | Bbox around route + small padding; never city-wide at runtime                     |
| Cache key          | `sourceId + bbox quantized + day`                                                 |
| TTL                | Pavement: 7–30 days; 311: 1–7 days                                                |
| Rate limiting      | Honor SODA guidance; use app token; backoff on 429                                |
| Failure fallback   | Serve last good snapshot; if none → empty observations (unknown), never fabricate |

Do not bypass provider limits.

---

## 20. Failure behavior

| Failure                  | Behavior                                          |
| ------------------------ | ------------------------------------------------- |
| API unavailable          | Use snapshot; else no dataset observations        |
| Snapshot empty for route | `unknown` segments; worldwide routing still works |
| Rate limit               | Backoff; do not invent data                       |
| Missing coordinates      | Drop record                                       |
| Stale beyond max age     | Exclude from fusion (config threshold)            |
| Malformed geometry       | Drop + log                                        |

RoadSense **must not fabricate** road-quality values to fill gaps.

---

## 21. Product UX (minimal disclosure — no major UI redesign yet)

Users eventually need to understand provenance:

- “Road quality includes **NYC DOT pavement ratings** (inspected …).”
- “Road quality includes **NYC 311 street-condition reports** (reported …).”
- “Outside NYC, RoadSense has **no real road-condition dataset coverage** for this route.”
- Prototype corridors: “**Prototype/simulated** road-quality data.”

Avoid:

- “This road is safe.”
- “Verified smooth worldwide.”

Prefer:

- “RoadSense found road-condition evidence on this segment.”
- “Assessment confidence reflects evidence strength and freshness.”

Attribution footer (NYC): cite NYC Open Data / DOT / 311; include informational disclaimer consistent with NYC.gov Terms.

Chicago (if used later): include the **mandatory** City of Chicago derivative-app disclaimer text.

---

## 22. Portfolio demo (strongest path)

**Canonical NYC real-data demo:** Grand Central Terminal → SoHo (manual search; not hard-coded).

```text
User searches: Grand Central Terminal → SoHo
        ↓
Real OSRM route (global stack)
        ↓
Route intersects NYC dataset coverage bbox
        ↓
Snapshot ExternalRoadObservationProvider loads nearby Fair/Poor ratings + pothole reports
        ↓
Normalizer → RoadQualityObservation (isPrototype: false, sourceKind: dataset)
        ↓
Route snap → meter ranges → segments
        ↓
Phase 9 fusion → RoadQualityAssessment (method: fused)
        ↓
Quality overlay + Journey quality (known-portion score; unknown stays unknown)
```

Disclosure chips:

- Real external evidence present
- Prototype mode off for this demo
- “Coverage: New York City open data only — score on known portions; Fair/Poor snapshot is partial”

Contrast slide/demo: Bokaro → Ranchi still shows prototype/sensor path with explicit prototype labeling.

Runbook: [`docs/demo-script.md`](../demo-script.md).

---

## 23. Comparison table & ranking

| Source                             | Geography            | Road-condition relevance | Coordinates                 | Timestamp            | Severity             | Freshness                 | License                                                  | API/Data                           | Cost              | Integration difficulty | Recommendation    |
| ---------------------------------- | -------------------- | ------------------------ | --------------------------- | -------------------- | -------------------- | ------------------------- | -------------------------------------------------------- | ---------------------------------- | ----------------- | ---------------------- | ----------------- |
| NYC Street Pavement Ratings        | NYC                  | Direct survey ratings    | Corridor geom               | Inspection date      | 1–10 rating          | Monthly/daily updates     | NYC Open Data / FAQ “no restrictions” + Terms disclaimer | SODA + download                    | Free              | Medium                 | **Primary**       |
| NYC 311 Street Condition / Pothole | NYC                  | Direct reports           | Point (when geocoded)       | created_date         | Category only        | Daily                     | Same NYC regime                                          | SODA                               | Free              | Medium                 | **Secondary**     |
| Chicago 311 Potholes               | Chicago              | Direct reports           | Point                       | created_date         | Category             | Ongoing                   | Explicit ToU + required disclaimer                       | SODA                               | Free              | Medium                 | Optional alt city |
| UK DfT SCANNER / Explorer          | England (partial)    | Direct RCI               | 10 m subsections (explorer) | Survey year          | RCI categories       | Multi-year survey windows | OGL v3 (stats)                                           | Bulk app feed **Could not verify** | Free stats        | High                   | Research later    |
| OSM `smoothness`                   | Sparse global        | Indirect                 | Way geom                    | Edit time ≠ survey   | Tag values           | Irregular                 | ODbL share-alike                                         | Overpass                           | Free              | Medium–High legal      | Supporting only   |
| India NSV/RAMS/data.gov.in         | India claims         | Unclear/empty catalogs   | **Could not verify**        | **Could not verify** | **Could not verify** | **Could not verify**      | NDSAP catalogs incomplete                                | **Could not verify**               | Unknown           | Blocked                | Not suitable now  |
| RDD2022 images                     | Multi-country images | Training labels          | Not route observations      | N/A                  | Class labels         | Static research set       | CC BY-SA 4.0                                             | Download                           | Free              | High (wrong shape)     | Not suitable live |
| FixMyStreet Open311                | UK-centric           | Reports                  | lat/long (docs)             | requested_datetime   | Category             | Live but rate-limited     | **Could not verify** reuse ToS                           | API (429 observed)                 | Free tier unknown | Medium–High            | Later / review    |
| Commercial pavement APIs           | Varies               | Often direct             | Varies                      | Varies               | Varies               | Varies                    | Contract                                                 | API                                | Paid              | Unknown                | Not suitable MVP  |

### Ranking

1. **NYC Street Pavement Ratings** — primary
2. **NYC 311 Pothole / Street Condition** — secondary
3. Chicago 311 — optional second city later
4. UK DfT — research track
5. OSM smoothness — supporting/context only
6. Others — deferred / not suitable

### Primary source

**NYC DOT Street Pavement Ratings (`6yyb-pb25`).**

### Secondary source

**NYC 311 Street Condition / Pothole reports** (from `erm2-nwe9` filtered extract — not a second duplicate feed).

---

## 24. Recommended Phase 10 architecture

```text
NYC Open Data snapshots (pavement ratings + 311 potholes)
        ↓
ExternalRoadObservationProvider (coverage: nyc)
        ↓
Normalizers (pavement / 311)
        ↓
RoadQualityObservation[]  (sourceKind: "dataset", isPrototype: false)
        ↓
Route association (lat/lng|corridor → meters → RoadSegment overlap)
        ↓
Phase 9 Evidence Fusion (existing priors/trust/freshness/independence)
        ↓
RoadQualityAssessment (method: "fused")
        ↓
RouteQualityAnalysis → JourneyQualityInsight → Overlay / Comparison
```

### Future module sketch (implementation phase — not now)

| Path                                                          | Role                             |
| ------------------------------------------------------------- | -------------------------------- |
| `src/lib/quality/external/ExternalRoadObservationProvider.ts` | Provider contract                |
| `src/lib/quality/external/nyc/normalizePavementRating.ts`     | Mapping                          |
| `src/lib/quality/external/nyc/normalize311Pothole.ts`         | Mapping                          |
| `src/lib/quality/external/associateToRoute.ts`                | Projection helpers               |
| `data/datasets/nyc/*`                                         | Snapshots + README license notes |
| `docs/architecture/phase-10-…`                                | This design                      |

Compose with `FusedRoadQualityProvider` by **unioning** dataset observations with any sensor/community observations before `fuseRouteAssessments`.

Default product path may remain prototype provider until NYC mode is toggled — avoids surprising global users with empty “real” claims.

---

## Decisions locked by this review

1. **Real condition ≠ road network.**
2. **Bounded NYC evidence** over unverified global/India feeds.
3. **Snapshot ingestion** over runtime SODA for first ship.
4. **One adapter** → `RoadQualityObservation` → **existing Phase 9**.
5. **No PostGIS/OSM matching** for MVP.
6. **Honest UX** about coverage and provenance.
7. **Do not implement until explicitly approved.**

---

## Open items before implementation

1. Legal checklist sign-off on NYC Terms + attribution footer copy.
2. Canonical portfolio OD: **Grand Central Terminal → SoHo** (bbox unchanged; see `docs/demo-script.md`).
3. Decide whether “Good” pavement ratings emit benign evidence or only Fair/Poor emit adverse observations (recommend **Fair/Poor only** for MVP).
4. Confirm max observation age for fusion exclusion.
5. Decide product toggle: NYC real-evidence mode vs default prototype mode.

---

## Appendix — Primary sources consulted

- NYC Street Pavement Ratings dataset + SODA schema/headers: `6yyb-pb25`
- NYC 311 Service Requests: `erm2-nwe9` (+ Street Condition view `aqxm-wpww`)
- NYC Street Pothole Work Orders Closed: `x9wy-ing4`
- NYC Open Data Overview / FAQ / NYC.gov Terms of Use
- Chicago 311 `v6vf-nfxy` + Chicago Data Terms of Use
- Socrata endpoint / app-token documentation
- OSM Key:smoothness wiki; ODbL compatibility materials
- DfT Road Condition Explorer + SCANNER methodology note + data.gov.uk road conditions collection (OGL)
- data.gov.in catalog pages for Chennai/Kakinada road condition / pothole keyword
- FixMyStreet Open311 documentation (live probe rate-limited)
- RDD2022 / RoadDamageDetector license notes (CC BY-SA 4.0 images)
