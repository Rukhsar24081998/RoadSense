import type { NavigationStep } from "@/types/route";

/** Simple directional icons derived from OSRM type + modifier. */
export type ManeuverIconKind =
  | "straight"
  | "slight-left"
  | "slight-right"
  | "left"
  | "right"
  | "sharp-left"
  | "sharp-right"
  | "uturn"
  | "roundabout"
  | "arrive"
  | "depart"
  | "unknown";

export type ManeuverGuidancePhase = "maneuver" | "arriving" | "paused";

/** How distance should be phrased on the maneuver card. */
export type ManeuverDistanceKind = "in" | "for";

export type ManeuverGuidance = {
  phase: ManeuverGuidancePhase;
  /** Index into the route's steps for the displayed maneuver. */
  stepIndex: number | null;
  step: NavigationStep | null;
  /** Meters for the distance line; null when not applicable. */
  distanceToManeuverMeters: number | null;
  /** "in 450 m" (until turn) vs "for 2.1 km" (continue straight length). */
  distanceKind: ManeuverDistanceKind;
  icon: ManeuverIconKind;
  /** Primary instruction line, e.g. TURN LEFT / ARRIVING. */
  primaryText: string;
  /** Road / place line under the instruction. */
  secondaryText: string | null;
  /** Optional destination context under the road line (not duplicated in bottom HUD). */
  destinationContext: string | null;
};

export type ResolveManeuverGuidanceInput = {
  steps: NavigationStep[] | undefined;
  /** Progress along the selected route (trusted when off-route). */
  progressMeters: number | null;
  isOffRoute: boolean;
  arrived: boolean;
  destinationLabel: string | null;
  /** False before the first GPS fix — still show first OSRM maneuver when steps exist. */
  hasPosition: boolean;
  /**
   * When off-route, freeze guidance to this step index (captured while last on-route).
   * Prevents advancing maneuvers from live nearest-point while displaced.
   */
  frozenStepIndex?: number | null;
};

/** Meters past a maneuver start before we treat it as passed. */
export const MANEUVER_PASS_EPSILON_METERS = 8;

/**
 * Cumulative route meters at each step's maneuver (start of that step).
 * Step i begins after summing distances of steps 0..i-1.
 */
export function stepStartMeters(steps: NavigationStep[]): number[] {
  const starts: number[] = [];
  let cumulative = 0;
  for (const step of steps) {
    starts.push(cumulative);
    cumulative += Math.max(0, step.distanceMeters);
  }
  return starts;
}

/** OSRM metadata / start steps that should not be shown as the primary instruction. */
export function isNonActionableOsrmStep(step: NavigationStep): boolean {
  const type = step.maneuverType.toLowerCase();
  return type === "depart" || type === "notification";
}

/** Straight / continue-style OSRM steps (real step data — not invented). */
export function isStraightContinueStep(step: NavigationStep): boolean {
  const type = step.maneuverType.toLowerCase();
  const modifier = (step.maneuverModifier ?? "").toLowerCase();

  if (modifier === "straight") {
    return true;
  }
  if (type === "continue" || type === "new name") {
    return !modifier || modifier === "straight";
  }
  return false;
}

export function isActionableManeuverStep(step: NavigationStep): boolean {
  return !isNonActionableOsrmStep(step);
}

/**
 * Index of the step the traveler is currently on (maneuver already taken / depart).
 * Largest i with startMeters[i] <= progressMeters + epsilon.
 */
export function findCurrentStepIndex(
  starts: number[],
  progressMeters: number,
  epsilonMeters = MANEUVER_PASS_EPSILON_METERS,
): number {
  if (starts.length === 0) {
    return -1;
  }
  let current = 0;
  for (let i = 0; i < starts.length; i += 1) {
    if (starts[i]! <= progressMeters + epsilonMeters) {
      current = i;
    } else {
      break;
    }
  }
  return current;
}

/**
 * Next actionable maneuver index (skips depart / notification), or null if none.
 */
