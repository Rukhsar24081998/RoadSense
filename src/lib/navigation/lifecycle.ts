/**
 * Pure helpers for navigation start/end lifecycle assertions in tests.
 */
export type NavigationLifecyclePhase = "planning" | "navigating" | "ended";

export type NavigationLifecycleState = {
  phase: NavigationLifecyclePhase;
  watching: boolean;
  hasPuck: boolean;
  alertsCleared: boolean;
  routePreserved: boolean;
};

export function createPlanningLifecycle(): NavigationLifecycleState {
  return {
    phase: "planning",
    watching: false,
    hasPuck: false,
    alertsCleared: true,
    routePreserved: true,
  };
}

export function startNavigationLifecycle(
  previous: NavigationLifecycleState,
  hasValidRoute: boolean,
): NavigationLifecycleState {
  if (!hasValidRoute) {
    return { ...previous, phase: "planning", watching: false, hasPuck: false };
  }
  return {
    phase: "navigating",
    watching: true,
    hasPuck: true,
    alertsCleared: true,
    routePreserved: true,
  };
}

export function endNavigationLifecycle(
  previous: NavigationLifecycleState,
): NavigationLifecycleState {
  return {
    phase: "ended",
    watching: false,
    hasPuck: false,
    alertsCleared: true,
    routePreserved: previous.routePreserved,
  };
}

/** After End Journey, UI returns to planning with route still available. */
export function toPlanningAfterEnd(state: NavigationLifecycleState): NavigationLifecycleState {
  return {
    ...state,
    phase: "planning",
    watching: false,
    hasPuck: false,
    alertsCleared: true,
  };
}
