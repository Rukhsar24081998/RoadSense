import { describe, expect, it } from "vitest";

import { recenterCameraAction, shouldFollowLiveGps } from "@/lib/navigation/cameraFollow";
import { AlertMemory } from "@/lib/navigation/alertMemory";
import { NAVIGATION_DEFAULTS, resolveNavigationConfig } from "@/lib/navigation/constants";
import { evaluateNavigationTick } from "@/lib/navigation/evaluateNavigationTick";
import {
  createPlanningLifecycle,
  endNavigationLifecycle,
  startNavigationLifecycle,
  toPlanningAfterEnd,
} from "@/lib/navigation/lifecycle";
import { findLookAheadAlert, hasPassedAlertSection } from "@/lib/navigation/lookAhead";
import {
  INITIAL_OFF_ROUTE_STATE,
  isFixOffRoute,
  updateOffRouteState,
} from "@/lib/navigation/offRoute";
import {
  buildRouteLadder,
  computeRouteProgress,
  findCurrentSegment,
  geometryMetersToRouteMeters,
} from "@/lib/navigation/routeProgress";
import { nearestPointOnRoute } from "@/lib/quality/geoDistance";
import type { LonLat } from "@/types/geo";
import type { JourneyQualitySection } from "@/types/journeyQuality";
import type { Place } from "@/types/place";
import type { RoadSegment } from "@/types/roadQuality";
import type { RouteSummary } from "@/types/route";

const testPlace = (id: string, lon: number, lat: number): Place => ({
  id,
  label: id,
  coordinates: { lng: lon, lat },
  source: "nominatim",
});

/** Short eastbound line near equator (~111 m per 0.001° lon). */
function makeRoute(overrides?: Partial<RouteSummary>): RouteSummary {
  const geometry: LonLat[] = [
    { lon: 0, lat: 0 },
    { lon: 0.01, lat: 0 }, // ~1113 m
  ];
  return {
    id: "route-test",
    source: "osrm",
    distanceMeters: 1113,
    durationSeconds: 120,
    geometry,
    origin: testPlace("origin", 0, 0),
    destination: testPlace("destination", 0.01, 0),
    ...overrides,
  };
}

function makeSegments(): RoadSegment[] {
  return [
    {
      id: "seg-0",
      routeId: "route-test",
      fromMeters: 0,
      toMeters: 400,
      lengthMeters: 400,
      geometry: [
        { lon: 0, lat: 0 },
        { lon: 0.0036, lat: 0 },
      ],
      source: "route_derived",
    },
    {
      id: "seg-1",
      routeId: "route-test",
      fromMeters: 400,
      toMeters: 800,
      lengthMeters: 400,
      geometry: [
        { lon: 0.0036, lat: 0 },
        { lon: 0.0072, lat: 0 },
      ],
      source: "route_derived",
    },
    {
      id: "seg-2",
      routeId: "route-test",
      fromMeters: 800,
      toMeters: 1113,
      lengthMeters: 313,
      geometry: [
        { lon: 0.0072, lat: 0 },
        { lon: 0.01, lat: 0 },
      ],
      source: "route_derived",
    },
  ];
}

function section(
  partial: Pick<JourneyQualitySection, "id" | "band" | "fromMeters" | "toMeters" | "lengthMeters">,
): JourneyQualitySection {
  return {
    score: partial.band === "unknown" ? null : 50,
    segmentIds: [],
    confidence: 0.5,
    isPrototype: true,
    ...partial,
  };
}

describe("route progress / nearest point", () => {
  it("snaps GPS to nearest route point and computes progressMeters", () => {
    const route = makeRoute();
    const ladder = buildRouteLadder(route)!;
    const nearMid: LonLat = { lon: 0.005, lat: 0.00005 };
    const nearest = nearestPointOnRoute(ladder, nearMid);
    expect(nearest.distanceMeters).toBeLessThan(20);
    expect(nearest.meters).toBeGreaterThan(400);
    expect(nearest.meters).toBeLessThan(700);

    const progress = computeRouteProgress({
      route,
      ladder,
      position: nearMid,
      segments: makeSegments(),
    });
    expect(progress.progressMeters).toBeGreaterThan(400);
    expect(progress.remainingMeters).toBeLessThan(route.distanceMeters);
    expect(progress.fraction).toBeGreaterThan(0.3);
    expect(progress.fraction).toBeLessThan(0.7);
  });

  it("maps geometry meters onto the OSRM distance axis", () => {
    expect(geometryMetersToRouteMeters(500, 1000, 2000)).toBe(1000);
    expect(geometryMetersToRouteMeters(0, 1000, 2000)).toBe(0);
    expect(geometryMetersToRouteMeters(1000, 1000, 2000)).toBe(2000);
  });

  it("detects the current segment for a progress meter", () => {
    const segments = makeSegments();
    expect(findCurrentSegment(segments, 0)?.id).toBe("seg-0");
    expect(findCurrentSegment(segments, 399)?.id).toBe("seg-0");
    expect(findCurrentSegment(segments, 400)?.id).toBe("seg-1");
    expect(findCurrentSegment(segments, 1113)?.id).toBe("seg-2");
  });
});