export function findNextActionableStepIndex(
  steps: NavigationStep[],
  starts: number[],
  progressMeters: number,
  epsilonMeters = MANEUVER_PASS_EPSILON_METERS,
): number | null {
  if (steps.length === 0) {
    return null;
  }

  const current = findCurrentStepIndex(starts, progressMeters, epsilonMeters);

  for (let i = current + 1; i < steps.length; i += 1) {
    if (isActionableManeuverStep(steps[i]!)) {
      return i;
    }
  }

  // On the final actionable step (typically arrive).
  if (current >= 0 && current < steps.length && isActionableManeuverStep(steps[current]!)) {
    return current;
  }

  return findFirstActionableStepIndex(steps);
}

/**
 * First guidance target after skipping depart/notification — never invents a turn.
 */
export function findFirstActionableStepIndex(steps: NavigationStep[]): number | null {
  if (steps.length === 0) {
    return null;
  }
  const idx = steps.findIndex((s) => isActionableManeuverStep(s));
  return idx >= 0 ? idx : null;
}

export function hasPassedManeuver(params: {
  starts: number[];
  stepIndex: number;
  progressMeters: number;
  epsilonMeters?: number;
}): boolean {
  const {
    starts,
    stepIndex,
    progressMeters,
    epsilonMeters = MANEUVER_PASS_EPSILON_METERS,
  } = params;
  const start = starts[stepIndex];
  if (start == null) {
    return false;
  }
  return progressMeters + epsilonMeters >= start;
}

export function distanceToStepMeters(params: {
  starts: number[];
  stepIndex: number;
  progressMeters: number;
}): number {
  const start = params.starts[params.stepIndex] ?? 0;
  return Math.max(0, start - params.progressMeters);
}

/** Remaining travel distance on a step from current progress (OSRM step.distance based). */
export function remainingDistanceOnStepMeters(params: {
  starts: number[];
  step: NavigationStep;
  stepIndex: number;
  progressMeters: number;
}): number {
  const start = params.starts[params.stepIndex] ?? 0;
  const end = start + Math.max(0, params.step.distanceMeters);
  return Math.max(0, end - params.progressMeters);
}

export function mapManeuverIcon(maneuverType: string, maneuverModifier?: string): ManeuverIconKind {
  const type = maneuverType.toLowerCase();
  const modifier = (maneuverModifier ?? "").toLowerCase();

  if (type === "arrive") {
    return "arrive";
  }
  if (type === "depart") {
    return "depart";
  }
  if (
    type === "roundabout" ||
    type === "rotary" ||
    type === "exit roundabout" ||
    type === "exit rotary" ||
    type === "roundabout turn"
  ) {
    return "roundabout";
  }

  if (modifier === "uturn" || modifier === "u-turn") {
    return "uturn";
  }
  if (modifier === "sharp left") {
    return "sharp-left";
  }
  if (modifier === "sharp right") {
    return "sharp-right";
  }
  if (modifier === "left") {
    return "left";
  }
  if (modifier === "right") {
    return "right";
  }
  if (modifier === "slight left") {
    return "slight-left";
  }
  if (modifier === "slight right") {
    return "slight-right";
  }
  if (modifier === "straight") {
    return "straight";
  }

  if (type === "new name" || type === "continue" || type === "notification") {
    return "straight";
  }

  return "unknown";
}

