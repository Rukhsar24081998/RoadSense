"use client";

import { useMemo } from "react";

import { bandLabel, findAssessmentForSegment } from "@/lib/quality/formatRouteQualitySummary";
import { formatDistance, formatPercent, scoreQualifier } from "@/lib/quality/explainJourneyQuality";
import { summarizeJourneyQuality } from "@/lib/quality/summarizeJourneyQuality";
import type { JourneyQualityInsight } from "@/types/journeyQuality";
import type { RouteQualityAnalysis } from "@/types/roadQuality";

type RouteQualitySummaryProps = {
  analysis: RouteQualityAnalysis | null;
  insight?: JourneyQualityInsight | null;
  status: "idle" | "loading" | "success" | "error";
  errorMessage?: string | null;
  selectedSegmentId?: string | null;
  onClearSelection?: () => void;
};

/**
 * Journey-quality summary panel (Phase 6).
 * Prefers a precomputed JourneyQualityInsight; never recalculates scores in MapView.
 */
export function RouteQualitySummary({
  analysis,
  insight = null,
  status,
  errorMessage = null,
  selectedSegmentId = null,
  onClearSelection,
}: RouteQualitySummaryProps) {
  const derivedInsight = useMemo(() => {
    if (insight) {
      return insight;
    }
    return analysis ? summarizeJourneyQuality(analysis) : null;
  }, [analysis, insight]);

  if (status === "idle") {
    return null;
  }

  if (status === "loading") {
    return (
      <div className="border-rs-border/70 bg-rs-bg/50 rounded-lg border px-3 py-2">
        <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
          Road Quality
        </p>
        <p className="text-rs-muted mt-1 text-xs">Analyzing route quality…</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div
        className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2"
        role="status"
      >
        <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
          Road Quality
        </p>
        <p className="mt-1 text-xs text-amber-100">
          {errorMessage ?? "Quality analysis unavailable for this route."}
        </p>
      </div>
    );
  }

  if (!analysis || !derivedInsight) {
    return null;
  }

  const { metrics } = derivedInsight;
  const selectedAssessment = findAssessmentForSegment(analysis, selectedSegmentId);
  const qualifier = scoreQualifier(metrics);
  const showPrimaryScore = metrics.prominence === "primary" || metrics.prominence === "qualified";

  return (
    <div className="border-rs-border/70 bg-rs-bg/50 space-y-2.5 rounded-lg border px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
            Road Quality
          </p>
          {showPrimaryScore ? (
            <p
              className={
                metrics.prominence === "primary"
                  ? "text-rs-fg mt-1 text-sm font-medium"
                  : "text-rs-fg mt-1 text-sm"
              }
            >
              {metrics.score === null ? "—" : `${metrics.score} / 100`}
              <span className="text-rs-muted font-normal"> · {bandLabel(metrics.band)}</span>
            </p>
          ) : (
            <p className="text-rs-fg mt-1 text-sm font-medium">
              {metrics.prominence === "none" ? "Coverage insufficient" : "Limited coverage"}
            </p>
          )}
          {qualifier ? <p className="text-rs-muted mt-1 text-xs">{qualifier}</p> : null}
          <p className="text-rs-muted mt-1 text-xs">
            {formatDistance(metrics.totalLengthMeters)} journey
          </p>
        </div>
        <QualityLegendMini />
      </div>

      <DistributionList metrics={metrics} />

      <div className="grid grid-cols-2 gap-2 text-xs">
        <MetricChip
          label="Poor-road exposure"
          value={`${formatDistance(metrics.poorExposureLengthMeters)} · ${formatPercent(metrics.poorExposurePercent)}`}
        />
        <MetricChip
          label="Less-than-good"
          value={`${formatDistance(metrics.lessThanGoodLengthMeters)} · ${formatPercent(metrics.lessThanGoodPercent)}`}
        />
        <MetricChip
          label="Longest poor section"
          value={
            derivedInsight.worstPoorSection
              ? formatDistance(derivedInsight.worstPoorSection.lengthMeters)
              : "None"
          }
        />
        <MetricChip label="Known coverage" value={formatPercent(metrics.knownCoveragePercent)} />
      </div>

      <p className="text-rs-muted text-[11px] leading-snug">{derivedInsight.explanation}</p>

      {derivedInsight.disclosure ? (
        <p className="text-[11px] leading-snug text-amber-100/90">{derivedInsight.disclosure}</p>
      ) : null}

      {selectedAssessment ? (
        <div className="border-rs-border/60 border-t pt-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-rs-muted text-[10px] font-medium tracking-wide uppercase">
              Selected segment
            </p>
            {onClearSelection ? (
              <button
                type="button"
                className="text-rs-accent text-[11px] underline underline-offset-2"
                onClick={onClearSelection}
              >
                Clear
              </button>
            ) : null}
          </div>
          <p className="text-rs-fg mt-1 text-xs">
            {selectedAssessment.score === null ? "—" : `${selectedAssessment.score} / 100`} ·{" "}
            {bandLabel(selectedAssessment.band)}
          </p>
          <p className="text-rs-muted mt-1 text-[11px]">
            Confidence {(selectedAssessment.confidence * 100).toFixed(0)}% · Observations{" "}
            {selectedAssessment.observationIds.length}
          </p>
          {selectedAssessment.sources.length > 0 ? (
            <p className="text-rs-muted mt-0.5 text-[11px]">
              Sources: {selectedAssessment.sources.map((source) => source.label).join(" · ")}
            </p>
          ) : null}
          <p className="text-rs-muted mt-0.5 text-[11px]">
            Freshness {formatFreshness(selectedAssessment.freshness)}
            {analysis.isPrototype ? " · Prototype" : " · External evidence"}
          </p>
        </div>
      ) : (
        <p className="text-rs-muted text-[11px]">Click a colored segment on the map for details.</p>
      )}
    </div>
  );
}

