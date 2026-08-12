import { describe, expect, it } from "vitest";

import {
  distanceToStepMeters,
  findCurrentStepIndex,
  findFirstActionableStepIndex,
  findNextActionableStepIndex,
  formatManeuverPrimaryText,
  hasPassedManeuver,
  isNonActionableOsrmStep,
  isStraightContinueStep,
  mapManeuverIcon,
  resolveManeuverGuidance,
  stepStartMeters,
} from "@/lib/navigation/maneuverGuidance";
import type { NavigationStep } from "@/types/route";

function step(
  partial: Partial<NavigationStep> & Pick<NavigationStep, "index" | "maneuverType">,
): NavigationStep {
  return {
    distanceMeters: 100,
    durationSeconds: 10,
    name: "",
    location: { lon: 0, lat: 0 },
    ...partial,
  };
}

const sampleSteps: NavigationStep[] = [
  step({
    index: 0,
    maneuverType: "depart",
    maneuverModifier: "right",
    distanceMeters: 200,
    name: "Main St",
    roadName: "Main St",
  }),
  step({
    index: 1,
    maneuverType: "turn",
    maneuverModifier: "left",
    distanceMeters: 300,
    name: "Stadium Road",
    roadName: "Stadium Road",
    location: { lon: 0.002, lat: 0 },
  }),
  step({
    index: 2,
    maneuverType: "turn",
    maneuverModifier: "right",
    distanceMeters: 150,
    name: "NH18",
    roadName: "NH18",
    location: { lon: 0.005, lat: 0 },
  }),
  step({
    index: 3,
    maneuverType: "arrive",
    distanceMeters: 0,
    name: "",
    location: { lon: 0.007, lat: 0 },
  }),
];

