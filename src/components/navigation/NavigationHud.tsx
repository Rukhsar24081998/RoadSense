"use client";

import { ManeuverIcon } from "@/components/navigation/ManeuverIcon";
import type { ManeuverGuidance } from "@/lib/navigation/maneuverGuidance";
import {
  toSelectedRouteQualityView,
  type SelectedRouteQualityView,
} from "@/lib/navigation/selectedRouteQualityView";
import type { NavigationSessionApi } from "@/lib/navigation/useNavigationSession";
import { QUALITY_BAND_COLORS } from "@/lib/providers/navigation/maplibre/qualityOverlay";
import type { JourneyQualityInsight } from "@/types/journeyQuality";

function formatDistance(meters: number | null): string {
  if (meters == null || !Number.isFinite(meters)) {
    return "—";
  }
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${km >= 10 ? km.toFixed(0) : km.toFixed(1).replace(/\.0$/, "")} km`;
  }
  return `${Math.max(0, Math.round(meters))} m`;
}

function formatAwayFromRoute(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters)) {
    return "Return to the blue route to resume alerts.";
  }
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1).replace(/\.0$/, "")} km from the selected route.`;
  }
  return `${Math.round(meters)} m from the selected route.`;
}

function formatAlertDistance(meters: number): string {
  if (meters < 10) {
    return "now";
  }
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1).replace(/\.0$/, "")} km`;
  }
  const rounded = Math.max(10, Math.round(meters / 10) * 10);
  return `${rounded} m`;
}

function formatAffectedLength(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1).replace(/\.0$/, "")} km affected section`;
  }
  const rounded = Math.max(10, Math.round(meters / 10) * 10);
  return `${rounded} m affected section`;
}

