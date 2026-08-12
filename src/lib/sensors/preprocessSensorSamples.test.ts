import { describe, expect, it } from "vitest";

import {
  accelerationMagnitude,
  classifySpeedContext,
  preprocessSensorSamples,
} from "@/lib/sensors/preprocessSensorSamples";
import { gravityForOrientation } from "@/lib/sensors/buildSyntheticTrace";
import type { SensorSample } from "@/types/sensor";

function sample(
  partial: Partial<SensorSample> & Pick<SensorSample, "t" | "ax" | "ay" | "az">,
): SensorSample {
  return {
    lat: 23.66,
    lon: 86.14,
    speedMps: 12,
    accuracyM: 8,
    ...partial,
  };
}

describe("preprocessSensorSamples", () => {
  it("computes magnitude and converges gravity on a static phone", () => {
    const g = gravityForOrientation("flat");
    const samples = Array.from({ length: 40 }, (_, i) =>
      sample({ t: i * 0.1, ax: g.ax, ay: g.ay, az: g.az }),
    );
    const processed = preprocessSensorSamples(samples);
    expect(processed.length).toBe(40);
    expect(processed[0]!.magnitude).toBeCloseTo(accelerationMagnitude(g.ax, g.ay, g.az), 5);
    const last = processed[processed.length - 1]!;
    expect(last.gravityEstimate).toBeCloseTo(9.81, 1);
    expect(last.dynamicAcceleration).toBeLessThan(0.2);
  });

  it("yields comparable dynamic peaks for flat vs tilted bump of same magnitude delta", () => {
    const flat = gravityForOrientation("flat");
    const tilted = gravityForOrientation("tilted");
    const bump = 5;

    const flatSamples: SensorSample[] = [];
    const tiltedSamples: SensorSample[] = [];
    for (let i = 0; i < 30; i += 1) {
      const t = i * 0.1;
      const hit = i === 20;
      flatSamples.push(
        sample({
          t,
          ax: flat.ax,
          ay: flat.ay,
          az: flat.az + (hit ? bump : 0),
        }),
      );
      tiltedSamples.push(
        sample({
          t,
          ax: tilted.ax + (hit ? bump / Math.SQRT2 : 0),
          ay: tilted.ay,
          az: tilted.az + (hit ? bump / Math.SQRT2 : 0),
        }),
      );
    }

    const flatPeak = Math.max(
      ...preprocessSensorSamples(flatSamples).map((s) => s.dynamicAcceleration),
    );
    const tiltedPeak = Math.max(
      ...preprocessSensorSamples(tiltedSamples).map((s) => s.dynamicAcceleration),
    );

    // Not perfect invariance, but same-order peaks.
    expect(Math.abs(flatPeak - tiltedPeak)).toBeLessThan(1.5);
    expect(flatPeak).toBeGreaterThan(3);
    expect(tiltedPeak).toBeGreaterThan(3);
  });

  it("skips incomplete samples and sorts irregular timestamps", () => {
    const processed = preprocessSensorSamples([
      sample({ t: 1.0, ax: 0, ay: 0, az: 9.81 }),
      sample({ t: 0.0, ax: 0, ay: 0, az: 9.81 }),
      { t: 0.5, lat: 1, lon: 2, ax: Number.NaN, ay: 0, az: 9.81 },
    ]);
    expect(processed.map((s) => s.t)).toEqual([0, 1]);
  });

  it("classifies speed contexts", () => {
    expect(classifySpeedContext(null)).toBe("unknown");
    expect(classifySpeedContext(1)).toBe("low");
    expect(classifySpeedContext(12)).toBe("normal");
    expect(classifySpeedContext(40)).toBe("high");
  });

  it("keeps noise-floor dynamic acceleration low", () => {
    const g = gravityForOrientation("flat");
    const samples = Array.from({ length: 50 }, (_, i) =>
      sample({
        t: i * 0.1,
        ax: g.ax + (i % 2 === 0 ? 0.05 : -0.05),
        ay: g.ay,
        az: g.az,
      }),
    );
    const processed = preprocessSensorSamples(samples);
    const maxDyn = Math.max(...processed.map((s) => s.dynamicAcceleration));
    expect(maxDyn).toBeLessThan(1);
  });
});
