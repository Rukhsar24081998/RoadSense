"use client";

import { RouteComparePanel } from "@/components/compare/RouteComparePanel";
import { RouteQualitySummary } from "@/components/quality/RouteQualitySummary";
import { PlaceSearchPanel } from "@/components/search/PlaceSearchPanel";
import { SensorReplayPanel } from "@/components/sensors/SensorReplayPanel";
import { useCurrentLocationOrigin } from "@/lib/location/useCurrentLocationOrigin";
import { useRoutePlanner } from "@/lib/routing/useRoutePlanner";
import { useRoutesQuality } from "@/lib/routing/useRoutesQuality";
import type { RouteComparison } from "@/types/routeComparison";

type TripPlannerPanelProps = {
  planner: ReturnType<typeof useRoutePlanner>;
  quality: ReturnType<typeof useRoutesQuality>;
  /** Show Start Journey when a route is ready and not already navigating. */
  canStartJourney?: boolean;
  onStartJourney?: () => void;
  /** When true, collapse to a compact strip (Navigation Mode). */
  minimized?: boolean;
};

export function TripPlannerPanel({
  planner,
  quality,
  canStartJourney = false,
  onStartJourney,
  minimized = false,
}: TripPlannerPanelProps) {
  const {
    origin,
    destination,
    options,
    selectedRouteId,
    route,
    status,
    errorMessage,
    setOrigin,
    setDestination,
    requestRoute,
    selectRoute,
    canRequestRoute,
  } = planner;

  const currentLocation = useCurrentLocationOrigin({
    onOrigin: (place) => {
      setOrigin(place);
    },
  });

  const comparison: RouteComparison | null = quality.comparison;

  if (minimized) {
    return (
      <div className="border-rs-border/80 bg-rs-panel/90 pointer-events-auto w-fit max-w-full rounded-xl border px-3 py-2 shadow-lg backdrop-blur-md">
        <p className="text-rs-muted text-[11px] leading-snug">
          {origin?.label ?? "Origin"} → {destination?.label ?? "Destination"}
        </p>
      </div>
    );
  }

  const showStartJourney =
    status === "success" && Boolean(canStartJourney) && typeof onStartJourney === "function";

  return (
    <div className="pointer-events-auto flex min-h-0 w-full max-w-sm flex-col gap-2">
      <div className="border-rs-border/80 bg-rs-panel/95 min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl border p-3 shadow-lg backdrop-blur-md">
        <div className="space-y-2">
          <p className="text-rs-fg text-sm font-semibold tracking-tight">Where are you?</p>
          <button
            type="button"
            className="border-rs-border text-rs-fg w-full rounded-lg border bg-white/5 px-3 py-2.5 text-sm font-medium transition hover:brightness-110 disabled:opacity-60"
            disabled={currentLocation.status === "loading"}
            onClick={() => {
              void currentLocation.useCurrentLocation();
            }}
          >
            {currentLocation.status === "loading"
              ? "Finding your location…"
              : "Use my current location"}
          </button>
          {currentLocation.errorMessage ? (
            <p className="text-xs text-red-300" role="alert">
              {currentLocation.errorMessage}
            </p>
          ) : null}
          <PlaceSearchPanel
            id="origin-search"
            title="Or search starting point"
            placeholder="Search starting point…"
            selectedPlace={origin}
            onSelect={setOrigin}
            onClear={() => setOrigin(null)}
            idleHint="Optional — or use your current location above."
          />
        </div>

        <div className="space-y-2">
          <p className="text-rs-fg text-sm font-semibold tracking-tight">
            Where do you want to go?
          </p>
          <PlaceSearchPanel
            id="destination-search"
            title="Destination"
            placeholder="Mall, hospital, airport, address…"
            selectedPlace={destination}
            onSelect={setDestination}
            onClear={() => setDestination(null)}
            idleHint="Search a place, landmark, or address, then pick a result."
          />
        </div>

        <button
          type="button"
          className="bg-rs-accent w-full rounded-lg px-3 py-2.5 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-60"
          disabled={!canRequestRoute}
          onClick={() => {
            void requestRoute();
          }}
        >
          {status === "loading" ? "Getting route…" : "Get Route"}
        </button>

        {status === "error" && errorMessage ? (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2" role="alert">
            <p className="text-xs text-red-200">{errorMessage}</p>
            <button
              type="button"
              className="text-rs-accent mt-2 text-xs underline underline-offset-2"
              disabled={!canRequestRoute}
              onClick={() => {
                void requestRoute();
              }}
            >
              Retry
            </button>
          </div>
        ) : null}

        {status === "success" && options.length > 0 ? (
          <RouteComparePanel
            options={options}
            selectedRouteId={selectedRouteId}
            comparison={comparison}
            onSelectRoute={selectRoute}
          />
        ) : null}

        {status === "success" && selectedRouteId ? (
          <RouteQualitySummary
            analysis={quality.analysis}
            insight={quality.insight}
            status={quality.status}
            errorMessage={quality.errorMessage}
            selectedSegmentId={quality.selectedSegmentId}
            onClearSelection={() => quality.setSelectedSegmentId(null)}
          />
        ) : null}

        {status === "success" ? (
          <details className="border-rs-border/40 group mt-1 rounded-lg border border-dashed bg-transparent opacity-70 open:opacity-100">
            <summary className="text-rs-muted/80 cursor-pointer list-none px-2 py-1.5 text-[10px] tracking-wide uppercase select-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform group-open:rotate-90"
                >
                  ▸
                </span>
                Developer tools · Sensor Replay
              </span>
            </summary>
            <div className="border-rs-border/40 border-t border-dashed px-1 pt-1 pb-1">
              <SensorReplayPanel route={route} />
            </div>
          </details>
        ) : null}
      </div>

      {showStartJourney ? (
        <button
          type="button"
          className="bg-rs-accent w-full shrink-0 rounded-xl px-3 py-3 text-sm font-semibold text-white shadow-lg transition hover:brightness-110"
          onClick={onStartJourney}
        >
          Start Journey
        </button>
      ) : null}
    </div>
  );
}
