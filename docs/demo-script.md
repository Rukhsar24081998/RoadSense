# RoadSense demo script

Portfolio / runbook demos. These are **manual search examples** — the app does **not** hard-code origins or destinations. Users can search any place worldwide.

---

## Canonical NYC real-data demo

**Origin:** Grand Central Terminal, New York City  
**Destination:** SoHo, New York City

### What this demo is intended to show

- **Real** NYC DOT Street Pavement Ratings (open-data snapshot), not prototype templates
- **Fair / Poor** pavement observations aligned onto the driven OSRM route
- Route-aligned evidence (block-face LineStrings that associate under current snap rules)
- Honest **known vs unknown** coverage — only overlapping evidence produces known segments
- Evidence **provenance** (NYC DOT / 311 labels in the quality panel)

### How to run

1. Open the app and stay in Planning Mode.
2. Search origin: `Grand Central Terminal, New York` (or `Grand Central Terminal`).
3. Search destination: `SoHo, New York`.
4. Tap **Get Route**.
5. Inspect the map quality overlay and Road Quality panel.

### How to read the results

- The journey score (when shown) is based **only on known portions** of the route that have overlapping snapshot evidence.
- It is **not** “SoHo has road quality X/100” as a neighborhood rating.
- The bundled NYC pavement snapshot emphasizes **Fair/Poor** surveyed blocks — it is **not** a complete road-condition inventory.
- Segments without overlapping evidence remain **unknown** (unknown ≠ good).
- Expect partial coverage (typically on the order of tens of percent known after fusion on this corridor); remaining length correctly stays unknown.

### Why this corridor (not Midtown → Lower Manhattan via FDR)

Earlier Midtown → Lower Manhattan / waterfront paths spent most of the distance on **FDR Drive**, which has essentially no matching Fair/Poor block-face evidence in the snapshot. Grand Central → SoHo stays on **local streets** (e.g. Park Avenue / Broadway) where the snapshot actually overlaps.

Coverage bbox (unchanged): `[-74.03, 40.68, -73.96, 40.78]`.

---

## Canonical prototype demo (unchanged)

**Origin:** Bokaro (e.g. Bokaro Steel City)  
**Destination:** Ranchi

### What this demo is intended to show

- Worldwide routing outside NYC
- **Prototype / simulated** road-quality patterns (clearly labelled)
- Deterministic pattern selection for the same route
- Start Journey / look-ahead navigation UX with prototype quality

Do not present prototype scores as verified real-world conditions.

---

## Notes

- No demo route is hard-coded in the product UI.
- NYC real-data and prototype paths are selected by coverage composition (route intersects NYC bbox → real snapshots; otherwise → prototype fixtures).
