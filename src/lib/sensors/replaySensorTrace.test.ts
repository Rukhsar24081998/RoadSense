import { describe, expect, it } from "vitest";

import normalRoad from "../../../data/prototype/sensor-traces/normal-road.json";
import roughRoad from "../../../data/prototype/sensor-traces/rough-road.json";
import multiImpact from "../../../data/prototype/sensor-traces/multi-impact.json";
import separateEvents from "../../../data/prototype/sensor-traces/separate-events.json";
import offRoute from "../../../data/prototype/sensor-traces/off-route.json";

import { SensorObservationProducer } from "@/lib/sensors/ObservationProducer";
import { parseSensorTraceFixture } from "@/lib/sensors/parseSensorTraceFixture";
import { replaySensorTrace } from "@/lib/sensors/replaySensorTrace";
import { buildSyntheticTraceAlongRoute } from "@/lib/sensors/buildSyntheticTrace";
import type { Place } from "@/types/place";
import type { RouteSummary } from "@/types/route";
import type { LonLat } from "@/types/geo";

function routeFromGeometry(geometry: LonLat[], id = "route-test"): RouteSummary {
  const origin: Place = {
    id: "o",
    label: "Origin",
    coordinates: { lat: geometry[0]!.lat, lng: geometry[0]!.lon },
    source: "nominatim",
  };
  const destination: Place = {
    id: "d",
    label: "Destination",
    coordinates: {
      lat: geometry[geometry.length - 1]!.lat,
      lng: geometry[geometry.length - 1]!.lon,
    },
    source: "nominatim",
  };
  return {
    id,
    distanceMeters: 5000,
    durationSeconds: 600,
    geometry,
    origin,
    destination,
    source: "osrm",
  };
}

describe("replaySensorTrace + fixtures", () => {
  it("parses prototype fixtures with disclosure", () => {
    const trace = parseSensorTraceFixture(roughRoad);
    expect(trace.isPrototype).toBe(true);
    expect(trace.disclosure.toLowerCase()).toContain("not real");
    expect(trace.samples.length).toBeGreaterThan(10);
  });

  it("produces no route observations on a normal-road fixture", () => {
    const trace = parseSensorTraceFixture(normalRoad);
    const geometry = trace.referenceGeometry!;
    const result = replaySensorTrace({
      trace,
      routeId: "r1",
      geometry,
    });
    expect(result.observations.filter((o) => o.kind === "vibration_anomaly")).toHaveLength(0);
  });

  it("detects rough-road events and maps to sensor observations", () => {
    const trace = parseSensorTraceFixture(roughRoad);
    const result = replaySensorTrace({
      trace,
      routeId: "r1",
      geometry: trace.referenceGeometry!,
    });
    expect(result.events.length).toBeGreaterThan(0);
    expect(result.observations.length).toBeGreaterThan(0);
    for (const observation of result.observations) {
      expect(observation.sourceKind).toBe("sensor");
      expect(observation.isPrototype).toBe(true);
      expect(observation.trust).toBeLessThanOrEqual(0.45);
      expect(observation.summary.toLowerCase()).not.toContain("confirmed pothole");
      expect(observation.sourceLabel).toContain(trace.id);
      expect(observation.fromMeters).toBeDefined();
      expect(observation.toMeters).toBeDefined();
      expect(observation.location).toBeDefined();
      expect(observation.observedAt).toMatch(/^\d{4}-/);
    }
  });

  it("clusters multi-impact burst toward fewer events than raw spikes", () => {
    const trace = parseSensorTraceFixture(multiImpact);
    const result = replaySensorTrace({
      trace,
      routeId: "r1",
      geometry: trace.referenceGeometry!,
    });
    const vibrationEvents = result.events.filter((e) => e.kind === "vibration_anomaly");
    expect(vibrationEvents.length).toBeGreaterThan(0);
    expect(vibrationEvents.some((e) => e.hitCount >= 2)).toBe(true);
    const totalHits = vibrationEvents.reduce((sum, e) => sum + e.hitCount, 0);
    expect(vibrationEvents.length).toBeLessThan(totalHits);
  });

  it("keeps separate events as multiple observations", () => {
    const trace = parseSensorTraceFixture(separateEvents);
    const result = replaySensorTrace({
      trace,
      routeId: "r1",
      geometry: trace.referenceGeometry!,
    });
    expect(result.observations.length).toBeGreaterThanOrEqual(2);
  });

  it("excludes off-route anomalies from route-bound observations", () => {
    const trace = parseSensorTraceFixture(offRoute);
    const result = replaySensorTrace({
      trace,
      routeId: "r1",
      geometry: trace.referenceGeometry!,
      routeBoundOnly: true,
    });
    expect(result.unassociatedCount).toBeGreaterThan(0);
    expect(result.observations.every((o) => o.fromMeters !== undefined)).toBe(true);
  });

  it("is deterministic across repeated replays", () => {
    const trace = parseSensorTraceFixture(roughRoad);
    const input = {
      trace,
      routeId: "r1",
      geometry: trace.referenceGeometry!,
    };
    const a = replaySensorTrace(input);
    const b = replaySensorTrace(input);
    expect(a.observations).toEqual(b.observations);
    expect(a.events.map((e) => e.id)).toEqual(b.events.map((e) => e.id));
  });

  it("SensorObservationProducer returns observations without score mutation API", async () => {
    const geometry = parseSensorTraceFixture(roughRoad).referenceGeometry!;
    const route = routeFromGeometry(geometry);
    const trace = buildSyntheticTraceAlongRoute({
      routeId: route.id,
      geometry,
      profile: "speed_bump",
    });
    const producer = new SensorObservationProducer();
    const observations = await producer.produceForRoute({ route, trace });
    expect(observations.every((o) => o.sourceKind === "sensor")).toBe(true);
    expect(observations.every((o) => o.isPrototype)).toBe(true);
  });
});
