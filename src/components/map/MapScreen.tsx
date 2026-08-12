"use client";

import { useMemo } from "react";

import { MapCanvas } from "@/components/map/MapCanvas";
import { NavigationHud } from "@/components/navigation/NavigationHud";
import { TripPlannerPanel } from "@/components/routing/TripPlannerPanel";
import { env } from "@/lib/config/env";
import { NAVIGATION_DEFAULTS } from "@/lib/navigation/constants";
import {
  buildOffRouteConnector,
  routeMetersToGeometryMeters,
  splitRouteGeometryByProgress,
} from "@/lib/navigation/routeProgressGeometry";
import { useNavigationSession } from "@/lib/navigation/useNavigationSession";
import { buildCumulativeRoute, sliceGeometryByMeters } from "@/lib/quality/geoDistance";
import {
  buildNavigationProgressCollection,
  emptyNavigationProgressCollection,
} from "@/lib/providers/navigation/maplibre/navigationProgressOverlay";
import { useRoutePlanner } from "@/lib/routing/useRoutePlanner";
import { useRoutesQuality } from "@/lib/routing/useRoutesQuality";

/**
 * Home surface: Planning Mode (map + trip panel) and Navigation Mode (map-first HUD).
 */
export function MapScreen() {
  const planner = useRoutePlanner();
  const quality = useRoutesQuality(planner.options, planner.selectedRouteId);
  const fitRoutes = useMemo(
    () => planner.options.map((option) => option.summary),
    [planner.options],
  );

  const qualitySourceLabels = useMemo(() => {
    const labels = (quality.analysis?.sources ?? []).map((source) => source.label);
    return [...new Set(labels)];
  }, [quality.analysis]);

  const segments = quality.analysis?.segments ?? [];
  const navigation = useNavigationSession({
    route: planner.route,
    segments,
    insight: quality.insight,
  });

  const isNavigating = navigation.mode === "navigating";
  const liveLocation = navigation.position
    ? {
        lon: navigation.position.coordinates.lon,
        lat: navigation.position.coordinates.lat,
        accuracyMeters: navigation.position.accuracyMeters,
      }
    : null;

  const navigationProgressGeoJson = useMemo(() => {
    if (!isNavigating || !planner.route) {
      return emptyNavigationProgressCollection();
    }

    const trusted = navigation.trustedProgress;
    const progressMeters = trusted?.progressMeters ?? 0;
    const ladder = buildCumulativeRoute(planner.route.geometry);
    const split = splitRouteGeometryByProgress({
      route: planner.route,
      progressMeters,
      ladder,
    });

    let alertSection = null;
    if (navigation.alert && ladder && !navigation.isOffRoute) {
      const from = routeMetersToGeometryMeters(
        navigation.alert.fromMeters,
        planner.route.distanceMeters,
        ladder.totalMeters,
      );
      const to = routeMetersToGeometryMeters(
        navigation.alert.toMeters,
        planner.route.distanceMeters,
        ladder.totalMeters,
      );
      alertSection = sliceGeometryByMeters(ladder, from, to);
    }

    const offRouteConnector =
      navigation.isOffRoute && navigation.position && navigation.progress?.snappedPoint
        ? buildOffRouteConnector(navigation.position.coordinates, navigation.progress.snappedPoint)
        : null;

    // Off-route: keep last trusted split when available; otherwise show full remaining route.
    if (!split) {
      return buildNavigationProgressCollection({
        remaining: planner.route.geometry,
        offRouteConnector,
      });
    }

    return buildNavigationProgressCollection({
      completed: split.completed,
      remaining: split.remaining,
      alertSection,
      alertBand: navigation.alert && !navigation.isOffRoute ? navigation.alert.band : null,
      offRouteConnector,
    });
  }, [
    isNavigating,
    planner.route,
    navigation.trustedProgress,
    navigation.alert,
    navigation.isOffRoute,
    navigation.position,
    navigation.progress,
  ]);

  return (
    <div className="bg-rs-bg relative h-dvh w-full overflow-hidden">
      <MapCanvas
        className="absolute inset-0 h-full w-full"
        origin={planner.origin}
        destination={planner.destination}
        route={planner.route}
        alternateRoute={isNavigating ? null : planner.alternateRoute}
        fitRoutes={fitRoutes}
        qualityGeoJson={quality.qualityGeoJson}
        selectedSegmentId={isNavigating ? null : quality.selectedSegmentId}
        onQualitySegmentClick={isNavigating ? undefined : quality.setSelectedSegmentId}
        isPrototypeQuality={quality.analysis ? quality.analysis.isPrototype : null}
        qualitySourceLabels={qualitySourceLabels}
        navigationActive={isNavigating}
        liveLocation={liveLocation}
        followCamera={isNavigating && navigation.followCamera}
        followZoom={NAVIGATION_DEFAULTS.followZoom}
        onUserMapInteract={navigation.notifyUserMapInteract}
        navigationProgressGeoJson={navigationProgressGeoJson}
        navigationOffRoute={isNavigating && navigation.isOffRoute}
        recenterNonce={navigation.recenterNonce}
      />

      {isNavigating ? (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3 sm:p-4">
            <div className="border-rs-border/80 bg-rs-panel/90 pointer-events-auto w-fit max-w-full rounded-xl border px-3.5 py-2.5 shadow-lg backdrop-blur-md">
              <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
                RoadSense
              </p>
              <h1 className="text-rs-fg mt-0.5 text-base font-semibold tracking-tight">
                {env.appName}
              </h1>
            </div>
            <TripPlannerPanel planner={planner} quality={quality} minimized />
          </div>
          <NavigationHud navigation={navigation} selectedRouteInsight={quality.insight} />
        </>
      ) : (
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex w-full max-w-[26rem] flex-col gap-3 overflow-hidden p-3 sm:p-4">
          <div className="border-rs-border/80 bg-rs-panel/90 pointer-events-auto w-fit max-w-full shrink-0 rounded-xl border px-3.5 py-2.5 shadow-lg backdrop-blur-md">
            <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
              RoadSense
            </p>
            <h1 className="text-rs-fg mt-0.5 text-base font-semibold tracking-tight sm:text-lg">
              {env.appName}
            </h1>
            <p className="text-rs-muted mt-1 max-w-[15rem] text-[11px] leading-snug sm:max-w-[18rem]">
              Where are you now? Where do you want to go? Road conditions along the way — prototype
              worldwide; NYC real evidence where the route overlaps the open-data snapshot (known
              portions only).
            </p>
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <TripPlannerPanel
              planner={planner}
              quality={quality}
              canStartJourney={navigation.canStart && planner.status === "success"}
              onStartJourney={navigation.startJourney}
            />
          </div>
        </div>
      )}
    </div>
  );
}
