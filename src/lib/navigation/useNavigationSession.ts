import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AlertMemory } from "@/lib/navigation/alertMemory";
import { resolveNavigationConfig, type NavigationConfig } from "@/lib/navigation/constants";
import {
  createInitialOffRouteState,
  evaluateNavigationTick,
} from "@/lib/navigation/evaluateNavigationTick";
import { resolveManeuverGuidance, type ManeuverGuidance } from "@/lib/navigation/maneuverGuidance";
import { buildRouteLadder } from "@/lib/navigation/routeProgress";
import type {
  GeolocationPermissionState,
  NavigationAlert,
  NavigationDegradedReason,
  NavigationMode,
  NavigationPosition,
  RouteProgress,
} from "@/lib/navigation/types";
import {
  createBrowserGeolocationProvider,
  type GeolocationProvider,
} from "@/lib/providers/geolocation";
import type { CumulativeRoute } from "@/lib/quality/geoDistance";
import type { JourneyQualityInsight } from "@/types/journeyQuality";
import type { RoadSegment } from "@/types/roadQuality";
import type { RouteSummary } from "@/types/route";

export type UseNavigationSessionArgs = {
  route: RouteSummary | null;
  segments: RoadSegment[];
  insight: JourneyQualityInsight | null;
  geolocation?: GeolocationProvider;
  config?: Partial<NavigationConfig>;
};

export type NavigationSessionApi = {
  mode: NavigationMode;
  canStart: boolean;
  position: NavigationPosition | null;
  progress: RouteProgress | null;
  /**
   * Last trusted on-route progress for presentation.
   * When off-route, live nearest-point progress is not treated as travel progress.
   */
  trustedProgress: RouteProgress | null;
  alert: NavigationAlert | null;
  /** Turn-by-turn guidance from OSRM steps on the selected route (null if unavailable). */
  maneuver: ManeuverGuidance | null;
  isOffRoute: boolean;
  degradedReason: NavigationDegradedReason;
  permission: GeolocationPermissionState;
  remainingMeters: number | null;
  /** Selected route total distance (always available while navigating). */
  routeDistanceMeters: number | null;
  destinationLabel: string | null;
  arrived: boolean;
  followCamera: boolean;
  /**
   * Increments when the user taps Recenter — MapView may one-shot focus live GPS
   * even while off-route (without rewriting the planned route).
   */
  recenterNonce: number;
  startJourney: () => void;
  endJourney: () => void;
  recenter: () => void;
  notifyUserMapInteract: () => void;
};

/**
 * Navigation Mode session: geolocation → progress → look-ahead → alerts.
 * Planning mode is the default; Start Journey enters navigating.
 */
