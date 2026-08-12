import { haversineMeters } from "@/lib/quality/geoDistance";
import type { RoughnessEvent, SensorCandidateHit, SensorPipelineOptions } from "@/types/sensor";
import { DEFAULT_SENSOR_PIPELINE_OPTIONS } from "@/types/sensor";

/**
 * Merge nearby candidate hits into one physical RoughnessEvent, then apply cooldown.
 */
export function clusterSensorEvents(
  hits: SensorCandidateHit[],
  options: Partial<SensorPipelineOptions> = {},
): RoughnessEvent[] {
  const opts = { ...DEFAULT_SENSOR_PIPELINE_OPTIONS, ...options };
  if (hits.length === 0) {
    return [];
  }

  const ordered = [...hits].sort((a, b) => a.t - b.t || a.kind.localeCompare(b.kind));
  const clusters: SensorCandidateHit[][] = [];
  let current: SensorCandidateHit[] = [ordered[0]!];

  for (let i = 1; i < ordered.length; i += 1) {
    const hit = ordered[i]!;
    const seed = current[0]!;
    const last = current[current.length - 1]!;
    const sameKind = hit.kind === seed.kind;
    const withinTime = hit.t - last.t <= opts.clusterMaxDeltaSeconds;
    const withinSpace =
      haversineMeters({ lon: hit.lon, lat: hit.lat }, { lon: last.lon, lat: last.lat }) <=
      opts.clusterMaxDistanceMeters;

    if (sameKind && withinTime && withinSpace) {
      current.push(hit);
    } else {
      clusters.push(current);
      current = [hit];
    }
  }
  clusters.push(current);

  const events = clusters.map((cluster, index) => toEvent(cluster, index));
  return applyCooldown(events, opts);
}

function toEvent(cluster: SensorCandidateHit[], index: number): RoughnessEvent {
  const first = cluster[0]!;
  const last = cluster[cluster.length - 1]!;
  let peak = 0;
  let rmsSum = 0;
  let latSum = 0;
  let lonSum = 0;

  for (const hit of cluster) {
    peak = Math.max(peak, hit.peak);
    rmsSum += hit.rms;
    latSum += hit.lat;
    lonSum += hit.lon;
  }

  return {
    id: `roughness:${index}:${first.kind}:${first.t.toFixed(3)}`,
    kind: first.kind,
    tStart: first.t,
    tEnd: last.t,
    lat: latSum / cluster.length,
    lon: lonSum / cluster.length,
    peak,
    rms: rmsSum / cluster.length,
    hitCount: cluster.length,
    speedContext: first.speedContext,
    accuracyM: first.accuracyM,
    associated: false,
    routeMeters: null,
    fromMeters: null,
    toMeters: null,
    snapDistanceMeters: null,
  };
}

function applyCooldown(events: RoughnessEvent[], opts: SensorPipelineOptions): RoughnessEvent[] {
  const kept: RoughnessEvent[] = [];

  for (const event of events) {
    const blocked = kept.some((prior) => {
      if (prior.kind !== event.kind) {
        return false;
      }
      const dt = event.tStart - prior.tEnd;
      const dist = haversineMeters(
        { lon: event.lon, lat: event.lat },
        { lon: prior.lon, lat: prior.lat },
      );
      const inCooldown = dt <= opts.cooldownSeconds && dist <= opts.cooldownMeters;
      if (!inCooldown) {
        return false;
      }
      return event.peak < prior.peak * opts.cooldownPeakFactor;
    });

    if (!blocked) {
      kept.push(event);
    }
  }

  return kept;
}