describe("maneuverGuidance helpers", () => {
  it("computes step start meters from OSRM step distances", () => {
    expect(stepStartMeters(sampleSteps)).toEqual([0, 200, 500, 650]);
  });

  it("skips depart / initial OSRM steps as non-actionable", () => {
    expect(isNonActionableOsrmStep(sampleSteps[0]!)).toBe(true);
    expect(isNonActionableOsrmStep(sampleSteps[1]!)).toBe(false);
    expect(findFirstActionableStepIndex(sampleSteps)).toBe(1);
    const starts = stepStartMeters(sampleSteps);
    expect(findNextActionableStepIndex(sampleSteps, starts, 0)).toBe(1);
  });

  it("selects the first actionable maneuver immediately (no travel gate)", () => {
    const immediate = resolveManeuverGuidance({
      steps: sampleSteps,
      progressMeters: 0,
      isOffRoute: false,
      arrived: false,
      destinationLabel: "Bokaro Mall",
      hasPosition: false,
    });
    expect(immediate?.phase).toBe("maneuver");
    expect(immediate?.primaryText).toBe("TURN LEFT");
    expect(immediate?.secondaryText).toBe("Stadium Road");
    expect(immediate?.distanceToManeuverMeters).toBe(200);
    expect(immediate?.distanceKind).toBe("in");
    expect(immediate?.icon).toBe("left");
    expect(immediate?.destinationContext).toBe("toward Bokaro Mall");
    expect(immediate?.primaryText).not.toContain("STARTING");
  });

  it("computes distance to the next maneuver", () => {
    const starts = stepStartMeters(sampleSteps);
    expect(distanceToStepMeters({ starts, stepIndex: 1, progressMeters: 50 })).toBe(150);
    expect(distanceToStepMeters({ starts, stepIndex: 2, progressMeters: 220 })).toBe(280);
  });

  it("advances after a maneuver is passed (progression unchanged)", () => {
    const starts = stepStartMeters(sampleSteps);
    expect(hasPassedManeuver({ starts, stepIndex: 1, progressMeters: 210 })).toBe(true);
    expect(findCurrentStepIndex(starts, 210)).toBe(1);
    expect(findNextActionableStepIndex(sampleSteps, starts, 210)).toBe(2);

    const afterLeft = resolveManeuverGuidance({
      steps: sampleSteps,
      progressMeters: 250,
      isOffRoute: false,
      arrived: false,
      destinationLabel: "Bokaro Mall",
      hasPosition: true,
    });
    expect(afterLeft?.stepIndex).toBe(2);
    expect(afterLeft?.primaryText).toBe("TURN RIGHT");
    expect(afterLeft?.secondaryText).toBe("NH18");
  });

  it("maps straight / left / right / U-turn icons and labels", () => {
    expect(mapManeuverIcon("continue", "straight")).toBe("straight");
    expect(mapManeuverIcon("turn", "left")).toBe("left");
    expect(mapManeuverIcon("turn", "right")).toBe("right");
    expect(mapManeuverIcon("turn", "uturn")).toBe("uturn");
    expect(mapManeuverIcon("roundabout", "left")).toBe("roundabout");
    expect(mapManeuverIcon("arrive")).toBe("arrive");

    expect(
      formatManeuverPrimaryText(step({ index: 0, maneuverType: "turn", maneuverModifier: "left" })),
    ).toBe("TURN LEFT");
    expect(
      formatManeuverPrimaryText(
        step({ index: 0, maneuverType: "turn", maneuverModifier: "uturn" }),
      ),
    ).toBe("U-TURN");
    expect(
      formatManeuverPrimaryText(
        step({ index: 0, maneuverType: "continue", maneuverModifier: "straight" }),
      ),
    ).toBe("CONTINUE STRAIGHT");
  });

  it("shows CONTINUE STRAIGHT for a long initial straight OSRM step", () => {
    const straightSteps: NavigationStep[] = [
      step({
        index: 0,
        maneuverType: "depart",
        distanceMeters: 100,
        name: "Access",
        roadName: "Access",
      }),
      step({
        index: 1,
        maneuverType: "continue",
        maneuverModifier: "straight",
        distanceMeters: 4200,
        name: "NH18",
        roadName: "NH18",
      }),
      step({
        index: 2,
        maneuverType: "turn",
        maneuverModifier: "left",
        distanceMeters: 200,
        name: "Mall Rd",
        roadName: "Mall Rd",
      }),
      step({ index: 3, maneuverType: "arrive", distanceMeters: 0 }),
    ];
    expect(isStraightContinueStep(straightSteps[1]!)).toBe(true);

    const guidance = resolveManeuverGuidance({
      steps: straightSteps,
      progressMeters: 0,
      isOffRoute: false,
      arrived: false,
      destinationLabel: "Bokaro Mall",
      hasPosition: true,
    });
    expect(guidance?.primaryText).toBe("CONTINUE STRAIGHT");
    expect(guidance?.distanceKind).toBe("for");
    expect(guidance?.distanceToManeuverMeters).toBe(4300);
    expect(guidance?.secondaryText).toBe("NH18");
    expect(guidance?.icon).toBe("straight");
  });

  it("shows destination arrival from the arrive step", () => {
    const guidance = resolveManeuverGuidance({
      steps: sampleSteps,
      progressMeters: 640,
      isOffRoute: false,
      arrived: true,
      destinationLabel: "Bokaro Mall",
      hasPosition: true,
    });
    expect(guidance?.phase).toBe("arriving");
    expect(guidance?.primaryText).toBe("ARRIVING");
    expect(guidance?.secondaryText).toBe("Bokaro Mall");
    expect(guidance?.icon).toBe("arrive");
  });

  it("returns null guidance (no invented turns) when steps are missing", () => {
    expect(
      resolveManeuverGuidance({
        steps: undefined,
        progressMeters: 100,
        isOffRoute: false,
        arrived: false,
        destinationLabel: "Somewhere",
        hasPosition: true,
      }),
    ).toBeNull();

    expect(
      resolveManeuverGuidance({
        steps: undefined,
        progressMeters: 0,
        isOffRoute: false,
        arrived: false,
        destinationLabel: "Somewhere",
        hasPosition: false,
      }),
    ).toBeNull();
  });

  it("pauses maneuver progression while off-route using frozen step", () => {
    const onRoute = resolveManeuverGuidance({
      steps: sampleSteps,
      progressMeters: 50,
      isOffRoute: false,
      arrived: false,
      destinationLabel: "Bokaro Mall",
      hasPosition: true,
    });
    expect(onRoute?.stepIndex).toBe(1);
    expect(onRoute?.primaryText).toBe("TURN LEFT");

    const offRoute = resolveManeuverGuidance({
      steps: sampleSteps,
      progressMeters: 400,
      isOffRoute: true,
      arrived: false,
      destinationLabel: "Bokaro Mall",
      hasPosition: true,
      frozenStepIndex: 1,
    });
    expect(offRoute?.phase).toBe("paused");
    expect(offRoute?.stepIndex).toBe(1);
    expect(offRoute?.primaryText).toBe("TURN LEFT");
  });

  it("resumes the next maneuver from route progress when returning on-route", () => {
    const resumed = resolveManeuverGuidance({
      steps: sampleSteps,
      progressMeters: 260,
      isOffRoute: false,
      arrived: false,
      destinationLabel: "Bokaro Mall",
      hasPosition: true,
      frozenStepIndex: null,
    });
    expect(resumed?.phase).toBe("maneuver");
    expect(resumed?.stepIndex).toBe(2);
    expect(resumed?.primaryText).toBe("TURN RIGHT");
  });

  it("keeps route-specific maneuvers attached to the provided steps only", () => {
    const routeA = sampleSteps;
    const routeB: NavigationStep[] = [
      step({
        index: 0,
        maneuverType: "depart",
        distanceMeters: 500,
        name: "Airport Rd",
        roadName: "Airport Rd",
      }),
      step({
        index: 1,
        maneuverType: "turn",
        maneuverModifier: "slight right",
        distanceMeters: 800,
        name: "Ring Road",
        roadName: "Ring Road",
      }),
      step({ index: 2, maneuverType: "arrive", distanceMeters: 0 }),
    ];

    const a = resolveManeuverGuidance({
      steps: routeA,
      progressMeters: 100,
      isOffRoute: false,
      arrived: false,
      destinationLabel: "Mall",
      hasPosition: true,
    });
    const b = resolveManeuverGuidance({
      steps: routeB,
      progressMeters: 100,
      isOffRoute: false,
      arrived: false,
      destinationLabel: "Palace",
      hasPosition: true,
    });

    expect(a?.phase).toBe("maneuver");
    expect(a?.secondaryText).toBe("Stadium Road");
    expect(b?.phase).toBe("maneuver");
    expect(b?.primaryText).toBe("SLIGHT RIGHT");
    expect(b?.secondaryText).toBe("Ring Road");
    expect(a?.step?.roadName).not.toBe(b?.step?.roadName);
  });
});
