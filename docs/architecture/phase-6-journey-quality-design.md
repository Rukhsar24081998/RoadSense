# Phase 6 — Journey Quality Intelligence

**Status:** Approved for implementation  
**Date:** 2026-08-09  
**Related:** [`phase-4-road-quality-design.md`](./phase-4-road-quality-design.md), [`adr-0001-stack-and-providers.md`](./adr-0001-stack-and-providers.md)

---

## Objective

Derive **JourneyQualityInsight** from existing `RouteQualityAnalysis` so users understand what road quality means for a journey — without changing the underlying known-only distance-weighted score.

```text
RouteQualityAnalysis
  → summarizeJourneyQuality()
  → JourneyQualityInsight
  → RouteQualitySummary (UI)
```

Map overlay stays on computational `RoadSegment`s (`roadsense-quality`).  
Panel speaks in aggregated `JourneyQualitySection`s.

---

## Score (unchanged)

```text
score = Σ(score_i × length_i) / Σ(length_i)   // score_i !== null only
```

Unknown excluded from the formula. Confidence and freshness are **not** multiplied in.

---

## JourneyQualitySection

Contiguous same-band merge of ordered segments. Never merge known ↔ unknown.

- `fromMeters` / `toMeters` / `lengthMeters`
- `band`, `score` (length-weighted known members, else null)
- `segmentIds[]`, `confidence` (length-weighted known), `isPrototype`

---

## Metrics

Distribution + percentages use **full route** length (good+moderate+poor+unknown ≈ 100%).

Also: poor exposure, less-than-good (moderate+poor), known/unknown coverage.

---

## Poor clusters & worst section

Poor clusters = contiguous poor sections.

```text
severity = length × (40 - min(avgScore, 39)) / 40
```

Worst = max severity; ties → longer → earlier `fromMeters`.

**Significant poor sections (MVP):** top 3 by severity among poor sections with `lengthMeters >= 500` (configurable). If fewer than three qualify by length, still include shorter poor sections by severity until up to 3, so short journeys remain informative.

---

## Coverage prominence (presentation only)

| Known coverage     | `prominence`        |
| ------------------ | ------------------- |
| ≥ 50%              | `primary`           |
| 10% – &lt; 50%     | `qualified`         |
| &gt; 0% – &lt; 10% | `limited`           |
| 0%                 | `none` (score null) |

Does **not** change the mathematical score.

---

## Confidence / freshness

- Confidence: length-weighted mean of known assessments (from analysis).
- Freshness: earliest contributing known freshness (from analysis).

Separate metadata — no combined trust score.

---

## Out of scope

Route comparison/alternates, OSM, PostGIS, community/CV/sensors, alerts, AI.
