import type {
  FusionConfig,
  IndependentEvidenceGroup,
  NormalizedObservation,
} from "@/types/evidenceFusion";
import { DEFAULT_FUSION_CONFIG } from "@/types/evidenceFusion";
import type { RoadSegment } from "@/types/roadQuality";
import { overlapMeters } from "@/lib/quality/fusion/normalizeObservations";

/**
 * Collapse same-journey near-duplicates into IndependentEvidenceGroup units.
 * Different journeyKeys remain separate (cross-journey independence).
 */
export function groupIndependentEvidence(
  segment: RoadSegment,
  normalized: NormalizedObservation[],
  config: FusionConfig = DEFAULT_FUSION_CONFIG,
): IndependentEvidenceGroup[] {
  if (normalized.length === 0) {
    return [];
  }

  const ordered = [...normalized].sort(
    (a, b) =>
      a.observedAtMs - b.observedAtMs ||
      a.midpointMeters - b.midpointMeters ||
      a.observation.id.localeCompare(b.observation.id),
  );

  const clusters: NormalizedObservation[][] = [];
  let current: NormalizedObservation[] = [ordered[0]!];

  for (let i = 1; i < ordered.length; i += 1) {
    const next = ordered[i]!;
    const seed = current[0]!;
    const last = current[current.length - 1]!;

    const sameJourney = next.journeyKey === seed.journeyKey;
    const sameSource = next.sourceKind === seed.sourceKind;
    const samePolarity = next.polarity === seed.polarity;
    const withinMeters =
      Math.abs(next.midpointMeters - last.midpointMeters) <=
      config.withinJourneyMaxMidpointDeltaMeters;
    const withinTime =
      Math.abs(next.observedAtMs - last.observedAtMs) <=
      config.withinJourneyMaxTimeDeltaSeconds * 1000;

    if (sameJourney && sameSource && samePolarity && withinMeters && withinTime) {
      current.push(next);
    } else {
      clusters.push(current);
      current = [next];
    }
  }
  clusters.push(current);

  const groups = clusters.map((cluster, index) => toGroup(segment, cluster, index));

  // Session cap: keep strongest unit per (sourceKind, sessionKey, day)
  return applySessionCap(groups, config);
}

function toGroup(
  segment: RoadSegment,
  cluster: NormalizedObservation[],
  index: number,
): IndependentEvidenceGroup {
  const first = cluster[0]!;
  let fromMeters = first.fromMeters;
  let toMeters = first.toMeters;
  let midSum = 0;
  let trust = 0;
  let observedAtMs = first.observedAtMs;
  const observationIds: string[] = [];

  for (const member of cluster) {
    fromMeters = Math.min(fromMeters, member.fromMeters);
    toMeters = Math.max(toMeters, member.toMeters);
    midSum += member.midpointMeters;
    trust = Math.max(trust, member.trust);
    observedAtMs = Math.max(observedAtMs, member.observedAtMs);
    observationIds.push(member.observation.id);
  }

  const midpointMeters = midSum / cluster.length;
  const obsLength = Math.max(1, toMeters - fromMeters);
  const overlap = overlapMeters(fromMeters, toMeters, segment.fromMeters, segment.toMeters);
  const spatialShare = Math.min(1, overlap / obsLength);

  return {
    id: `ieg:${segment.id}:${index}:${first.journeyKey}:${first.polarity}`,
    polarity: first.polarity,
    sourceKind: first.sourceKind,
    journeyKey: first.journeyKey,
    sessionKey: first.sessionKey,
    observationIds,
    midpointMeters,
    fromMeters,
    toMeters,
    observedAtMs,
    trust,
    isPrototype: cluster.some((m) => m.isPrototype),
    spatialShare,
    memberCount: cluster.length,
  };
}

function applySessionCap(
  groups: IndependentEvidenceGroup[],
  config: FusionConfig,
): IndependentEvidenceGroup[] {
  const kept: IndependentEvidenceGroup[] = [];
  const counts = new Map<string, number>();

  const ranked = [...groups].sort(
    (a, b) => b.trust - a.trust || b.observedAtMs - a.observedAtMs || a.id.localeCompare(b.id),
  );

  for (const group of ranked) {
    const day = Math.floor(group.observedAtMs / (1000 * 60 * 60 * 24));
    const key = `${group.sourceKind}:${group.sessionKey}:${day}`;
    const used = counts.get(key) ?? 0;
    if (used >= config.maxUnitsPerSessionPerDay) {
      continue;
    }
    counts.set(key, used + 1);
    kept.push(group);
  }

  return kept.sort((a, b) => a.observedAtMs - b.observedAtMs || a.id.localeCompare(b.id));
}