export function formatManeuverPrimaryText(step: NavigationStep): string {
  const type = step.maneuverType.toLowerCase();
  const modifier = (step.maneuverModifier ?? "").toLowerCase();

  if (type === "arrive") {
    return "ARRIVING";
  }
  if (type === "depart") {
    return "STARTING";
  }

  if (type === "roundabout" || type === "rotary" || type === "roundabout turn") {
    if (step.exit != null) {
      return `EXIT ${step.exit}`;
    }
    return type === "rotary" ? "ENTER ROTARY" : "ENTER ROUNDABOUT";
  }
  if (type === "exit roundabout" || type === "exit rotary") {
    if (step.exit != null) {
      return `EXIT ${step.exit}`;
    }
    return "EXIT ROUNDABOUT";
  }

  if (modifier === "uturn" || modifier === "u-turn") {
    return "U-TURN";
  }
  if (modifier === "sharp left") {
    return "SHARP LEFT";
  }
  if (modifier === "sharp right") {
    return "SHARP RIGHT";
  }
  if (modifier === "left") {
    return "TURN LEFT";
  }
  if (modifier === "right") {
    return "TURN RIGHT";
  }
  if (modifier === "slight left") {
    return "SLIGHT LEFT";
  }
  if (modifier === "slight right") {
    return "SLIGHT RIGHT";
  }
  if (modifier === "straight" || type === "continue" || type === "new name") {
    return "CONTINUE STRAIGHT";
  }

  if (type === "turn") {
    return "TURN";
  }
  if (type === "merge") {
    return "MERGE";
  }
  if (type === "on ramp") {
    return "TAKE RAMP";
  }
  if (type === "off ramp") {
    return "EXIT RAMP";
  }
  if (type === "fork") {
    return "KEEP AT FORK";
  }
  if (type === "end of road") {
    return "END OF ROAD";
  }

  if (modifier) {
    return modifier.toUpperCase();
  }
  return type.replace(/_/g, " ").toUpperCase();
}

export function formatManeuverSecondaryText(
  step: NavigationStep,
  destinationLabel: string | null,
): string | null {
  const type = step.maneuverType.toLowerCase();
  if (type === "arrive") {
    return destinationLabel?.trim() || step.roadName || step.name || null;
  }
  if (step.rotaryName) {
    return step.rotaryName;
  }
  const road = step.roadName?.trim() || step.name?.trim();
  return road || null;
}

function destinationContextFor(
  phase: ManeuverGuidancePhase,
  destinationLabel: string | null,
): string | null {
  if (phase === "arriving" || !destinationLabel?.trim()) {
    return null;
  }
  return `toward ${destinationLabel.trim()}`;
}

function guidanceForStep(params: {
  step: NavigationStep;
  stepIndex: number;
  distanceToManeuverMeters: number;
  distanceKind: ManeuverDistanceKind;
  phase: ManeuverGuidancePhase;
  destinationLabel: string | null;
  primaryOverride?: string;
  secondaryOverride?: string | null;
  iconOverride?: ManeuverIconKind;
}): ManeuverGuidance {
  const { step, stepIndex, distanceToManeuverMeters, distanceKind, phase, destinationLabel } =
    params;
  return {
    phase,
    stepIndex,
    step,
    distanceToManeuverMeters,
    distanceKind,
    icon: params.iconOverride ?? mapManeuverIcon(step.maneuverType, step.maneuverModifier),
    primaryText: params.primaryOverride ?? formatManeuverPrimaryText(step),
    secondaryText:
      params.secondaryOverride !== undefined
        ? params.secondaryOverride
        : formatManeuverSecondaryText(step, destinationLabel),
    destinationContext: destinationContextFor(phase, destinationLabel),
  };
}

/**
 * Pure guidance resolver from OSRM steps + route progress.
 * Does not invent maneuvers. Off-route freezes advancement when frozenStepIndex is set.
 * Immediately surfaces the first actionable OSRM step (no artificial starting-distance gate).
 */
