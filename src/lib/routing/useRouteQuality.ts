"use client";

import { useEffect, useMemo, useState } from "react";

import { getRoadQualityProvider } from "@/lib/providers";
import { summarizeJourneyQuality } from "@/lib/quality/summarizeJourneyQuality";
import {
  emptyQualityCollection,
  resolveQualityOverlay,
  type QualityFeatureCollection,
} from "@/lib/quality/toQualityGeoJson";
import type { JourneyQualityInsight } from "@/types/journeyQuality";
import type { RouteQualityAnalysis } from "@/types/roadQuality";
import type { RouteSummary } from "@/types/route";

export type RouteQualityStatus = "idle" | "loading" | "success" | "error";

type QualityState = {
  routeId: string | null;
  status: RouteQualityStatus;
  analysis: RouteQualityAnalysis | null;
  errorMessage: string | null;
  selectedSegmentId: string | null;
};

type UseRouteQualityResult = {
  analysis: RouteQualityAnalysis | null;
  insight: JourneyQualityInsight | null;
  status: RouteQualityStatus;
  errorMessage: string | null;
  qualityGeoJson: QualityFeatureCollection;
  selectedSegmentId: string | null;
  setSelectedSegmentId: (segmentId: string | null) => void;
};

const IDLE_STATE: QualityState = {
  routeId: null,
  status: "idle",
  analysis: null,
  errorMessage: null,
  selectedSegmentId: null,
};

/**
 * Runs RoadQualityProvider.analyzeRoute when a route is available.
 * Derives JourneyQualityInsight for the trip panel; GeoJSON stays segment-based.
 */
export function useRouteQuality(route: RouteSummary | null): UseRouteQualityResult {
  const routeId = route?.id ?? null;
  const [state, setState] = useState<QualityState>(IDLE_STATE);

  if (state.routeId !== routeId) {
    setState({
      routeId,
      status: routeId ? "loading" : "idle",
      analysis: null,
      errorMessage: null,
      selectedSegmentId: null,
    });
  }

  useEffect(() => {
    if (!route) {
      return;
    }

    const currentRouteId = route.id;
    let cancelled = false;

    void getRoadQualityProvider()
      .analyzeRoute({
        routeId: route.id,
        geometry: route.geometry,
        distanceMeters: route.distanceMeters,
      })
      .then((result) => {
        if (cancelled) {
          return;
        }
        setState((previous) =>
          previous.routeId !== currentRouteId
            ? previous
            : {
                ...previous,
                status: "success",
                analysis: result,
                errorMessage: null,
              },
        );
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        setState((previous) =>
          previous.routeId !== currentRouteId
            ? previous
            : {
                ...previous,
                status: "error",
                analysis: null,
                errorMessage:
                  error instanceof Error ? error.message : "Road-quality analysis failed.",
              },
        );
      });

    return () => {
      cancelled = true;
    };
  }, [route]);

  const analysis = state.routeId === routeId ? state.analysis : null;
  const status = state.routeId === routeId ? state.status : routeId ? "loading" : "idle";
  const errorMessage = state.routeId === routeId ? state.errorMessage : null;

  const insight = useMemo(() => (analysis ? summarizeJourneyQuality(analysis) : null), [analysis]);

  const selectedSegmentId = useMemo(() => {
    if (!analysis || !state.selectedSegmentId) {
      return null;
    }
    return analysis.segments.some((segment) => segment.id === state.selectedSegmentId)
      ? state.selectedSegmentId
      : null;
  }, [analysis, state.selectedSegmentId]);

  const qualityGeoJson = useMemo(
    () => resolveQualityOverlay(routeId, analysis),
    [routeId, analysis],
  );

  return {
    analysis,
    insight,
    status,
    errorMessage,
    qualityGeoJson: routeId ? qualityGeoJson : emptyQualityCollection(),
    selectedSegmentId,
    setSelectedSegmentId: (segmentId: string | null) => {
      setState((previous) => ({ ...previous, selectedSegmentId: segmentId }));
    },
  };
}