describe("800m look-ahead alerts", () => {
  const config = resolveNavigationConfig();

  it("emits a primary alert for poor sections ahead", () => {
    const alert = findLookAheadAlert({
      progressMeters: 100,
      clearedKeys: new Set(),
      config,
      sections: [
        section({
          id: "poor-a",
          band: "poor",
          fromMeters: 500,
          toMeters: 700,
          lengthMeters: 200,
        }),
      ],
    });
    expect(alert?.band).toBe("poor");
    expect(alert?.severity).toBe("primary");
    expect(alert?.distanceAheadMeters).toBe(400);
  });

  it("emits a secondary alert for moderate sections ahead", () => {
    const alert = findLookAheadAlert({
      progressMeters: 100,
      clearedKeys: new Set(),
      config,
      sections: [
        section({
          id: "mod-a",
          band: "moderate",
          fromMeters: 400,
          toMeters: 550,
          lengthMeters: 150,
        }),
      ],
    });
    expect(alert?.band).toBe("moderate");
    expect(alert?.severity).toBe("secondary");
  });

  it("suppresses good and unknown sections", () => {
    const alert = findLookAheadAlert({
      progressMeters: 100,
      clearedKeys: new Set(),
      config,
      sections: [
        section({
          id: "good-a",
          band: "good",
          fromMeters: 200,
          toMeters: 500,
          lengthMeters: 300,
        }),
        section({
          id: "unk-a",
          band: "unknown",
          fromMeters: 200,
          toMeters: 500,
          lengthMeters: 300,
        }),
      ],
    });
    expect(alert).toBeNull();
  });

  it("enforces the minimum ~80m section length threshold", () => {
    const alert = findLookAheadAlert({
      progressMeters: 100,
      clearedKeys: new Set(),
      config,
      sections: [
        section({
          id: "short-poor",
          band: "poor",
          fromMeters: 200,
          toMeters: 250,
          lengthMeters: 50,
        }),
      ],
    });
    expect(alert).toBeNull();

    const longEnough = findLookAheadAlert({
      progressMeters: 100,
      clearedKeys: new Set(),
      config,
      sections: [
        section({
          id: "ok-poor",
          band: "poor",
          fromMeters: 200,
          toMeters: 290,
          lengthMeters: 90,
        }),
      ],
    });
    expect(longEnough?.sectionId).toBe("ok-poor");
  });

  it("prefers poor over moderate within the look-ahead window", () => {
    const alert = findLookAheadAlert({
      progressMeters: 0,
      clearedKeys: new Set(),
      config,
      sections: [
        section({
          id: "mod-near",
          band: "moderate",
          fromMeters: 100,
          toMeters: 200,
          lengthMeters: 100,
        }),
        section({
          id: "poor-far",
          band: "poor",
          fromMeters: 500,
          toMeters: 700,
          lengthMeters: 200,
        }),
      ],
    });
    expect(alert?.sectionId).toBe("poor-far");
  });

  it("ignores sections beyond the 800m look-ahead", () => {
    const alert = findLookAheadAlert({
      progressMeters: 0,
      clearedKeys: new Set(),
      config,
      sections: [
        section({
          id: "far-poor",
          band: "poor",
          fromMeters: 900,
          toMeters: 1100,
          lengthMeters: 200,
        }),
      ],
    });
    expect(alert).toBeNull();
    expect(NAVIGATION_DEFAULTS.lookaheadMeters).toBe(800);
    expect(NAVIGATION_DEFAULTS.minAlertLengthMeters).toBe(80);
  });
});

describe("AlertMemory", () => {
  it("keeps an alert visible while approaching the same section", () => {
    const memory = new AlertMemory();
    const candidate = {
      sectionId: "poor-a",
      band: "poor" as const,
      severity: "primary" as const,
      fromMeters: 500,
      toMeters: 700,
      lengthMeters: 200,
      distanceAheadMeters: 400,
      message: "Poor road ahead",
    };
    expect(memory.apply(100, candidate)?.sectionId).toBe("poor-a");
    expect(memory.apply(200, { ...candidate, distanceAheadMeters: 300 })?.sectionId).toBe("poor-a");
  });

  it("clears after passing and does not re-fire the same section", () => {
    const memory = new AlertMemory();
    const candidate = {
      sectionId: "poor-a",
      band: "poor" as const,
      severity: "primary" as const,
      fromMeters: 500,
      toMeters: 700,
      lengthMeters: 200,
      distanceAheadMeters: 0,
      message: "Poor road",
    };
    memory.apply(500, candidate);
    expect(hasPassedAlertSection(750, candidate)).toBe(true);
    expect(memory.apply(750, null)).toBeNull();
    expect(memory.hasCleared("poor-a", "poor")).toBe(true);
    // Same section candidate again — suppressed
    expect(memory.apply(100, { ...candidate, distanceAheadMeters: 400 })).toBeNull();
  });
});