export function useNavigationSession({
  route,
  segments,
  insight,
  geolocation,
  config: configOverrides,
}: UseNavigationSessionArgs): NavigationSessionApi {
  const provider = useMemo(() => geolocation ?? createBrowserGeolocationProvider(), [geolocation]);
  const config = useMemo(() => resolveNavigationConfig(configOverrides), [configOverrides]);

  const [mode, setMode] = useState<NavigationMode>("planning");
  const [position, setPosition] = useState<NavigationPosition | null>(null);
  const [progress, setProgress] = useState<RouteProgress | null>(null);
  const [trustedProgress, setTrustedProgress] = useState<RouteProgress | null>(null);
  const [alert, setAlert] = useState<NavigationAlert | null>(null);
  const [isOffRoute, setIsOffRoute] = useState(false);
  const [degradedReason, setDegradedReason] = useState<NavigationDegradedReason>(null);
  const [permission, setPermission] = useState<GeolocationPermissionState>("unknown");
  const [arrived, setArrived] = useState(false);
  const [followCamera, setFollowCamera] = useState(true);
  const [recenterNonce, setRecenterNonce] = useState(0);
  /** Last on-route guidance step — frozen while off-route so GPS displacement cannot advance turns. */
  const [frozenManeuverStepIndex, setFrozenManeuverStepIndex] = useState<number | null>(null);

  const alertMemoryRef = useRef(new AlertMemory());
  const offRouteRef = useRef(createInitialOffRouteState());
  const ladderRef = useRef<CumulativeRoute | null>(null);
  const stopWatchRef = useRef<(() => void) | null>(null);
  const followResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRouteRef = useRef<RouteSummary | null>(null);
  const wasOffRouteRef = useRef(false);
  const trustedProgressRef = useRef<RouteProgress | null>(null);
  const liveRef = useRef({ segments, insight, config });

  useEffect(() => {
    liveRef.current = { segments, insight, config };
  }, [segments, insight, config]);

  const canStart = Boolean(route && route.geometry.length >= 2 && mode === "planning");

  const clearFollowResumeTimer = useCallback(() => {
    if (followResumeTimerRef.current) {
      clearTimeout(followResumeTimerRef.current);
      followResumeTimerRef.current = null;
    }
  }, []);

  const resetNavigationState = useCallback(() => {
    alertMemoryRef.current.clear();
    offRouteRef.current = createInitialOffRouteState();
    ladderRef.current = null;
    activeRouteRef.current = null;
    setPosition(null);
    setProgress(null);
    setTrustedProgress(null);
    trustedProgressRef.current = null;
    setAlert(null);
    setIsOffRoute(false);
    setDegradedReason(null);
    setArrived(false);
    setFollowCamera(true);
    setRecenterNonce(0);
    setFrozenManeuverStepIndex(null);
    wasOffRouteRef.current = false;
    clearFollowResumeTimer();
  }, [clearFollowResumeTimer]);

  const endJourney = useCallback(() => {
    stopWatchRef.current?.();
    stopWatchRef.current = null;
    setMode("planning");
    setPermission("unknown");
    resetNavigationState();
  }, [resetNavigationState]);

  const startJourney = useCallback(() => {
    if (!route || route.geometry.length < 2) {
      setDegradedReason("no_route");
      return;
    }

    const ladder = buildRouteLadder(route);
    if (!ladder) {
      setDegradedReason("no_route");
      return;
    }

    stopWatchRef.current?.();
    resetNavigationState();
    ladderRef.current = ladder;
    activeRouteRef.current = route;
    setMode("navigating");
    setPermission("prompting");
    setFollowCamera(true);

    if (!provider.isSupported()) {
      setPermission("unavailable");
      setDegradedReason("unavailable");
      return;
    }

    stopWatchRef.current = provider.watch(
      {
        onFix: (fix) => {
          setPermission("granted");
          const nextPosition: NavigationPosition = {
            coordinates: fix.coordinates,
            accuracyMeters: fix.accuracyMeters,
            timestampMs: fix.timestampMs,
          };
          setPosition(nextPosition);

          const activeRoute = activeRouteRef.current;
          const activeLadder = ladderRef.current;
          if (!activeRoute || !activeLadder) {
            return;
          }

          const live = liveRef.current;
          const tick = evaluateNavigationTick({
            route: activeRoute,
            ladder: activeLadder,
            segments: live.segments,
            sections: live.insight?.sections ?? [],
            position: nextPosition,
            config: live.config,
            alertMemory: alertMemoryRef.current,
            offRouteState: offRouteRef.current,
          });

          offRouteRef.current = tick.offRouteState;
          setProgress(tick.progress);
          setAlert(tick.alert);
          setIsOffRoute(tick.isOffRoute);
          setDegradedReason(tick.degradedReason);
          setArrived(tick.arrived);

          // Planned route identity stays fixed. Live GPS only drives the puck —
          // never auto-follow the camera when the device is far from the route.
          if (tick.isOffRoute) {
            if (!wasOffRouteRef.current) {
              // Freeze the last on-route maneuver target; do not advance from displaced GPS.
              const freeze = resolveManeuverGuidance({
                steps: activeRoute.steps,
                progressMeters:
                  trustedProgressRef.current?.progressMeters ?? tick.progress.progressMeters,
                isOffRoute: false,
                arrived: tick.arrived,
                destinationLabel: activeRoute.destination.label,
                hasPosition: true,
              });
              setFrozenManeuverStepIndex(freeze?.stepIndex ?? null);
              setFollowCamera(false);
              clearFollowResumeTimer();
            }
            wasOffRouteRef.current = true;
          } else if (wasOffRouteRef.current) {
            wasOffRouteRef.current = false;
            setFollowCamera(true);
            setFrozenManeuverStepIndex(null);
          }

          // Only advance presentation progress while confidently snapped on-route.
          if (!tick.isOffRoute && !tick.locationUnreliable && !tick.isDisplacedFromRoute) {
            setTrustedProgress(tick.progress);
            trustedProgressRef.current = tick.progress;
            const liveManeuver = resolveManeuverGuidance({
              steps: activeRoute.steps,
              progressMeters: tick.progress.progressMeters,
              isOffRoute: false,
              arrived: tick.arrived,
              destinationLabel: activeRoute.destination.label,
              hasPosition: true,
            });
            if (liveManeuver?.stepIndex != null) {
              setFrozenManeuverStepIndex(liveManeuver.stepIndex);
            }
          }
        },
        onError: (error) => {
          if (error.kind === "permission_denied") {
            setPermission("denied");
            setDegradedReason("permission_denied");
            setAlert(null);
            return;
          }
          if (error.kind === "unsupported") {
            setPermission("unavailable");
            setDegradedReason("unavailable");
            setAlert(null);
            return;
          }
          setDegradedReason("unavailable");
          setAlert(null);
        },
      },
      { enableHighAccuracy: true },
    );
  }, [route, provider, resetNavigationState, clearFollowResumeTimer]);

  useEffect(() => {
    if (mode !== "navigating" || route) {
      return;
    }
    const timer = window.setTimeout(() => {
      endJourney();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [mode, route, endJourney]);

  useEffect(() => {
    return () => {
      stopWatchRef.current?.();
      clearFollowResumeTimer();
    };
  }, [clearFollowResumeTimer]);

  const recenter = useCallback(() => {
    // Off-route Recenter must not enable live-GPS follow — MapView refits the planned route.
    if (wasOffRouteRef.current) {
      setFollowCamera(false);
    } else {
      setFollowCamera(true);
    }
    setRecenterNonce((value) => value + 1);
    clearFollowResumeTimer();
  }, [clearFollowResumeTimer]);

  const notifyUserMapInteract = useCallback(() => {
    setFollowCamera(false);
    clearFollowResumeTimer();
    // Auto-resume follow only while on-route; off-route must keep the planned route in view.
    if (wasOffRouteRef.current) {
      return;
    }
    followResumeTimerRef.current = setTimeout(() => {
      if (!wasOffRouteRef.current) {
        setFollowCamera(true);
      }
      followResumeTimerRef.current = null;
    }, config.followResumeMs);
  }, [clearFollowResumeTimer, config.followResumeMs]);

  const remainingMeters = !isOffRoute
    ? (progress?.remainingMeters ?? (mode === "navigating" && route ? route.distanceMeters : null))
    : (trustedProgress?.remainingMeters ??
      (mode === "navigating" && route ? route.distanceMeters : null));

  const destinationLabel = mode === "navigating" && route ? route.destination.label : null;

  const maneuverProgressMeters = isOffRoute
    ? (trustedProgress?.progressMeters ?? null)
    : (progress?.progressMeters ?? trustedProgress?.progressMeters ?? null);

  const maneuver = useMemo((): ManeuverGuidance | null => {
    if (mode !== "navigating" || !route) {
      return null;
    }
    return resolveManeuverGuidance({
      steps: route.steps,
      progressMeters: maneuverProgressMeters,
      isOffRoute,
      arrived,
      destinationLabel,
      hasPosition: Boolean(position),
      frozenStepIndex: isOffRoute ? frozenManeuverStepIndex : null,
    });
  }, [
    mode,
    route,
    maneuverProgressMeters,
    isOffRoute,
    arrived,
    destinationLabel,
    position,
    frozenManeuverStepIndex,
  ]);

  return {
    mode,
    canStart,
    position,
    progress,
    trustedProgress,
    alert,
    maneuver,
    isOffRoute,
    degradedReason,
    permission,
    remainingMeters,
    routeDistanceMeters: mode === "navigating" && route ? route.distanceMeters : null,
    destinationLabel,
    arrived,
    followCamera,
    recenterNonce,
    startJourney,
    endJourney,
    recenter,
    notifyUserMapInteract,
  };
}
