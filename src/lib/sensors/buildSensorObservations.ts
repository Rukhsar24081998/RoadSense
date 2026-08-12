import { validateObservation } from "@/lib/quality/observations";
import type { RoadQualityObservation, ObservationSeverity } from "@/types/roadQuality";
import type { RoughnessEvent, SensorPipelineOptions, SensorTrace } from "@/types/sensor";
import { DEFAULT_SENSOR_PIPELINE_OPTIONS, SENSOR_DETECTION_VERSION } from "@/types/sensor";

export type BuildSensorObservationsInput = {
  events: RoughnessEvent[];
  routeId: string;
  trace: Pick<SensorTrace, "id" | "isPrototype" | "baseTimeIso" | "disclosure">;
  /** When true (MVP default), only associated events become observations. */
  routeBoundOnly?: boolean;
  options?: Partial<SensorPipelineOptions>;
};

/**
 * Map associated RoughnessEvents → RoadQualityObservation (evidence only).
 * Does not mutate assessments or scores.
 */
export function buildSensorObservations(
  input: BuildSensorObservationsInput,
): RoadQualityObservation[] {
  const opts = { ...DEFAULT_SENSOR_PIPELINE_OPTIONS, ...input.options };
  const routeBoundOnly = input.routeBoundOnly !== false;
  const observations: RoadQualityObservation[] = [];

  for (const event of input.events) {
    if (routeBoundOnly && !event.associated) {
      continue;
    }

    const trust = computeTrust(event, opts);
    const severity = severityForEvent(event);
    const summary = summaryForEvent(event);
    const observedAt = observedAtFromTrace(input.trace.baseTimeIso, event.tStart);

    const validated = validateObservation({
      id: `${input.routeId}:sensor:${input.trace.id}:${event.id}`,
      kind: event.kind,
      severity,
      summary,
      location: { lat: event.lat, lng: event.lon },
      fromMeters: event.associated ? (event.fromMeters ?? undefined) : undefined,
      toMeters: event.associated ? (event.toMeters ?? undefined) : undefined,
      sourceKind: "sensor",
      sourceLabel: `Prototype sensor replay (${input.trace.id}; ${SENSOR_DETECTION_VERSION})`,
      observedAt,
      trust,
      isPrototype: true,
      traceId: input.trace.id,
      journeyId: input.trace.id,
      sessionId: input.trace.id,
    });

    if (validated.ok) {
      observations.push(validated.observation);
    }
  }

  return observations;
}

function computeTrust(event: RoughnessEvent, opts: SensorPipelineOptions): number {
  const peakRatio = event.peak / Math.max(opts.impactPeakThreshold, 0.1);
  const rmsRatio = event.rms / Math.max(opts.roughRmsThreshold, 0.1);
  const signal = Math.min(1, Math.max(peakRatio, rmsRatio) / 2);

  let trust = 0.15 + 0.2 * signal;
  if (event.hitCount >= 3) {
    trust += 0.05;
  }
  if (event.speedContext === "unknown") {
    trust = Math.min(trust, opts.unknownSpeedTrustCap);
  } else if (event.speedContext === "normal" || event.speedContext === "high") {
    trust += 0.03;
  }

  if (event.accuracyM !== null) {
    if (event.accuracyM <= 10) {
      trust += 0.03;
    } else if (event.accuracyM > opts.poorAccuracyMeters) {
      trust -= 0.08;
    }
  }

  if (!event.associated) {
    trust -= 0.1;
  }

  return Math.min(opts.maxTrust, Math.max(0.05, round3(trust)));
}

function severityForEvent(event: RoughnessEvent): ObservationSeverity {
  if (event.peak >= 6 || event.rms >= 2.5) {
    return "high";
  }
  if (event.peak >= 4.5 || event.rms >= 1.8 || event.hitCount >= 4) {
    return "medium";
  }
  return "low";
}

function summaryForEvent(event: RoughnessEvent): string {
  if (event.kind === "rough_surface") {
    return "Possible rough-road vibration (sensor, prototype). Not confirmed road damage.";
  }
  return "Possible impact anomaly (sensor, prototype). Not a confirmed pothole.";
}

export function observedAtFromTrace(baseTimeIso: string, tSeconds: number): string {
  const base = Date.parse(baseTimeIso);
  const ms = Number.isFinite(base) ? base : Date.parse("2026-01-01T00:00:00.000Z");
  return new Date(ms + Math.round(tSeconds * 1000)).toISOString();
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}