function formatManeuverDistance(
  meters: number | null,
  kind: ManeuverGuidance["distanceKind"],
): string | null {
  if (meters == null || !Number.isFinite(meters)) {
    return null;
  }
  const prefix = kind === "for" ? "for" : "in";
  if (meters < 15) {
    return `${prefix} ${Math.max(0, Math.round(meters))} m`;
  }
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${prefix} ${km >= 10 ? km.toFixed(0) : km.toFixed(1).replace(/\.0$/, "")} km`;
  }
  const rounded = Math.round(meters / 10) * 10;
  return `${prefix} ${Math.max(10, rounded)} m`;
}

/**
 * Bottom chrome is progress / controls only — primary instruction lives on the maneuver card.
 */
function navigationProgressCopy(navigation: NavigationSessionApi): string {
  const remaining = navigation.remainingMeters;
  const distance = formatDistance(remaining);

  if (navigation.maneuver) {
    return `${distance} remaining`;
  }

  const toward = navigation.destinationLabel ? `toward ${navigation.destinationLabel}` : null;
  if (remaining == null) {
    return toward ? `Navigating · ${toward}` : "Navigating";
  }
  return toward ? `${distance} remaining · ${toward}` : `${distance} remaining`;
}

function ManeuverCard({ guidance, muted }: { guidance: ManeuverGuidance; muted?: boolean }) {
  const showDistance = !(
    guidance.phase === "arriving" &&
    (guidance.distanceToManeuverMeters == null || guidance.distanceToManeuverMeters < 15)
  );
  const distanceLine = showDistance
    ? formatManeuverDistance(guidance.distanceToManeuverMeters, guidance.distanceKind)
    : null;

  return (
    <div
      className={
        muted
          ? "border-rs-border/70 bg-rs-panel/90 pointer-events-none flex items-center gap-3 rounded-xl border px-3 py-2.5 opacity-80 shadow-lg backdrop-blur-md"
          : "border-rs-border/80 bg-rs-panel/95 pointer-events-none flex items-center gap-3 rounded-xl border px-3 py-2.5 shadow-lg backdrop-blur-md"
      }
      role="status"
      aria-live="polite"
    >
      <div className="text-rs-accent shrink-0">
        <ManeuverIcon kind={guidance.icon} />
      </div>
      <div className="min-w-0">
        <p className="text-rs-fg text-sm font-semibold tracking-tight uppercase">
          {guidance.primaryText}
        </p>
        {distanceLine ? <p className="text-rs-muted mt-0.5 text-xs">{distanceLine}</p> : null}
        {guidance.secondaryText ? (
          <p className="text-rs-fg/90 mt-0.5 truncate text-xs">{guidance.secondaryText}</p>
        ) : null}
        {guidance.destinationContext ? (
          <p className="text-rs-muted mt-0.5 truncate text-[11px]">{guidance.destinationContext}</p>
        ) : null}
        {guidance.phase === "paused" ? (
          <p className="text-rs-muted mt-0.5 text-[11px]">Maneuver guidance paused · off route</p>
        ) : null}
      </div>
    </div>
  );
}

function SelectedRouteQualityCard({ view }: { view: SelectedRouteQualityView }) {
  return (
    <div
      className="border-rs-border/80 bg-rs-panel/95 pointer-events-auto rounded-xl border px-3 py-2 shadow-lg backdrop-blur-md"
      role="status"
      aria-label={view.title}
    >
      <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">{view.title}</p>
      {view.scoreLine ? (
        <p className="text-rs-fg mt-0.5 text-sm font-semibold tracking-tight">{view.scoreLine}</p>
      ) : (
        <p className="text-rs-fg mt-0.5 text-sm font-semibold tracking-tight">{view.subtitle}</p>
      )}
      {view.scoreLine ? (
        <p className="text-rs-muted mt-0.5 truncate text-[11px]">{view.subtitle}</p>
      ) : null}
      {view.disclosure ? (
        <p className="mt-1.5 text-[10px] leading-snug text-amber-100/85">{view.disclosure}</p>
      ) : null}
      {view.rows.length > 0 ? (
        <details className="group mt-1.5">
          <summary className="text-rs-muted cursor-pointer list-none text-[10px] font-medium tracking-wide uppercase select-none [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="text-rs-muted/80 inline-block transition-transform group-open:rotate-90"
              >
                ▸
              </span>
              Band breakdown
            </span>
          </summary>
          <ul className="mt-1.5 space-y-1">
            {view.rows.map((row) => (
              <li key={row.label} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-rs-muted flex items-center gap-1.5">
                  <span
                    className="inline-block h-1.5 w-3 rounded-sm"
                    style={{ backgroundColor: QUALITY_BAND_COLORS[row.band] }}
                    aria-hidden
                  />
                  {row.label}
                </span>
                <span className="text-rs-fg tabular-nums">{row.distanceLabel}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

type NavigationHudProps = {
  navigation: NavigationSessionApi;
  /** Selected RouteSummary quality — independent of live on/off-route GPS state. */
  selectedRouteInsight?: JourneyQualityInsight | null;
};

/**
 * Map-first navigation chrome: maneuver, selected-route quality, look-ahead alert, End Journey.
 * Selected-route quality and live GPS/off-route state are separate layers.
 */
export function NavigationHud({ navigation, selectedRouteInsight = null }: NavigationHudProps) {
  const alert = navigation.alert;
  const maneuver = navigation.maneuver;
  const isOffRoute = navigation.isOffRoute || navigation.degradedReason === "off_route";
  const showRecenter = isOffRoute || !navigation.followCamera;
  const selectedRouteQuality = toSelectedRouteQualityView(selectedRouteInsight);

  const degradedBanner = ((): { title: string; detail: string; offRoute: boolean } | null => {
    if (navigation.degradedReason === "permission_denied") {
      return {
        title: "Location blocked",
        detail: "Enable location to navigate with road alerts.",
        offRoute: false,
      };
    }
    if (navigation.degradedReason === "unavailable" && !navigation.position) {
      return {
        title: "Waiting for GPS",
        detail: "Looking for a location fix…",
        offRoute: false,
      };
    }
    if (navigation.degradedReason === "poor_accuracy") {
      return {
        title: "Weak GPS",
        detail: "Accuracy is limited — road alerts paused.",
        offRoute: false,
      };
    }
    if (isOffRoute) {
      return {
        title: "Off route — road alerts paused",
        detail: formatAwayFromRoute(navigation.progress?.distanceToRouteMeters),
        offRoute: true,
      };
    }
    if (navigation.degradedReason === "no_route") {
      return {
        title: "No route",
        detail: "No valid route for navigation.",
        offRoute: false,
      };
    }
    // When the maneuver card already shows the first instruction, avoid a second "starting" banner.
    if (navigation.permission === "prompting" && !navigation.position && !maneuver) {
      return {
        title: "Starting navigation",
        detail: "Waiting for location…",
        offRoute: false,
      };
    }
    if (navigation.arrived) {
      return {
        title: "Arrived",
        detail: navigation.destinationLabel
          ? `You have reached ${navigation.destinationLabel}.`
          : "You have arrived.",
        offRoute: false,
      };
    }
    return null;
  })();

  const alertHeadline =
    alert &&
    (alert.distanceAheadMeters < 10
      ? `${alert.band === "poor" ? "Poor" : "Moderate"} road quality — you are on it`
      : `${alert.band === "poor" ? "Poor" : "Moderate"} road quality in ${formatAlertDistance(alert.distanceAheadMeters)}`);

  // Prefer maneuver card over redundant "Arrived" banner when steps provide ARRIVING.
  const showArrivedBanner = Boolean(degradedBanner && navigation.arrived && !maneuver);
  const showDegradedBanner = Boolean(
    degradedBanner && (!navigation.arrived || showArrivedBanner) && !navigation.arrived,
  );

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex max-h-[min(52vh,28rem)] flex-col items-stretch gap-1.5 overflow-y-auto p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:mx-auto sm:max-h-none sm:max-w-sm sm:gap-2 sm:overflow-visible sm:p-4">
      {/* PRIMARY: turn-by-turn */}
      {maneuver && !isOffRoute ? <ManeuverCard guidance={maneuver} /> : null}
      {maneuver && isOffRoute ? <ManeuverCard guidance={maneuver} muted /> : null}

      {/* SECONDARY: look-ahead alert only when active */}
      {alert && !isOffRoute ? (
        <div
          className={
            alert.severity === "primary"
              ? "pointer-events-none rounded-xl border border-red-500/50 bg-red-950/92 px-3 py-2.5 shadow-lg backdrop-blur-md"
              : "pointer-events-none rounded-xl border border-amber-500/40 bg-amber-950/88 px-3 py-2.5 shadow-lg backdrop-blur-md"
          }
          role="status"
          aria-live="polite"
        >
          <p className="text-[10px] font-medium tracking-wide text-white/70 uppercase">
            Road quality ahead
          </p>
          <p
            className={
              alert.severity === "primary"
                ? "mt-0.5 text-sm font-semibold text-red-100"
                : "mt-0.5 text-sm font-medium text-amber-100"
            }
          >
            {alertHeadline}
          </p>
          <p
            className={
              alert.severity === "primary"
                ? "mt-1 text-xs text-red-200/90"
                : "mt-1 text-xs text-amber-200/80"
            }
          >
            {formatAffectedLength(alert.lengthMeters)}
          </p>
        </div>
      ) : null}

      {/* COMPACT: selected-route score; band breakdown collapsed by default */}
      <SelectedRouteQualityCard view={selectedRouteQuality} />

      {showDegradedBanner || showArrivedBanner ? (
        <div
          className={
            degradedBanner!.offRoute
              ? "pointer-events-none rounded-xl border border-amber-500/45 bg-amber-950/90 px-3 py-2.5 shadow-lg backdrop-blur-md"
              : "border-rs-border/80 bg-rs-panel/95 pointer-events-none rounded-xl border px-3 py-2.5 shadow-lg backdrop-blur-md"
          }
          role="status"
          aria-live="polite"
        >
          <p
            className={
              degradedBanner!.offRoute
                ? "text-sm font-semibold text-amber-100"
                : "text-rs-fg text-sm font-medium"
            }
          >
            {degradedBanner!.title}
          </p>
          <p
            className={
              degradedBanner!.offRoute
                ? "mt-1 text-xs text-amber-100/85"
                : "text-rs-muted mt-1 text-xs"
            }
          >
            {degradedBanner!.detail}
          </p>
        </div>
      ) : null}

      <div className="border-rs-border/80 bg-rs-panel/95 pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 shadow-lg backdrop-blur-md">
        <div className="min-w-0">
          <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
            {isOffRoute ? "Selected route" : "Navigation"}
          </p>
          <p className="text-rs-fg mt-0.5 text-[15px] font-semibold tracking-tight sm:text-base">
            {isOffRoute
              ? `${formatDistance(navigation.remainingMeters)} remaining (paused)`
              : navigationProgressCopy(navigation)}
          </p>
          {isOffRoute ? (
            <p className="text-rs-muted mt-0.5 text-[11px]">
              Original route kept · no auto-reroute
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col gap-1.5">
          {showRecenter ? (
            <button
              type="button"
              className="border-rs-border text-rs-fg rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:brightness-110"
              onClick={navigation.recenter}
            >
              Recenter
            </button>
          ) : null}
          <button
            type="button"
            className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-100 transition hover:bg-red-500/25"
            onClick={navigation.endJourney}
          >
            End Journey
          </button>
        </div>
      </div>
    </div>
  );
}
