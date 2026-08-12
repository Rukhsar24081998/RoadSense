import { processSensorSamples, replaySensorTrace } from "@/lib/sensors/replaySensorTrace";
import type { RoadQualityObservation } from "@/types/roadQuality";
import type { RouteSummary } from "@/types/route";
import type { SensorSample, SensorTrace } from "@/types/sensor";

/**
 * Tiny producer interface — future community/vision/live sensors share this shape.
 */
export interface ObservationProducer {
  readonly id: string;
  readonly isPrototype: boolean;
  produceForRoute(input: {
    route: RouteSummary;
    samples?: SensorSample[];
    trace?: SensorTrace;
  }): Promise<RoadQualityObservation[]>;
}

/**
 * Future live capture implements this; Phase 8 only ships fixture/replay sources.
 */
export interface SensorSource {
  readonly id: string;
  readonly isPrototype: boolean;
  getSamples(): SensorSample[] | Promise<SensorSample[]>;
}

export class FixtureSensorSource implements SensorSource {
  readonly id: string;
  readonly isPrototype = true;

  constructor(
    private readonly trace: SensorTrace,
    id?: string,
  ) {
    this.id = id ?? `fixture:${trace.id}`;
  }

  getSamples(): SensorSample[] {
    return this.trace.samples;
  }
}

/**
 * Replay-backed observation producer. Does not mutate road-quality scores.
 */
export class SensorObservationProducer implements ObservationProducer {
  readonly id = "sensor-observation-producer";
  readonly isPrototype = true;

  async produceForRoute(input: {
    route: RouteSummary;
    samples?: SensorSample[];
    trace?: SensorTrace;
  }): Promise<RoadQualityObservation[]> {
    if (input.trace) {
      const result = replaySensorTrace({
        trace: input.trace,
        routeId: input.route.id,
        geometry: input.route.geometry,
      });
      return result.observations;
    }

    if (input.samples) {
      const result = processSensorSamples({
        samples: input.samples,
        routeId: input.route.id,
        geometry: input.route.geometry,
        traceId: "inline-samples",
      });
      return result.observations;
    }

    return [];
  }
}
