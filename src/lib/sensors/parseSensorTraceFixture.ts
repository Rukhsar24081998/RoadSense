import type { SensorSample, SensorTrace } from "@/types/sensor";
import { SENSOR_TRACE_DISCLOSURE } from "@/lib/sensors/buildSyntheticTrace";

export type SensorTraceFixtureFile = SensorTrace & {
  referenceGeometry?: Array<{ lon: number; lat: number }>;
};

/**
 * Validate and normalize a prototype sensor-trace fixture.
 */
export function parseSensorTraceFixture(raw: unknown): SensorTraceFixtureFile {
  if (!raw || typeof raw !== "object") {
    throw new Error("Sensor trace fixture must be an object.");
  }

  const value = raw as Record<string, unknown>;
  if (value.isPrototype !== true) {
    throw new Error("Sensor trace fixture must set isPrototype: true.");
  }
  if (typeof value.id !== "string" || !value.id.trim()) {
    throw new Error("Sensor trace fixture requires id.");
  }
  if (!Array.isArray(value.samples)) {
    throw new Error("Sensor trace fixture requires samples[].");
  }

  const samples: SensorSample[] = [];
  for (const entry of value.samples) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const sample = entry as Record<string, unknown>;
    const t = Number(sample.t);
    const lat = Number(sample.lat);
    const lon = Number(sample.lon);
    const ax = Number(sample.ax);
    const ay = Number(sample.ay);
    const az = Number(sample.az);
    if (![t, lat, lon, ax, ay, az].every(Number.isFinite)) {
      continue;
    }
    const next: SensorSample = { t, lat, lon, ax, ay, az };
    if (sample.speedMps !== undefined && sample.speedMps !== null) {
      next.speedMps = Number(sample.speedMps);
    }
    if (sample.accuracyM !== undefined && sample.accuracyM !== null) {
      next.accuracyM = Number(sample.accuracyM);
    }
    samples.push(next);
  }

  return {
    id: value.id,
    version: typeof value.version === "string" ? value.version : "0.1.0-prototype",
    isPrototype: true,
    disclosure: typeof value.disclosure === "string" ? value.disclosure : SENSOR_TRACE_DISCLOSURE,
    baseTimeIso:
      typeof value.baseTimeIso === "string" ? value.baseTimeIso : "2026-01-01T00:00:00.000Z",
    sampleHz: typeof value.sampleHz === "number" ? value.sampleHz : undefined,
    routeHint:
      value.routeHint && typeof value.routeHint === "object"
        ? (value.routeHint as SensorTrace["routeHint"])
        : undefined,
    referenceGeometry: Array.isArray(value.referenceGeometry)
      ? (value.referenceGeometry as SensorTraceFixtureFile["referenceGeometry"])
      : undefined,
    samples,
  };
}
