# RoadSense — Problem Statement

## 1. Problem

Modern navigation applications are highly effective at helping users find the fastest or most convenient route from one location to another. However, they provide limited visibility into the **quality and condition of the road itself**.

A driver may be given a route that is technically the fastest, but that route could contain:

- Poorly maintained roads
- Potholes
- Uneven road surfaces
- Damaged pavement
- Waterlogged sections
- Road construction
- Rough or uncomfortable stretches

Today, information about these conditions is often fragmented, outdated, or presented as individual incident reports rather than as a **continuous understanding of road quality across a journey**.

This creates a gap between:

> **"Where should I go?"**

and

> **"What will the road actually be like when I get there?"**

---

## 2. User Problem

A person planning or taking a journey wants to reach their destination efficiently, but travel time is not the only factor that affects the quality of a journey.

A route that is five minutes faster may contain several kilometres of poor road conditions, while a slightly longer route may provide a significantly better driving experience.

Users currently lack a simple way to understand:

- How good or poor the roads along their route are
- Where poor road conditions are concentrated
- How much of their journey will be affected by poor roads
- Whether an alternative route offers substantially better road conditions
- How recent or reliable the available road-condition information is

As a result, users are forced to make route decisions primarily around **distance and travel time**, even when road quality may be an important consideration.

---

## 3. Core Problem Statement

> **Navigation systems optimize primarily for getting users from A to B, but do not adequately communicate the quality of the road experience along the journey.**

RoadSense aims to explore how navigation can incorporate **road-quality intelligence** into route planning and navigation so that users can make better-informed journey decisions.

---

## 4. Target User

### Primary User

People who regularly travel by road and use digital navigation.

This includes:

- Daily commuters
- Car drivers
- Motorcycle riders
- Long-distance travelers
- Delivery drivers
- Taxi and ride-hailing drivers

For the initial product, the primary focus will be on **individual drivers using navigation during a journey**.

---

## 5. User Need

The user needs a simple way to answer:

> **"What kind of road am I going to experience on this route?"**

They should be able to understand road conditions without manually researching individual roads or constantly interacting with the application while driving.

The experience should be:

- Passive
- Easy to understand
- Relevant to the current journey
- Timely
- Location-aware
- Confidence-aware

---

## 6. Product Opportunity

Instead of treating road problems as isolated incidents, RoadSense explores the concept of a **Road Quality Intelligence Layer** that sits on top of an existing mapping and navigation system.

The system can eventually combine multiple sources of information, such as:

- Road-condition reports
- Community observations
- Road-surface information
- Computer-vision-based road damage detection
- GPS and vehicle/phone sensor signals
- Historical road-condition observations

These signals can be aggregated into a continuously evolving understanding of individual road segments.

---

## 7. Proposed Product Concept

RoadSense is a **road-quality intelligence layer for navigation**.

A user enters an origin and destination and receives a normal navigation route. RoadSense analyzes the road segments along that route and provides additional information about their condition.

For example:

### Route A

**1 hr 42 min**

Road Quality: **51/100**

- 8 km of poor road
- 6 reported pothole clusters
- 2 waterlogged sections

### Route B

**1 hr 49 min**

Road Quality: **82/100**

- 1.5 km of poor road
- 2 reported hazard clusters

RoadSense could recommend:

> **Route B — 7 minutes longer, but significantly better road conditions.**

The product should help users make this trade-off consciously rather than optimizing exclusively for travel time.

---

## 8. Core Product Principles

### 8.1 Road quality should be route-aware

Information should be relevant to the user's actual journey rather than presented as a disconnected collection of map markers.

### 8.2 The experience should be passive

Drivers should not be expected to constantly interact with the application or manually photograph road conditions while driving.

### 8.3 Information should be confidence-aware

Road-condition information can become outdated or may come from uncertain sources.

The system should communicate the reliability and freshness of its information where appropriate.

### 8.4 Road quality should be dynamic

Road conditions change over time.

A road reported as poor several months ago should not necessarily receive the same score today.

### 8.5 The product should optimize for informed decisions

RoadSense should not blindly replace the fastest route with the smoothest route.

Instead, it should expose the trade-off between:

- Travel time
- Road quality
- Distance
- Potential hazards

and allow users to make an informed decision.

---

## 9. Initial MVP

The first version will **not attempt to automatically detect every pothole in the world**.

The MVP will focus on validating the core product experience:

1. Display a global interactive map.
2. Allow users to search for an origin and destination.
3. Generate a real route.
4. Divide the route into road segments.
5. Associate road-quality information with those segments.
6. Display road quality visually on the route.
7. Show relevant road-condition information during navigation.
8. Compare route options based on travel time and road quality.

Initially, road-quality information may use **clearly labelled prototype/demo data**.

Real-world data sources can be progressively introduced after the navigation experience is validated.

---

## 10. Future Data Sources

RoadSense may eventually build its road-quality intelligence from multiple sources.

### Community Reports

Users can report:

- Potholes
- Bad road surfaces
- Waterlogging
- Construction
- Other road hazards

### Computer Vision

Road images or video can be analyzed to detect:

- Potholes
- Cracks
- Surface damage
- Waterlogging
- Other visible road conditions

### Passive Sensor Signals

With appropriate user permission, GPS and smartphone sensor signals could help identify unusual road vibrations or roughness patterns.

### Existing Geographic Data

Road type, surface information, road geometry, and other available geographic attributes can provide contextual information.

### Historical Observations

Previous observations can help determine whether a road condition is:

- Recent
- Persistent
- Improving
- Deteriorating
- Potentially outdated

---

## 11. Road Quality Model

RoadSense will eventually calculate a road-quality score for individual road segments.

A conceptual model may consider:

- Surface condition
- Road damage
- Hazard frequency
- Recent reports
- Sensor-derived roughness
- Data freshness
- Confidence

Example:

> **Road Quality: 42/100 — Poor**

The exact scoring methodology will be defined and validated during product development rather than assumed upfront.

---

## 12. Success Metrics

The product should eventually be evaluated on whether road-quality information improves navigation decisions.

### Primary Metric

**Better-Road Route Adoption**

Percentage of users who choose a route with meaningfully better road quality when presented with a reasonable travel-time trade-off.

### Supporting Metrics

- Route comparison engagement
- Road-quality alert engagement
- Percentage of journeys receiving useful road-condition information
- Hazard information accuracy
- Road-condition freshness
- User-reported usefulness
- Repeat usage
- Route abandonment after road-quality warnings

### Long-Term Metric

**Improvement in perceived journey quality**

Whether users report that RoadSense helps them make better road-travel decisions.

---

## 13. Non-Goals for MVP

RoadSense will not initially attempt to:

- Replace existing global navigation infrastructure
- Build its own global road map
- Automatically detect every pothole in real time
- Guarantee that every road-quality score is accurate
- Automatically control vehicle speed or steering
- Provide autonomous driving functionality

RoadSense is an **information and decision-support product**, not an autonomous driving system.

---

## 14. Product Vision

> **RoadSense aims to make road condition as understandable and actionable as travel time.**

Today, navigation primarily answers:

> **"How do I get there?"**

RoadSense aims to additionally answer:

> **"What will the road be like along the way?"**

Ultimately, the goal is to create a continuously improving **road-quality intelligence layer** that helps people make better-informed journeys.
