"use client";

import { useEffect, useMemo, useState } from "react";

import { getRoadQualityProvider } from "@/lib/providers";
import { compareRoutes } from "@/lib/routing/compareRoutes";
import { summarizeJourneyQuality } from "@/lib/quality/summarizeJourneyQuality";
import {
  emptyQualityCollection,
  resolveQualityOverlay,
  type QualityFeatureCollection,
} from "@/lib/quality/toQualityGeoJson";
import type { JourneyQualityInsight } from "@/types/journeyQuality";
import type { RouteQualityAnalysis } from "@/types/roadQuality";
import type { RouteComparison, RouteOption } from "@/types/routeComparison";

export type RoutesQualityStatus = "idle" | "loading" | "success" | "error";

type UseRoutesQualityResult = {
  status: RoutesQualityStatus;
  errorMessage: string | null;
  insightsByRouteId: Record<string, JourneyQualityInsight>;
  analysesByRouteId: Record<string, RouteQualityAnalysis>;
  comparison: RouteComparison | null;
  /** Selected-route views for map + journey panel. */
  analysis: RouteQualityAnalysis | null;
  insight: JourneyQualityInsight | null;
  qualityGeoJson: QualityFeatureCollection;
  selectedSegmentId: string | null;
  setSelectedSegmentId: (segmentId: string | null) => void;
};

/**
 * Analyze every accepted route option through the existing quality pipeline,
 * then build an advisory RouteComparison. Overlay uses the selected route only.
 */
export function useRoutesQuality(
  options: RouteOption[],
  selectedRouteId: string | null,
): UseRoutesQualityResult {
  const optionsKey = options.map((option) => option.id).join("|");
  const [analysesByRouteId, setAnalysesByRouteId] = useState<Record<string, RouteQualityAnalysis>>(
    {},
  );
  const [status, setStatus] = useState<RoutesQualityStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string>("");
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);

  if (activeKey !== optionsKey) {
    setActiveKey(optionsKey);
    setAnalysesByRouteId({});
    setSelectedSegmentId(null);
    setErrorMessage(null);
    setStatus(options.length > 0 ? "loading" : "idle");
  }

  useEffect(() => {
    if (options.length === 0) {
      return;
    }

    const key = optionsKey;
    let cancelled = false;
    const provider = getRoadQualityProvider();

    void Promise.all(
      options.map(async (option) => {
        const analysis = await provider.analyzeRoute({
          routeId: option.summary.id,
          geometry: option.summary.geometry,
          distanceMeters: option.summary.distanceMeters,
        });
        return [option.id, analysis] as const;
      }),
    )
      .then((entries) => {
        if (cancelled) {
          return;
        }
        const next: Record<string, RouteQualityAnalysis> = {};
        for (const [id, analysis] of entries) {
          next[id] = analysis;
        }
        setAnalysesByRouteId(next);
        setStatus("success");
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        setAnalysesByRouteId({});
        setStatus("error");
        setErrorMessage(error instanceof Error ? error.message : "Road-quality analysis failed.");
      });

    return () => {
      cancelled = true;
      void key;
    };
  }, [options, optionsKey]);

  const insightsByRouteId = useMemo(() => {
    const insights: Record<string, JourneyQualityInsight> = {};
    for (const [routeId, analysis] of Object.entries(analysesByRouteId)) {
      insights[routeId] = summarizeJourneyQuality(analysis);
    }
    return insights;
  }, [analysesByRouteId]);

  const comparison = useMemo(() => {
    if (status !== "success" || options.length === 0) {
      return null;
    }
    if (Object.keys(insightsByRouteId).length < options.length) {
      return null;
    }
    return compareRoutes(options, insightsByRouteId);
  }, [insightsByRouteId, options, status]);

  const analysis =
    selectedRouteId && analysesByRouteId[selectedRouteId]
      ? analysesByRouteId[selectedRouteId]!
      : null;
  const insight =
    selectedRouteId && insightsByRouteId[selectedRouteId]
      ? insightsByRouteId[selectedRouteId]!
      : null;

  const resolvedSegmentId = useMemo(() => {
    if (!analysis || !selectedSegmentId) {
      return null;
    }
    return analysis.segments.some((segment) => segment.id === selectedSegmentId)
      ? selectedSegmentId
      : null;
  }, [analysis, selectedSegmentId]);

  const qualityGeoJson = useMemo(
    () => resolveQualityOverlay(selectedRouteId, analysis),
    [selectedRouteId, analysis],
  );

  return {
    status: activeKey === optionsKey ? status : options.length > 0 ? "loading" : "idle",
    errorMessage: activeKey === optionsKey ? errorMessage : null,
    insightsByRouteId,
    analysesByRouteId,
    comparison,
    analysis,
    insight,
    qualityGeoJson: selectedRouteId ? qualityGeoJson : emptyQualityCollection(),
    selectedSegmentId: resolvedSegmentId,
    setSelectedSegmentId,
  };
}