export function resolveManeuverGuidance(
  input: ResolveManeuverGuidanceInput,
): ManeuverGuidance | null {
  const {
    steps,
    progressMeters,
    isOffRoute,
    arrived,
    destinationLabel,
    frozenStepIndex = null,
  } = input;

  if (!steps || steps.length === 0) {
    if (arrived) {
      return {
        phase: "arriving",
        stepIndex: null,
        step: null,
        distanceToManeuverMeters: 0,
        distanceKind: "in",
        icon: "arrive",
        primaryText: "ARRIVING",
        secondaryText: destinationLabel,
        destinationContext: null,
      };
    }
    // No OSRM steps — never invent a maneuver card.
    return null;
  }

  const starts = stepStartMeters(steps);

  if (arrived) {
    const arriveIndex = steps.findIndex((s) => s.maneuverType.toLowerCase() === "arrive");
    const idx = arriveIndex >= 0 ? arriveIndex : steps.length - 1;
    const step = steps[idx]!;
    return guidanceForStep({
      step,
      stepIndex: idx,
      distanceToManeuverMeters: 0,
      distanceKind: "in",
      phase: "arriving",
      destinationLabel,
      primaryOverride: "ARRIVING",
      iconOverride: "arrive",
    });
  }

  const progress = progressMeters != null && Number.isFinite(progressMeters) ? progressMeters : 0;

  let nextIndex: number | null;
  if (
    isOffRoute &&
    frozenStepIndex != null &&
    frozenStepIndex >= 0 &&
    frozenStepIndex < steps.length
  ) {
    nextIndex = frozenStepIndex;
  } else {
    nextIndex = findNextActionableStepIndex(steps, starts, progress);
    if (nextIndex == null) {
      nextIndex = findFirstActionableStepIndex(steps);
    }
  }

  if (nextIndex == null) {
    return null;
  }

  // Never present depart/notification as the primary card — advance to actionable if frozen on one.
  if (isNonActionableOsrmStep(steps[nextIndex]!)) {
    const fallback = findFirstActionableStepIndex(steps);
    if (fallback == null) {
      return null;
    }
    nextIndex = fallback;
  }

  const step = steps[nextIndex]!;
  const phase: ManeuverGuidancePhase = isOffRoute
    ? "paused"
    : step.maneuverType.toLowerCase() === "arrive"
      ? "arriving"
      : "maneuver";

  if (isStraightContinueStep(step)) {
    const alongMeters = remainingDistanceOnStepMeters({
      starts,
      step,
      stepIndex: nextIndex,
      progressMeters: progress,
    });
    return guidanceForStep({
      step,
      stepIndex: nextIndex,
      distanceToManeuverMeters: alongMeters,
      distanceKind: "for",
      phase,
      destinationLabel,
      primaryOverride: "CONTINUE STRAIGHT",
      iconOverride: "straight",
    });
  }

  // Long initial straight: only depart then arrive (or arrive far ahead) — use OSRM travel length.
  if (step.maneuverType.toLowerCase() === "arrive") {
    const distanceToArrive = distanceToStepMeters({
      starts,
      stepIndex: nextIndex,
      progressMeters: progress,
    });
    if (distanceToArrive > MANEUVER_PASS_EPSILON_METERS) {
      const current = findCurrentStepIndex(starts, progress);
      const currentStep = current >= 0 ? steps[current]! : null;
      const alongMeters =
        currentStep != null
          ? remainingDistanceOnStepMeters({
              starts,
              step: currentStep,
              stepIndex: current,
              progressMeters: progress,
            })
          : distanceToArrive;
      return {
        phase: isOffRoute ? "paused" : "maneuver",
        stepIndex: current >= 0 ? current : nextIndex,
        step: currentStep ?? step,
        distanceToManeuverMeters: alongMeters,
        distanceKind: "for",
        icon: "straight",
        primaryText: "CONTINUE STRAIGHT",
        secondaryText: currentStep
          ? formatManeuverSecondaryText(currentStep, destinationLabel)
          : null,
        destinationContext: destinationContextFor(
          isOffRoute ? "paused" : "maneuver",
          destinationLabel,
        ),
      };
    }
  }

  const distance = distanceToStepMeters({
    starts,
    stepIndex: nextIndex,
    progressMeters: progress,
  });

  return guidanceForStep({
    step,
    stepIndex: nextIndex,
    distanceToManeuverMeters: distance,
    distanceKind: "in",
    phase,
    destinationLabel,
  });
}
