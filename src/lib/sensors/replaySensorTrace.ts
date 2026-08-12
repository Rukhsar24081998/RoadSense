import { buildSensorObservations } from "@/lib/sensors/buildSensorObservations";
import { clusterSensorEvents } from "@/lib/sensors/clusterSensorEvents";
import { detectAnomalies } from "@/lib/sensors/detectAnomalies";
import { preprocessSensorSamples } from "@/lib/sensors/preprocessSensorSamples";
import { resolveRoutePositions } from "@/lib/sensors/resolveRoutePosition";
import type { RoadQualityObservation } from "@/types/roadQuality";
import type { LineStringCoordinates } from "@/types/geo";
import type {
  RoughnessEvent,
  SensorPipelineOptions,
  SensorSample,
  SensorTrace,
} from "@/types/sensor";

export type ProcessSensorSamplesInput = {
  samples: SensorSample[];
  routeId: string;
  geometry: LineStringCoordinates;
  /** Provenance for observations. */
  traceId: string;
  baseTimeIso?: string;
  isPrototype?: true;
  disclosure?: string;
  routeBoundOnly?: boolean;
  options?: Partial<SensorPipelineOptions>;
};

export type ProcessSensorSamplesResult = {
  events: RoughnessEvent[];
  observations: RoadQualityObservation[];
  associatedCount: number;
  unassociatedCount: number;
};

/**
 * Core pipeline shared by replay and future live SensorSource implementations.
 * Deterministic: same samples + geometry → same observations.
 */
export function processSensorSamples(input: ProcessSensorSamplesInput): ProcessSensorSamplesResult {
  const preprocessed = preprocessSensorSamples(input.samples, input.options);
  const hits = detectAnomalies(preprocessed, input.options);
  const clustered = clusterSensorEvents(hits, input.options);
  const association = resolveRoutePositions(clustered, input.geometry, input.options);

  const observations = buildSensorObservations({
    events: association.events,
    routeId: input.routeId,
    trace: {
      id: input.traceId,
      isPrototype: true,
      baseTimeIso: input.baseTimeIso ?? "2026-01-01T00:00:00.000Z",
      disclosure:
        input.disclosure ??
        "Simulated sensor trace for RoadSense prototype. Not real road-condition data.",
    },
    routeBoundOnly: input.routeBoundOnly,
    options: input.options,
  });

  return {
    events: association.events,
    observations,
    associatedCount: association.associatedCount,
    unassociatedCount: association.unassociatedCount,
  };
}

export type ReplaySensorTraceInput = {
  trace: SensorTrace;
  routeId: string;
  geometry: LineStringCoordinates;
  routeBoundOnly?: boolean;
  options?: Partial<SensorPipelineOptions>;
};

/**
 * Deterministic replay of a prototype SensorTrace against a route geometry.
 */
export function replaySensorTrace(input: ReplaySensorTraceInput): ProcessSensorSamplesResult {
  if (!input.trace.isPrototype) {
    throw new Error("Only prototype sensor traces may be replayed in Phase 8.");
  }

  return processSensorSamples({
    samples: input.trace.samples,
    routeId: input.routeId,
    geometry: input.geometry,
    traceId: input.trace.id,
    baseTimeIso: input.trace.baseTimeIso,
    disclosure: input.trace.disclosure,
    routeBoundOnly: input.routeBoundOnly,
    options: input.options,
  });
}
