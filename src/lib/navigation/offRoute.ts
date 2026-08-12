import type { NavigationConfig } from "@/lib/navigation/constants";

export type OffRouteStreakState = {
  isOffRoute: boolean;
  offRouteStreak: number;
  onRouteStreak: number;
};

export const INITIAL_OFF_ROUTE_STATE: OffRouteStreakState = {
  isOffRoute: false,
  offRouteStreak: 0,
  onRouteStreak: 0,
};

/**
 * Single-fix distance check against the configured off-route threshold.
 */
export function isFixOffRoute(distanceToRouteMeters: number, offRouteMeters: number): boolean {
  return distanceToRouteMeters > offRouteMeters;
}

/**
 * Update hysteresis streak for off-route enter/exit.
 * Does not auto-reroute — only toggles alert pause state.
 */
export function updateOffRouteState(
  previous: OffRouteStreakState,
  distanceToRouteMeters: number,
  config: Pick<
    NavigationConfig,
    "offRouteMeters" | "offRouteStreakRequired" | "returnToRouteStreakRequired"
  >,
): OffRouteStreakState {
  const fixOff = isFixOffRoute(distanceToRouteMeters, config.offRouteMeters);

  if (!previous.isOffRoute) {
    if (fixOff) {
      const offRouteStreak = previous.offRouteStreak + 1;
      if (offRouteStreak >= config.offRouteStreakRequired) {
        return { isOffRoute: true, offRouteStreak, onRouteStreak: 0 };
      }
      return { isOffRoute: false, offRouteStreak, onRouteStreak: 0 };
    }
    return { isOffRoute: false, offRouteStreak: 0, onRouteStreak: 0 };
  }

  // Already off-route — require consecutive on-route fixes to resume.
  if (!fixOff) {
    const onRouteStreak = previous.onRouteStreak + 1;
    if (onRouteStreak >= config.returnToRouteStreakRequired) {
      return { isOffRoute: false, offRouteStreak: 0, onRouteStreak: 0 };
    }
    return {
      isOffRoute: true,
      offRouteStreak: previous.offRouteStreak,
      onRouteStreak,
    };
  }

  return {
    isOffRoute: true,
    offRouteStreak: previous.offRouteStreak + 1,
    onRouteStreak: 0,
  };
}
