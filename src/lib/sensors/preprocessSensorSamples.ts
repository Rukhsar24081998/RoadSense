import type {
  PreprocessedSensorSample,
  SensorPipelineOptions,
  SensorSample,
  SpeedContext,
} from "@/types/sensor";
import { DEFAULT_SENSOR_PIPELINE_OPTIONS } from "@/types/sensor";

/**
 * Deterministic IMU preprocessing:
 * magnitude → gravity EMA → dynamic acceleration → trailing window RMS/peak.
 * Orientation-agnostic (no assumed phone axis).
 */
export function preprocessSensorSamples(
  samples: SensorSample[],
  options: Partial<SensorPipelineOptions> = {},
): PreprocessedSensorSample[] {
  const opts = { ...DEFAULT_SENSOR_PIPELINE_OPTIONS, ...options };
  const ordered = [...samples]
    .filter((sample) => Number.isFinite(sample.t))
    .sort((a, b) => a.t - b.t);

  const result: PreprocessedSensorSample[] = [];
  let gravityEstimate: number | null = null;

  for (const sample of ordered) {
    if (
      !Number.isFinite(sample.ax) ||
      !Number.isFinite(sample.ay) ||
      !Number.isFinite(sample.az) ||
      !Number.isFinite(sample.lat) ||
      !Number.isFinite(sample.lon)
    ) {
      continue;
    }

    const magnitude = Math.sqrt(
      sample.ax * sample.ax + sample.ay * sample.ay + sample.az * sample.az,
    );

    if (gravityEstimate === null) {
      gravityEstimate = magnitude;
    } else {
      gravityEstimate =
        opts.gravityEmaAlpha * magnitude + (1 - opts.gravityEmaAlpha) * gravityEstimate;
    }

    const dynamicAcceleration = Math.abs(magnitude - gravityEstimate);
    const speedMps =
      sample.speedMps === undefined || sample.speedMps === null || !Number.isFinite(sample.speedMps)
        ? null
        : sample.speedMps;
    const accuracyM =
      sample.accuracyM === undefined ||
      sample.accuracyM === null ||
      !Number.isFinite(sample.accuracyM)
        ? null
        : sample.accuracyM;

    const speedContext = classifySpeedContext(speedMps, opts);

    result.push({
      t: sample.t,
      lat: sample.lat,
      lon: sample.lon,
      speedMps,
      speedContext,
      accuracyM,
      magnitude,
      gravityEstimate,
      dynamicAcceleration,
      windowRms: 0,
      windowPeak: 0,
    });
  }

  // Second pass: trailing window stats (uses only prior+current samples).
  for (let i = 0; i < result.length; i += 1) {
    const current = result[i]!;
    const windowStart = current.t - opts.windowSeconds;
    const values: number[] = [];
    for (let j = i; j >= 0; j -= 1) {
      const prior = result[j]!;
      if (prior.t < windowStart) {
        break;
      }
      values.push(prior.dynamicAcceleration);
    }

    let sumSq = 0;
    let peak = 0;
    for (const value of values) {
      sumSq += value * value;
      if (value > peak) {
        peak = value;
      }
    }
    current.windowRms = values.length > 0 ? Math.sqrt(sumSq / values.length) : 0;
    current.windowPeak = peak;
  }

  return result;
}

export function accelerationMagnitude(ax: number, ay: number, az: number): number {
  return Math.sqrt(ax * ax + ay * ay + az * az);
}

export function classifySpeedContext(
  speedMps: number | null,
  options: Partial<SensorPipelineOptions> = {},
): SpeedContext {
  const opts = { ...DEFAULT_SENSOR_PIPELINE_OPTIONS, ...options };
  if (speedMps === null || !Number.isFinite(speedMps) || speedMps < 0) {
    return "unknown";
  }
  if (speedMps < opts.lowSpeedMps) {
    return "low";
  }
  if (speedMps > opts.highSpeedMps) {
    return "high";
  }
  return "normal";
}
