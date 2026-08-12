import type { NavigationConfig } from "@/lib/navigation/constants";
import { AlertMemory } from "@/lib/navigation/alertMemory";
import { findLookAheadAlert } from "@/lib/navigation/lookAhead";
import {
  INITIAL_OFF_ROUTE_STATE,
  updateOffRouteState,
  type OffRouteStreakState,
} from "@/lib/navigation/offRoute";
import {
  computeRouteProgress,
  type ComputeRouteProgressInput,
} from "@/lib/navigation/routeProgress";
import type {
  LookAheadSection,
  NavigationAlert,
  NavigationDegradedReason,
  NavigationPosition,
  RouteProgress,
} from "@/lib/navigation/types";
import type { CumulativeRoute } from "@/lib/quality/geoDistance";
import type { RoadSegment } from "@/types/roadQuality";
import type { RouteSummary } from "@/types/route";

export type NavigationTickInput = {
  route: RouteSummary;
  ladder: CumulativeRoute;
  segments: RoadSegment[];
  sections: LookAheadSection[];
  position: NavigationPosition;
  config: NavigationConfig;
  alertMemory: AlertMemory;
  offRouteState: OffRouteStreakState;
};

export type NavigationTickResult = {
  progress: RouteProgress;
  alert: NavigationAlert | null;
  isOffRoute: boolean;
  /** True when this fix is beyond the off-route distance threshold (may precede streak). */
  isDisplacedFromRoute: boolean;
  offRouteState: OffRouteStreakState;
  degradedReason: NavigationDegradedReason;
  arrived: boolean;
  /** True when location confidence is too poor to trust look-ahead. */
  locationUnreliable: boolean;
};

function snapLimitMeters(accuracyMeters: number | null, config: NavigationConfig): number {
  if (accuracyMeters != null && accuracyMeters > config.limitedAccuracyMeters) {
    return config.maxSnapMetersDegraded;
  }
  return config.maxSnapMeters;
}

/**
 * Pure-ish navigation evaluation for one GPS fix.
 * Mutates AlertMemory / expects caller to persist offRouteState.
 */
export function evaluateNavigationTick(input: NavigationTickInput): NavigationTickResult {
  const { route, ladder, segments, sections, position, config, alertMemory, offRouteState } = input;

  const progressInput: ComputeRouteProgressInput = {
    route,
    ladder,
    position: position.coordinates,
    segments,
  };
  const progress = computeRouteProgress(progressInput);

  const accuracy = position.accuracyMeters;
  const poorAccuracy = accuracy != null && accuracy > config.poorAccuracyMeters;
  const beyondSnap = progress.distanceToRouteMeters > snapLimitMeters(accuracy, config);
  const isDisplacedFromRoute = progress.distanceToRouteMeters > config.offRouteMeters;

  const nextOff = updateOffRouteState(offRouteState, progress.distanceToRouteMeters, config);
  // Pause alerts on a single far snap; enter full OffRoute UI after consecutive streak.
  const suppressForDistance = beyondSnap || nextOff.isOffRoute;

  const locationUnreliable = poorAccuracy;
  const arrived = !isDisplacedFromRoute && progress.remainingMeters <= config.arrivalRadiusMeters;

  let degradedReason: NavigationDegradedReason = null;
  if (nextOff.isOffRoute || isDisplacedFromRoute) {
    // Present off-route as soon as displacement is clear; streak still gates auto-recovery.
    degradedReason = "off_route";
  } else if (poorAccuracy) {
    degradedReason = "poor_accuracy";
  }

  const suppressAlerts = suppressForDistance || locationUnreliable || arrived;

  const candidate = findLookAheadAlert({
    progressMeters: progress.progressMeters,
    sections,
    clearedKeys: alertMemory.getClearedKeys(),
    config,
    suppressAlerts,
  });

  const alert = alertMemory.apply(progress.progressMeters, candidate);

  return {
    progress,
    alert: suppressAlerts ? null : alert,
    isOffRoute: nextOff.isOffRoute || isDisplacedFromRoute,
    isDisplacedFromRoute,
    offRouteState: nextOff,
    degradedReason,
    arrived,
    locationUnreliable,
  };
}

export function createInitialOffRouteState(): OffRouteStreakState {
  return { ...INITIAL_OFF_ROUTE_STATE };
}
