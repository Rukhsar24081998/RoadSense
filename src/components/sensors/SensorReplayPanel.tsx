"use client";

import { useMemo, useState } from "react";

import roughRoadTrace from "../../../data/prototype/sensor-traces/rough-road.json";
import { fuseRouteAssessments } from "@/lib/quality/fusion/fuseRouteAssessments";
import { segmentizeRoute } from "@/lib/quality/segmentizeRoute";
import {
  buildSyntheticTraceAlongRoute,
  type SyntheticTraceProfile,
} from "@/lib/sensors/buildSyntheticTrace";
import { parseSensorTraceFixture } from "@/lib/sensors/parseSensorTraceFixture";
import { replaySensorTrace } from "@/lib/sensors/replaySensorTrace";
import { formatDistanceMeters } from "@/lib/routing/formatRouteMetrics";
import type { RoadQualityAssessment, RoadQualityObservation } from "@/types/roadQuality";
import type { RouteSummary } from "@/types/route";

type SensorReplayPanelProps = {
  route: RouteSummary | null;
};

const PROFILES: Array<{ id: SyntheticTraceProfile; label: string }> = [
  { id: "normal", label: "Normal" },
  { id: "rough", label: "Rough" },
  { id: "multi_impact", label: "Multi-impact" },
  { id: "separate_events", label: "Separate" },
  { id: "speed_bump", label: "Speed-bump-like" },
  { id: "off_route", label: "Off-route" },
];

/**
 * Developer/demo panel: sensor replay + optional fusion preview.
 * Does not replace PrototypeRoadQualityProvider scores on the map.
 */
export function SensorReplayPanel({ route }: SensorReplayPanelProps) {
  const [profile, setProfile] = useState<SyntheticTraceProfile>("rough");
  const [observations, setObservations] = useState<RoadQualityObservation[] | null>(null);
  const [fusionPreview, setFusionPreview] = useState<RoadQualityAssessment[] | null>(null);
  const [meta, setMeta] = useState<{
    eventCount: number;
    associatedCount: number;
    unassociatedCount: number;
    traceId: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fixturePreview = useMemo(() => {
    try {
      return parseSensorTraceFixture(roughRoadTrace);
    } catch {
      return null;
    }
  }, []);

  if (!route) {
    return null;
  }

  const runReplay = () => {
    try {
      setError(null);
      const trace = buildSyntheticTraceAlongRoute({
        routeId: route.id,
        geometry: route.geometry,
        profile,
        id: `demo-${profile}`,
      });
      const result = replaySensorTrace({
        trace,
        routeId: route.id,
        geometry: route.geometry,
      });
      setObservations(result.observations);
      setMeta({
        eventCount: result.events.length,
        associatedCount: result.associatedCount,
        unassociatedCount: result.unassociatedCount,
        traceId: trace.id,
      });

      // Fusion preview only — does not mutate live prototype assessments.
      const segments = segmentizeRoute(route.geometry, {
        routeId: route.id,
        targetLengthMeters: 500,
      });
      // Simulate two independent journeys by cloning with a second journeyId for demo strength.
      const multiJourneyObs =
        result.observations.length > 0
          ? [
              ...result.observations,
              ...result.observations.map((observation, index) => ({
                ...observation,
                id: `${observation.id}:journey-b:${index}`,
                journeyId: `${trace.id}-b`,
                sessionId: `${trace.id}-b`,
                traceId: `${trace.id}-b`,
              })),
            ]
          : [];
      const assessments = fuseRouteAssessments({
        segments,
        observations: multiJourneyObs,
        asOf: trace.baseTimeIso,
      });
      setFusionPreview(assessments.filter((a) => a.observationIds.length > 0).slice(0, 5));
    } catch (err) {
      setObservations(null);
      setFusionPreview(null);
      setMeta(null);
      setError(err instanceof Error ? err.message : "Sensor replay failed.");
    }
  };

  return (
    <div className="border-rs-border/70 bg-rs-bg/50 space-y-2 rounded-lg border px-3 py-2.5">
      <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
        Sensor replay (prototype)
      </p>
      <p className="text-rs-muted text-[11px] leading-snug">
        Developer demo only. Simulated IMU+GPS → observations → optional fusion preview. Does not
        replace prototype route quality scores. Not real road-condition data.
      </p>

      <label className="text-rs-muted block text-[11px]">
        Trace profile
        <select
          className="border-rs-border bg-rs-panel text-rs-fg mt-1 w-full rounded-md border px-2 py-1.5 text-xs"
          value={profile}
          onChange={(event) => setProfile(event.target.value as SyntheticTraceProfile)}
        >
          {PROFILES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className="border-rs-border text-rs-fg hover:bg-rs-panel w-full rounded-md border px-2 py-1.5 text-xs font-medium"
        onClick={runReplay}
      >
        Replay prototype sensor trace
      </button>

      {fixturePreview ? (
        <p className="text-rs-muted text-[10px]">
          Static fixture available: {fixturePreview.id} ({fixturePreview.samples.length} samples)
        </p>
      ) : null}

      {error ? <p className="text-xs text-red-200">{error}</p> : null}

      {meta ? (
        <div className="space-y-1">
          <p className="text-rs-fg text-xs">
            Detected {meta.eventCount} event(s) → {observations?.length ?? 0} route-associated
            observation(s)
          </p>
          <p className="text-rs-muted text-[11px]">
            Associated {meta.associatedCount} · excluded off-route {meta.unassociatedCount} · trace{" "}
            {meta.traceId}
          </p>
          <p className="text-[11px] text-amber-100/90">
            Prototype/simulated sensor observation — not confirmed potholes.
          </p>
        </div>
      ) : null}

      {observations && observations.length > 0 ? (
        <ul className="max-h-40 space-y-1.5 overflow-y-auto text-[11px]">
          {observations.map((observation) => (
            <li
              key={observation.id}
              className="border-rs-border/50 bg-rs-panel/40 rounded border px-2 py-1"
            >
              <p className="text-rs-fg font-medium">{observation.kind}</p>
              <p className="text-rs-muted">{observation.summary}</p>
              <p className="text-rs-muted">
                {observation.fromMeters !== undefined && observation.toMeters !== undefined
                  ? `${formatDistanceMeters(observation.fromMeters)}–${formatDistanceMeters(observation.toMeters)} along route`
                  : "No meter range"}
                {" · "}trust {observation.trust.toFixed(2)} · {observation.sourceKind}
              </p>
            </li>
          ))}
        </ul>
      ) : null}

      {fusionPreview && fusionPreview.length > 0 ? (
        <div className="border-rs-border/50 space-y-1 rounded border px-2 py-1.5">
          <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
            Fusion preview (method: fused)
          </p>
          <p className="text-rs-muted text-[10px]">
            Demo clones the trace as a second journey so independence rules can illustrate known vs
            unknown. Live map scores stay on the prototype path.
          </p>
          <ul className="max-h-32 space-y-1 overflow-y-auto text-[11px]">
            {fusionPreview.map((assessment) => (
              <li key={assessment.segmentId} className="text-rs-muted">
                {assessment.band}
                {assessment.score !== null ? ` ${assessment.score}/100` : " —"} · conf{" "}
                {assessment.confidence.toFixed(2)}
                {assessment.evidenceStrength !== undefined
                  ? ` · strength ${assessment.evidenceStrength.toFixed(2)}`
                  : ""}
                {assessment.conflict ? " · conflict" : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
