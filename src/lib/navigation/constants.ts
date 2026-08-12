/**
 * Configurable navigation thresholds (approved design defaults).
 * Do not speed-scale look-ahead in this milestone.
 */
export const NAVIGATION_DEFAULTS = {
  lookaheadMeters: 800,
  minAlertLengthMeters: 80,
  maxSnapMeters: 35,
  /** Widen snap when GPS accuracy is limited. */
  maxSnapMetersDegraded: 55,
  offRouteMeters: 50,
  /** Consecutive off-route fixes before entering OffRoute state. */
  offRouteStreakRequired: 3,
  /** Consecutive on-route fixes before leaving OffRoute. */
  returnToRouteStreakRequired: 2,
  /** Accuracy above this suppresses look-ahead alerts. */
  poorAccuracyMeters: 50,
  /** Accuracy above this widens snap but may still alert if snapped. */
  limitedAccuracyMeters: 20,
  arrivalRadiusMeters: 40,
  followResumeMs: 10_000,
  followZoom: 16,
} as const;

export type NavigationConfig = {
  lookaheadMeters: number;
  minAlertLengthMeters: number;
  maxSnapMeters: number;
  maxSnapMetersDegraded: number;
  offRouteMeters: number;
  offRouteStreakRequired: number;
  returnToRouteStreakRequired: number;
  poorAccuracyMeters: number;
  limitedAccuracyMeters: number;
  arrivalRadiusMeters: number;
  followResumeMs: number;
  followZoom: number;
};

export function resolveNavigationConfig(overrides?: Partial<NavigationConfig>): NavigationConfig {
  return { ...NAVIGATION_DEFAULTS, ...overrides };
}
