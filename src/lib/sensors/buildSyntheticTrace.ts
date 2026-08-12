import { buildCumulativeRoute, pointAtDistance } from "@/lib/quality/geoDistance";
import type { LineStringCoordinates } from "@/types/geo";
import type { SensorSample, SensorTrace } from "@/types/sensor";

export const SENSOR_TRACE_DISCLOSURE =
  "Simulated sensor trace for RoadSense prototype. Not real road-condition data.";

export type SyntheticTraceProfile =
  | "normal"
  | "rough"
  | "multi_impact"
  | "separate_events"
  | "speed_bump"
  | "noisy"
  | "irregular"
  | "off_route";

/**
 * Build a deterministic prototype trace aligned to a route geometry (demo / tests).
 * Positions follow the route unless profile is off_route.
 */
export function buildSyntheticTraceAlongRoute(params: {
  routeId: string;
  geometry: LineStringCoordinates;
  profile: SyntheticTraceProfile;
  id?: string;
  hz?: number;
  durationSeconds?: number;
}): SensorTrace {
  const hz = params.hz ?? 10;
  const durationSeconds = params.durationSeconds ?? 20;
  const cumulative = buildCumulativeRoute(params.geometry);
  if (!cumulative) {
    throw new Error("Cannot build synthetic sensor trace without valid route geometry.");
  }

  const samples: SensorSample[] = [];
  const dt = 1 / hz;
  const sampleCount = Math.floor(durationSeconds * hz) + 1;

  for (let i = 0; i < sampleCount; i += 1) {
    const t = i * dt;
    const progress = sampleCount === 1 ? 0 : i / (sampleCount - 1);
    const onRoute = pointAtDistance(cumulative, progress * cumulative.totalMeters);

    let lat = onRoute.lat;
    let lon = onRoute.lon;
    if (params.profile === "off_route" && progress > 0.4 && progress < 0.6) {
      // ~2 km offset — clearly off corridor
      lat += 0.02;
      lon += 0.02;
    }

    const base = gravityForOrientation(params.profile === "noisy" ? "tilted" : "flat");
    let ax = base.ax;
    let ay = base.ay;
    let az = base.az;
    let speedMps: number | null = 12.5;

    if (params.profile === "noisy") {
      ax += pseudoNoise(i, 0.15);
      ay += pseudoNoise(i + 3, 0.12);
      az += pseudoNoise(i + 7, 0.1);
    }

    if (params.profile === "normal") {
      // calm road — tiny noise only
      ax += pseudoNoise(i, 0.05);
      ay += pseudoNoise(i + 1, 0.04);
    }

    if (params.profile === "rough" && progress > 0.35 && progress < 0.55) {
      const bump = 2.2 + Math.abs(pseudoNoise(i, 0.4));
      az += bump;
    }

    if (params.profile === "multi_impact" && progress > 0.4 && progress < 0.45) {
      // Keep GPS stable during burst so temporal clustering merges spikes.
      const anchor = pointAtDistance(cumulative, 0.42 * cumulative.totalMeters);
      lat = anchor.lat;
      lon = anchor.lon;
      if (i % 2 === 0) {
        az += 5.5;
      }
    }

    if (params.profile === "separate_events") {
      if (Math.abs(progress - 0.25) < 0.01) {
        az += 5.2;
      }
      if (Math.abs(progress - 0.75) < 0.01) {
        az += 5.4;
      }
    }

    if (params.profile === "speed_bump" && Math.abs(progress - 0.5) < 0.015) {
      az += 4.8;
      ay += 1.2;
    }

    if (params.profile === "irregular") {
      // skip some samples by not pushing — create gaps via continue on odd multiples
      if (i > 0 && i % 7 === 0) {
        continue;
      }
      // irregular Δt already from skipped indices; keep t as wall of sequence
    }

    if (params.profile === "multi_impact" && progress < 0.2) {
      speedMps = 1.0; // low-speed prefix should not fire impacts
    }

    samples.push({
      t,
      lat,
      lon,
      speedMps,
      ax,
      ay,
      az,
      accuracyM: 8,
    });
  }

  // Ensure irregular profile still has a strong on-route impact
  if (params.profile === "irregular") {
    const mid = pointAtDistance(cumulative, 0.5 * cumulative.totalMeters);
    samples.push({
      t: durationSeconds * 0.5,
      lat: mid.lat,
      lon: mid.lon,
      speedMps: 11,
      ax: 0.2,
      ay: 0.1,
      az: 9.81 + 5.5,
      accuracyM: 12,
    });
    samples.sort((a, b) => a.t - b.t);
  }

  return {
    id: params.id ?? `synthetic-${params.profile}`,
    version: "0.1.0-prototype",
    isPrototype: true,
    disclosure: SENSOR_TRACE_DISCLOSURE,
    baseTimeIso: "2026-01-01T00:00:00.000Z",
    sampleHz: hz,
    routeHint: {
      label: `Synthetic ${params.profile} along route`,
      optionalRouteId: params.routeId,
    },
    samples,
  };
}

/** Flat vs tilted gravity vectors with similar magnitude (~9.81). */
export function gravityForOrientation(orientation: "flat" | "tilted" | "vertical"): {
  ax: number;
  ay: number;
  az: number;
} {
  if (orientation === "flat") {
    return { ax: 0, ay: 0, az: 9.81 };
  }
  if (orientation === "vertical") {
    return { ax: 9.81, ay: 0, az: 0 };
  }
  // ~45° tilt in xz
  const g = 9.81 / Math.SQRT2;
  return { ax: g, ay: 0, az: g };
}

/** Deterministic pseudo-noise in [-amp, amp]. */
function pseudoNoise(seed: number, amp: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  const frac = x - Math.floor(x);
  return (frac * 2 - 1) * amp;
}

export function emptyPrototypeTrace(id: string): SensorTrace {
  return {
    id,
    version: "0.1.0-prototype",
    isPrototype: true,
    disclosure: SENSOR_TRACE_DISCLOSURE,
    baseTimeIso: "2026-01-01T00:00:00.000Z",
    sampleHz: 10,
    samples: [],
  };
}
