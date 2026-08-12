import { describe, expect, it } from "vitest";

import { clusterSensorEvents } from "@/lib/sensors/clusterSensorEvents";
import { detectAnomalies } from "@/lib/sensors/detectAnomalies";
import { preprocessSensorSamples } from "@/lib/sensors/preprocessSensorSamples";
import { gravityForOrientation } from "@/lib/sensors/buildSyntheticTrace";
import type { SensorCandidateHit, SensorSample } from "@/types/sensor";

function drive(params: {
  durationSeconds?: number;
  hz?: number;
  speedMps?: number | null;
  mutate?: (i: number, progress: number, base: SensorSample) => SensorSample;
}): ReturnType<typeof preprocessSensorSamples> {
  const hz = params.hz ?? 10;
  const duration = params.durationSeconds ?? 10;
  const g = gravityForOrientation("flat");
  const samples: SensorSample[] = [];
  const n = duration * hz + 1;
  for (let i = 0; i < n; i += 1) {
    const progress = i / (n - 1);
    const base: SensorSample = {
      t: i / hz,
      lat: 23.67 - progress * 0.02,
      lon: 86.15 - progress * 0.02,
      speedMps: params.speedMps === undefined ? 12 : params.speedMps,
      ax: g.ax,
      ay: g.ay,
      az: g.az,
      accuracyM: 8,
    };
    samples.push(params.mutate ? params.mutate(i, progress, base) : base);
  }
  return preprocessSensorSamples(samples);
}

describe("detectAnomalies", () => {
  it("finds no events on a calm road", () => {
    const hits = detectAnomalies(drive({}));
    expect(hits.filter((h) => h.kind === "vibration_anomaly")).toHaveLength(0);
  });

  it("detects a strong impact as vibration_anomaly", () => {
    const hits = detectAnomalies(
      drive({
        mutate: (i, _p, base) => (i === 40 ? { ...base, az: base.az + 5.5 } : base),
      }),
    );
    expect(hits.some((h) => h.kind === "vibration_anomaly")).toBe(true);
  });

  it("detects sustained rough stretch", () => {
    const hits = detectAnomalies(
      drive({
        durationSeconds: 12,
        mutate: (_i, progress, base) =>
          progress > 0.35 && progress < 0.55 ? { ...base, az: base.az + 2.5 } : base,
      }),
    );
    expect(hits.some((h) => h.kind === "rough_surface")).toBe(true);
  });

  it("suppresses impact-style detections at very low speed", () => {
    const hits = detectAnomalies(
      drive({
        speedMps: 1.0,
        mutate: (i, _p, base) => (i === 40 ? { ...base, az: base.az + 5.5 } : base),
      }),
    );
    expect(hits.filter((h) => h.kind === "vibration_anomaly")).toHaveLength(0);
  });

  it("allows detection when speed is unknown (marked in context)", () => {
    const hits = detectAnomalies(
      drive({
        speedMps: null,
        mutate: (i, _p, base) => (i === 40 ? { ...base, az: base.az + 5.5 } : base),
      }),
    );
    const impact = hits.find((h) => h.kind === "vibration_anomaly");
    expect(impact).toBeDefined();
    expect(impact!.speedContext).toBe("unknown");
  });
});

describe("clusterSensorEvents", () => {
  it("merges repeated nearby spikes into one event", () => {
    const hits: SensorCandidateHit[] = [
      {
        t: 1.0,
        lat: 23.66,
        lon: 86.14,
        kind: "vibration_anomaly",
        peak: 5,
        rms: 2,
        speedContext: "normal",
        accuracyM: 8,
      },
      {
        t: 1.3,
        lat: 23.6601,
        lon: 86.1401,
        kind: "vibration_anomaly",
        peak: 5.5,
        rms: 2.2,
        speedContext: "normal",
        accuracyM: 8,
      },
      {
        t: 1.6,
        lat: 23.6602,
        lon: 86.1402,
        kind: "vibration_anomaly",
        peak: 4.8,
        rms: 2.1,
        speedContext: "normal",
        accuracyM: 8,
      },
    ];
    const events = clusterSensorEvents(hits);
    expect(events).toHaveLength(1);
    expect(events[0]!.hitCount).toBe(3);
    expect(events[0]!.peak).toBe(5.5);
  });

  it("keeps separated events distinct", () => {
    const hits: SensorCandidateHit[] = [
      {
        t: 1,
        lat: 23.66,
        lon: 86.14,
        kind: "vibration_anomaly",
        peak: 5,
        rms: 2,
        speedContext: "normal",
        accuracyM: 8,
      },
      {
        t: 20,
        lat: 23.64,
        lon: 86.12,
        kind: "vibration_anomaly",
        peak: 5.2,
        rms: 2,
        speedContext: "normal",
        accuracyM: 8,
      },
    ];
    expect(clusterSensorEvents(hits)).toHaveLength(2);
  });

  it("applies cooldown to near-duplicate clusters", () => {
    const hits: SensorCandidateHit[] = [
      {
        t: 1,
        lat: 23.66,
        lon: 86.14,
        kind: "vibration_anomaly",
        peak: 5,
        rms: 2,
        speedContext: "normal",
        accuracyM: 8,
      },
      {
        t: 3.5,
        lat: 23.6602,
        lon: 86.1402,
        kind: "vibration_anomaly",
        peak: 5.1,
        rms: 2,
        speedContext: "normal",
        accuracyM: 8,
      },
    ];
    expect(clusterSensorEvents(hits)).toHaveLength(1);
  });
});