describe("off-route detection", () => {
  const config = resolveNavigationConfig({
    offRouteStreakRequired: 3,
    returnToRouteStreakRequired: 2,
  });

  it("detects a single fix beyond the off-route threshold", () => {
    expect(isFixOffRoute(10, 50)).toBe(false);
    expect(isFixOffRoute(51, 50)).toBe(true);
  });

  it("enters off-route after consecutive far fixes and resumes on return", () => {
    let state = INITIAL_OFF_ROUTE_STATE;
    state = updateOffRouteState(state, 80, config);
    expect(state.isOffRoute).toBe(false);
    state = updateOffRouteState(state, 80, config);
    expect(state.isOffRoute).toBe(false);
    state = updateOffRouteState(state, 80, config);
    expect(state.isOffRoute).toBe(true);

    state = updateOffRouteState(state, 10, config);
    expect(state.isOffRoute).toBe(true);
    state = updateOffRouteState(state, 10, config);
    expect(state.isOffRoute).toBe(false);
  });

  it("pauses look-ahead alerts while off-route via evaluateNavigationTick", () => {
    const route = makeRoute();
    const ladder = buildRouteLadder(route)!;
    const memory = new AlertMemory();
    const configNav = resolveNavigationConfig({ offRouteStreakRequired: 1 });

    const far: LonLat = { lon: 0.005, lat: 0.01 }; // ~1.1 km north of route
    let off = INITIAL_OFF_ROUTE_STATE;
    const tick1 = evaluateNavigationTick({
      route,
      ladder,
      segments: makeSegments(),
      sections: [
        section({
          id: "poor-a",
          band: "poor",
          fromMeters: 500,
          toMeters: 700,
          lengthMeters: 200,
        }),
      ],
      position: {
        coordinates: far,
        accuracyMeters: 10,
        timestampMs: Date.now(),
      },
      config: configNav,
      alertMemory: memory,
      offRouteState: off,
    });
    expect(tick1.isOffRoute).toBe(true);
    expect(tick1.alert).toBeNull();
    expect(tick1.degradedReason).toBe("off_route");
    off = tick1.offRouteState;

    const onRoute: LonLat = { lon: 0.005, lat: 0 };
    const tick2 = evaluateNavigationTick({
      route,
      ladder,
      segments: makeSegments(),
      sections: [
        section({
          id: "poor-a",
          band: "poor",
          fromMeters: 500,
          toMeters: 700,
          lengthMeters: 200,
        }),
      ],
      position: {
        coordinates: onRoute,
        accuracyMeters: 10,
        timestampMs: Date.now(),
      },
      config: resolveNavigationConfig({
        offRouteStreakRequired: 1,
        returnToRouteStreakRequired: 1,
      }),
      alertMemory: memory,
      offRouteState: off,
    });
    expect(tick2.isOffRoute).toBe(false);
    expect(tick2.alert?.band).toBe("poor");
  });
});

describe("navigation start/end lifecycle", () => {
  it("starts watching only with a valid route and clears on end", () => {
    let state = createPlanningLifecycle();
    state = startNavigationLifecycle(state, false);
    expect(state.phase).toBe("planning");
    expect(state.watching).toBe(false);

    state = startNavigationLifecycle(state, true);
    expect(state.phase).toBe("navigating");
    expect(state.watching).toBe(true);
    expect(state.hasPuck).toBe(true);

    state = endNavigationLifecycle(state);
    expect(state.watching).toBe(false);
    expect(state.hasPuck).toBe(false);
    expect(state.alertsCleared).toBe(true);
    expect(state.routePreserved).toBe(true);

    state = toPlanningAfterEnd(state);
    expect(state.phase).toBe("planning");
    expect(state.routePreserved).toBe(true);
  });
});

describe("shouldFollowLiveGps", () => {
  it("follows live GPS only when follow is enabled and the device is on-route", () => {
    expect(shouldFollowLiveGps(true, false)).toBe(true);
    expect(shouldFollowLiveGps(true, true)).toBe(false);
    expect(shouldFollowLiveGps(false, false)).toBe(false);
    expect(shouldFollowLiveGps(false, true)).toBe(false);
  });
});

describe("recenterCameraAction", () => {
  it("centers on live GPS when on-route and fits the selected route when off-route", () => {
    expect(recenterCameraAction(false)).toBe("follow_live_gps");
    expect(recenterCameraAction(true)).toBe("fit_selected_route");
  });
});
