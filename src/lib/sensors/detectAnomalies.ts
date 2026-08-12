import type {
  PreprocessedSensorSample,
  SensorAnomalyKind,
  SensorCandidateHit,
  SensorPipelineOptions,
} from "@/types/sensor";
import { DEFAULT_SENSOR_PIPELINE_OPTIONS } from "@/types/sensor";

/**
 * Deterministic anomaly detection from preprocessed samples.
 * Emits candidate hits — not confirmed potholes.
 */
export function detectAnomalies(
  samples: PreprocessedSensorSample[],
  options: Partial<SensorPipelineOptions> = {},
): SensorCandidateHit[] {
  const opts = { ...DEFAULT_SENSOR_PIPELINE_OPTIONS, ...options };
  const hits: SensorCandidateHit[] = [];

  let roughStretchStart: PreprocessedSensorSample | null = null;

  for (const sample of samples) {
    const peakThreshold = impactThresholdForSpeed(sample.speedContext, opts);

    // Impact-style detections suppressed at very low speed.
    if (sample.speedContext !== "low" && sample.windowPeak >= peakThreshold) {
      hits.push(toHit(sample, "vibration_anomaly"));
    }

    // Sustained roughness (allowed at low speed as crawl roughness).
    if (sample.windowRms >= opts.roughRmsThreshold) {
      if (!roughStretchStart) {
        roughStretchStart = sample;
      }
    } else if (roughStretchStart) {
      const duration = sample.t - roughStretchStart.t;
      if (duration >= opts.roughMinDurationSeconds) {
        hits.push(toHit(roughStretchStart, "rough_surface"));
      }
      roughStretchStart = null;
    }
  }

  if (roughStretchStart) {
    const last = samples[samples.length - 1];
    if (last && last.t - roughStretchStart.t >= opts.roughMinDurationSeconds) {
      hits.push(toHit(roughStretchStart, "rough_surface"));
    }
  }

  return hits;
}

function impactThresholdForSpeed(
  speedContext: PreprocessedSensorSample["speedContext"],
  opts: SensorPipelineOptions,
): number {
  if (speedContext === "high") {
    return opts.impactPeakThreshold + opts.highSpeedPeakBoost;
  }
  return opts.impactPeakThreshold;
}

function toHit(sample: PreprocessedSensorSample, kind: SensorAnomalyKind): SensorCandidateHit {
  return {
    t: sample.t,
    lat: sample.lat,
    lon: sample.lon,
    kind,
    peak: sample.windowPeak,
    rms: sample.windowRms,
    speedContext: sample.speedContext,
    accuracyM: sample.accuracyM,
  };
}
