"use client";

import { TradeoffCallout } from "@/components/compare/TradeoffCallout";
import { formatDistanceMeters, formatDurationSeconds } from "@/lib/routing/formatRouteMetrics";
import type { RouteComparison, RouteComparisonSide, RouteOption } from "@/types/routeComparison";

type RouteComparePanelProps = {
  options: RouteOption[];
  selectedRouteId: string | null;
  comparison: RouteComparison | null;
  onSelectRoute: (routeId: string) => void;
};

/**
 * Compact Fastest vs Better roads comparison cards.
 */
export function RouteComparePanel({
  options,
  selectedRouteId,
  comparison,
  onSelectRoute,
}: RouteComparePanelProps) {
  if (options.length === 0) {
    return null;
  }

  if (options.length === 1) {
    return comparison ? <TradeoffCallout comparison={comparison} /> : null;
  }

  const fastest = comparison?.baseline ?? sideFromOption(options.find((o) => o.role === "fastest"));
  const better =
    comparison?.candidate ??
    sideFromOption(options.find((o) => o.role === "alternative") ?? options[1]);

  if (!fastest || !better) {
    return null;
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <RouteOptionCard
          title="Fastest"
          side={fastest}
          selected={selectedRouteId === fastest.routeId}
          onSelect={() => onSelectRoute(fastest.routeId)}
        />
        <RouteOptionCard
          title="Better roads"
          side={better}
          selected={selectedRouteId === better.routeId}
          onSelect={() => onSelectRoute(better.routeId)}
        />
      </div>
      {comparison ? <TradeoffCallout comparison={comparison} /> : null}
    </div>
  );
}

function RouteOptionCard(props: {
  title: string;
  side: RouteComparisonSide;
  selected: boolean;
  onSelect: () => void;
}) {
  const { title, side, selected, onSelect } = props;
  const scoreLabel = side.qualityScore === null ? "—" : `${Math.round(side.qualityScore)}/100`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`rounded-lg border px-2.5 py-2 text-left transition ${
        selected
          ? "border-rs-accent bg-rs-accent/15 ring-rs-accent/40 ring-1"
          : "border-rs-border/70 bg-rs-bg/40 hover:border-rs-muted/60"
      }`}
    >
      <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">{title}</p>
      <p className="text-rs-fg mt-1 text-sm font-medium">
        {formatDurationSeconds(side.durationSeconds)}
      </p>
      <p className="text-rs-muted text-xs">{formatDistanceMeters(side.distanceMeters)}</p>
      <p className="text-rs-fg mt-2 text-xs">
        Quality <span className="font-medium">{scoreLabel}</span>
      </p>
      <p className="text-rs-muted text-[11px]">
        Poor roads {formatDistanceMeters(side.poorRoadMeters)}
      </p>
      <p className="text-rs-muted text-[11px]">Known {Math.round(side.knownCoveragePercent)}%</p>
      <p className="text-rs-accent mt-2 text-[10px] font-medium">
        {selected ? "Selected" : "Select"}
      </p>
    </button>
  );
}

function sideFromOption(option: RouteOption | undefined): RouteComparisonSide | null {
  if (!option) {
    return null;
  }
  return {
    routeId: option.id,
    role: option.role,
    durationSeconds: option.summary.durationSeconds,
    distanceMeters: option.summary.distanceMeters,
    qualityScore: null,
    poorRoadMeters: 0,
    poorRoadPercent: 0,
    knownCoveragePercent: 0,
    prominence: "none",
    isPrototype: true,
  };
}