function DistributionList({ metrics }: { metrics: JourneyQualityInsight["metrics"] }) {
  const rows = [
    { label: "Good", color: "bg-[#3d8f6e]", share: metrics.good },
    { label: "Moderate", color: "bg-[#c9a227]", share: metrics.moderate },
    { label: "Poor", color: "bg-[#c45c4a]", share: metrics.poor },
    { label: "Unknown", color: "bg-[#8a8f98]", share: metrics.unknown },
  ];

  return (
    <ul className="space-y-1" aria-label="Road quality distribution">
      {rows.map((row) => (
        <li key={row.label} className="flex items-center justify-between gap-2 text-xs">
          <span className="text-rs-muted flex items-center gap-1.5">
            <span className={`inline-block h-1.5 w-3 rounded-sm ${row.color}`} />
            {row.label}
          </span>
          <span className="text-rs-fg tabular-nums">
            {formatDistance(row.share.lengthMeters)} · {formatPercent(row.share.percent)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function MetricChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-rs-border/50 bg-rs-bg/40 rounded-md border px-2 py-1.5">
      <p className="text-rs-muted text-[10px] tracking-wide uppercase">{label}</p>
      <p className="text-rs-fg mt-0.5 text-xs font-medium">{value}</p>
    </div>
  );
}

function QualityLegendMini() {
  const items = [
    { label: "Good", className: "bg-[#3d8f6e]" },
    { label: "Mod", className: "bg-[#c9a227]" },
    { label: "Poor", className: "bg-[#c45c4a]" },
    { label: "?", className: "bg-[#8a8f98]" },
  ];
  return (
    <ul className="flex flex-col items-end gap-0.5" aria-label="Quality legend">
      {items.map((item) => (
        <li key={item.label} className="text-rs-muted flex items-center gap-1 text-[10px]">
          <span className={`inline-block h-1.5 w-3 rounded-sm ${item.className}`} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function formatFreshness(iso: string): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
