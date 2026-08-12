"use client";

import type { RouteComparison } from "@/types/routeComparison";

type TradeoffCalloutProps = {
  comparison: RouteComparison;
};

/**
 * Advisory tradeoff callout — explicit deltas, no fused score.
 */
export function TradeoffCallout({ comparison }: TradeoffCalloutProps) {
  const { recommendation, candidateRouteId } = comparison;

  if (recommendation.status === "unavailable" && !candidateRouteId) {
    return (
      <div className="border-rs-border/70 bg-rs-bg/40 rounded-lg border px-3 py-2">
        <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">RoadSense</p>
        <p className="text-rs-muted mt-1 text-xs leading-snug">{recommendation.summary}</p>
      </div>
    );
  }

  const title =
    recommendation.status === "recommend_alternative"
      ? "Better-road option"
      : recommendation.status === "prefer_fastest"
        ? "Fastest remains reasonable"
        : recommendation.status === "uncertain"
          ? "Uncertain comparison"
          : recommendation.status === "marginal"
            ? "Modest tradeoff"
            : "Route comparison";

  return (
    <div className="border-rs-border/70 bg-rs-bg/40 rounded-lg border px-3 py-2">
      <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
        RoadSense recommendation
      </p>
      <p className="text-rs-fg mt-1 text-sm font-medium">{title}</p>
      <p className="text-rs-muted mt-1 text-xs leading-snug">{recommendation.summary}</p>
      {recommendation.bullets.length > 0 ? (
        <ul className="text-rs-fg mt-2 space-y-0.5 text-xs">
          {recommendation.bullets.map((bullet) => (
            <li key={bullet}>· {bullet}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
