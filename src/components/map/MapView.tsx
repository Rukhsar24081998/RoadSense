"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { recenterCameraAction, shouldFollowLiveGps } from "@/lib/navigation/cameraFollow";
import { MapLegend } from "@/components/map/MapLegend";
import { createMapLibreMap } from "@/lib/providers/navigation/maplibre";
import {
  applyNavigationQualityPresentation,
  QUALITY_LAYER_ID,
  removeQualityOverlay,
  setQualityData,
  setQualityHighlight,
} from "@/lib/providers/navigation/maplibre/qualityOverlay";
import {
  ALT_ROUTE_LAYER_ID,
  ALT_ROUTE_SOURCE_ID,
  removeRouteOverlay,
  ROUTE_CASING_LAYER_ID,
  ROUTE_LAYER_ID,
  ROUTE_SOURCE_ID,
  setRouteData,
} from "@/lib/providers/navigation/maplibre/routeOverlay";
import {
  emptyNavigationProgressCollection,
  NAV_REMAINING_LAYER_ID,
  raiseNavigationProgressLayers,
  removeNavigationProgressOverlay,
  setNavigationProgressData,
  type NavigationProgressGeoJson,
} from "@/lib/providers/navigation/maplibre/navigationProgressOverlay";
import {
  emptyQualityCollection,
  type QualityFeatureCollection,
  type QualityFeatureProperties,
} from "@/lib/quality/toQualityGeoJson";
import type { Place } from "@/types/place";
import type { RouteSummary } from "@/types/route";

/** Location-level zoom when focusing a single place (no active route). */
export const SELECTED_PLACE_ZOOM = 12;
/** Closer zoom when focusing the user's current GPS location. */
export const CURRENT_LOCATION_ZOOM = 14;

export {
  ALT_ROUTE_LAYER_ID,
  ALT_ROUTE_SOURCE_ID,
  ROUTE_CASING_LAYER_ID,
  ROUTE_LAYER_ID,
  ROUTE_SOURCE_ID,
};

/** Left panel + chrome padding for fitBounds (px). */
const FIT_PADDING = { top: 72, bottom: 72, left: 360, right: 56 } as const;
const FIT_PADDING_NARROW = { top: 64, bottom: 96, left: 24, right: 24 } as const;

export type NavigationMapLocation = {
  lon: number;
  lat: number;
  accuracyMeters?: number | null;
};

type MapViewProps = {
  className?: string;
  origin?: Place | null;
  destination?: Place | null;
  /** Selected (prominent) route. */
  route?: RouteSummary | null;
  /** Non-selected route option (muted). */
  alternateRoute?: RouteSummary | null;
  /** All options used for fit-bounds when the set changes (not on selection alone). */
  fitRoutes?: RouteSummary[] | null;
  /** Precomputed quality GeoJSON — MapView does not calculate scores. */
  qualityGeoJson?: QualityFeatureCollection | null;
  selectedSegmentId?: string | null;
  onQualitySegmentClick?: (segmentId: string | null) => void;
  /** Journey-level provenance for the map chrome badge. */
  isPrototypeQuality?: boolean | null;
  qualitySourceLabels?: string[];
  /** Navigation Mode — live GPS puck (algorithms live outside MapView). */
  navigationActive?: boolean;
  liveLocation?: NavigationMapLocation | null;
  followCamera?: boolean;
  followZoom?: number;
  onUserMapInteract?: () => void;
  /** Precomputed completed/remaining/alert/off-route connector GeoJSON. */
  navigationProgressGeoJson?: NavigationProgressGeoJson | null;
  navigationOffRoute?: boolean;
  /** Bumps when user taps Recenter — one-shot GPS focus even while off-route. */
  recenterNonce?: number;
};

function focusPlace(map: maplibregl.Map, place: Place): void {
  const { lng, lat } = place.coordinates;
  const zoom = place.source === "geolocation" ? CURRENT_LOCATION_ZOOM : SELECTED_PLACE_ZOOM;

  if (place.bbox && place.source !== "geolocation") {
    const [west, south, east, north] = place.bbox;
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: 64, maxZoom: 14, duration: 1000 },
    );
    return;
  }

  map.flyTo({
    center: [lng, lat],
    zoom,
    essential: true,
    duration: 1000,
  });
}

function createEndpointMarkerElement(
  kind: "origin" | "destination",
  place?: Place | null,
  options?: { forceLetterMarker?: boolean },
): HTMLDivElement {
  if (!options?.forceLetterMarker && kind === "origin" && place?.source === "geolocation") {
    const el = document.createElement("div");
    el.className = "rs-nav-puck";
    el.setAttribute("aria-label", "Your current location");
    el.innerHTML = `<span class="rs-nav-puck__dot"></span>`;
    return el;
  }

  const el = document.createElement("div");
  el.className = `rs-map-marker rs-map-marker--${kind}`;
  el.setAttribute("aria-label", kind === "origin" ? "Origin" : "Destination");
  el.innerHTML = `<span class="rs-map-marker__dot">${kind === "origin" ? "A" : "B"}</span>`;
  return el;
}

function createNavigationPuckElement(offRoute: boolean): HTMLDivElement {
  const el = document.createElement("div");
  el.className = offRoute
    ? "rs-nav-puck rs-nav-puck--live rs-nav-puck--off-route"
    : "rs-nav-puck rs-nav-puck--live";
  el.setAttribute("aria-label", offRoute ? "Current location (off route)" : "Current location");
  el.innerHTML = `<span class="rs-nav-puck__halo" aria-hidden="true"></span><span class="rs-nav-puck__dot"></span>`;
  return el;
}

function upsertLiveLocationMarker(
  map: maplibregl.Map,
  markerRef: { current: maplibregl.Marker | null },
  location: NavigationMapLocation | null,
  offRoute: boolean,
): void {
  if (!location) {
    markerRef.current?.remove();
    markerRef.current = null;
    return;
  }

  if (!markerRef.current) {
    markerRef.current = new maplibregl.Marker({
      element: createNavigationPuckElement(offRoute),
      anchor: "center",
    })
      .setLngLat([location.lon, location.lat])
      .addTo(map);
  } else {
    markerRef.current.setLngLat([location.lon, location.lat]);
    const el = markerRef.current.getElement();
    el.className = offRoute
      ? "rs-nav-puck rs-nav-puck--live rs-nav-puck--off-route"
      : "rs-nav-puck rs-nav-puck--live";
    el.setAttribute("aria-label", offRoute ? "Current location (off route)" : "Current location");
    if (!el.querySelector(".rs-nav-puck__halo")) {
      el.innerHTML = `<span class="rs-nav-puck__halo" aria-hidden="true"></span><span class="rs-nav-puck__dot"></span>`;
    }
  }
}

function upsertMarker(
  map: maplibregl.Map,
  markerRef: { current: maplibregl.Marker | null },
  place: Place | null,
  kind: "origin" | "destination",
  options?: { forceLetterMarker?: boolean },
): void {
  if (!place) {
    markerRef.current?.remove();
    markerRef.current = null;
    return;
  }

  const { lng, lat } = place.coordinates;
  const wantsPuck =
    !options?.forceLetterMarker && kind === "origin" && place.source === "geolocation";
  const existing = markerRef.current?.getElement();
  const isPuck = existing?.classList.contains("rs-nav-puck") ?? false;

  if (!markerRef.current || (kind === "origin" && wantsPuck !== isPuck)) {
    markerRef.current?.remove();
    markerRef.current = new maplibregl.Marker({
      element: createEndpointMarkerElement(kind, place, options),
      anchor: "center",
    })
      .setLngLat([lng, lat])
      .addTo(map);
    return;
  }

  markerRef.current.setLngLat([lng, lat]);
}

function fitPadding(): maplibregl.PaddingOptions {
  if (typeof window !== "undefined" && window.innerWidth < 720) {
    return { ...FIT_PADDING_NARROW };
  }
  return { ...FIT_PADDING };
}

function fitRoutes(map: maplibregl.Map, routes: RouteSummary[]): void {
  const bounds = new maplibregl.LngLatBounds();
  let hasPoint = false;
  for (const route of routes) {
    for (const point of route.geometry) {
      bounds.extend([point.lon, point.lat]);
      hasPoint = true;
    }
  }
  if (!hasPoint || bounds.isEmpty()) {
    return;
  }
  map.fitBounds(bounds, {
    padding: fitPadding(),
    maxZoom: 15,
    duration: 1100,
    essential: true,
  });
}

function fitKey(routes: RouteSummary[] | null | undefined): string {
  if (!routes || routes.length === 0) {
    return "";
  }
  return routes.map((route) => route.id).join("|");
}

function bandLabel(band: string): string {
  switch (band) {
    case "good":
      return "Good";
    case "moderate":
      return "Moderate";
    case "poor":
      return "Poor";
    default:
      return "Unknown";
  }
}

function confidenceLabel(confidence: number): string {
  if (!Number.isFinite(confidence) || confidence <= 0) {
    return "Low";
  }
  if (confidence < 0.35) {
    return "Low";
  }
  if (confidence < 0.65) {
    return "Moderate";
  }
  return "Higher";
}

function formatFreshness(iso: string): string {
  if (!iso) {
    return "—";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function buildPopupHtml(props: QualityFeatureProperties): string {
  const score =
    props.qualityScore === null || props.qualityScore === undefined
      ? "—"
      : `${props.qualityScore} / 100`;
  const isPrototype = Boolean(props.prototype);
  const provenance = isPrototype
    ? "Prototype / simulated evidence"
    : props.sourceLabels || "External road-condition evidence";
  const evidence =
    props.observationCount > 0
      ? `${props.observationCount} observation${props.observationCount === 1 ? "" : "s"}`
      : "No linked observations";

  return `
    <div class="rs-map-popup">
      <p class="rs-map-popup__eyebrow">Road quality</p>
      <p class="rs-map-popup__title">${bandLabel(props.band)}</p>
      <dl class="rs-map-popup__grid">
        <div><dt>Score</dt><dd>${score}</dd></div>
        <div><dt>Confidence</dt><dd>${confidenceLabel(props.confidence)}</dd></div>
        <div><dt>Evidence</dt><dd>${evidence}</dd></div>
        <div><dt>Freshness</dt><dd>${formatFreshness(props.freshness)}</dd></div>
      </dl>
      <p class="rs-map-popup__source"><span>Source</span>${provenance}</p>
    </div>
  `;
}

/**
 * MapLibre map: markers + primary/alt route strokes + quality overlay for selected route.
 */
export function MapView({
  className,
  origin = null,
  destination = null,
  route = null,
  alternateRoute = null,
  fitRoutes: fitRouteList = null,
  qualityGeoJson = null,
  selectedSegmentId = null,
  onQualitySegmentClick,
  isPrototypeQuality = null,
  qualitySourceLabels = [],
  navigationActive = false,
  liveLocation = null,
  followCamera = false,
  followZoom = 16,
  onUserMapInteract,
  navigationProgressGeoJson = null,
  navigationOffRoute = false,
  recenterNonce = 0,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const originMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destinationMarkerRef = useRef<maplibregl.Marker | null>(null);
  const liveMarkerRef = useRef<maplibregl.Marker | null>(null);
  const lastFitKeyRef = useRef<string>("");
  const lastOffRouteFitKeyRef = useRef<string>("");
  const lastRecenterNonceRef = useRef(0);
  const styleReadyRef = useRef(false);
  const followCameraRef = useRef(followCamera);
  const followZoomRef = useRef(followZoom);
  const navigationActiveRef = useRef(navigationActive);
  const userInteractRef = useRef(onUserMapInteract);
  const suppressFollowProgrammaticRef = useRef(false);
  const tripRef = useRef({
    origin,
    destination,
    route,
    alternateRoute,
    fitRouteList,
    qualityGeoJson,
    selectedSegmentId,
    navigationActive,
  });
  const clickHandlerRef = useRef(onQualitySegmentClick);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [styleReady, setStyleReady] = useState(false);

  useEffect(() => {
    tripRef.current = {
      origin,
      destination,
      route,
      alternateRoute,
      fitRouteList,
      qualityGeoJson,
      selectedSegmentId,
      navigationActive,
    };
  }, [
    origin,
    destination,
    route,
    alternateRoute,
    fitRouteList,
    qualityGeoJson,
    selectedSegmentId,
    navigationActive,
  ]);

  useEffect(() => {
    clickHandlerRef.current = onQualitySegmentClick;
  }, [onQualitySegmentClick]);

  useEffect(() => {
    followCameraRef.current = followCamera;
    followZoomRef.current = followZoom;
    navigationActiveRef.current = navigationActive;
    userInteractRef.current = onUserMapInteract;
  }, [followCamera, followZoom, navigationActive, onUserMapInteract]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let cancelled = false;
    setErrorMessage(null);

    const syncTrip = () => {
      if (cancelled || !mapRef.current || !styleReadyRef.current) {
        return;
      }
      const map = mapRef.current;
      const current = tripRef.current;
      upsertMarker(map, originMarkerRef, current.origin, "origin", {
        forceLetterMarker: current.navigationActive,
      });
      upsertMarker(map, destinationMarkerRef, current.destination, "destination");
      // Do not cancel prior applies — MapLibre GeoJSON loadData aborts on churn.
      setRouteData(map, current.route, current.alternateRoute);
      setQualityData(map, current.qualityGeoJson, {
        beforeLayerId: ROUTE_CASING_LAYER_ID,
        selectedSegmentId: current.selectedSegmentId,
      });
      if (current.navigationActive) {
        raiseNavigationProgressLayers(map);
        applyNavigationQualityPresentation(map, true);
      }

      if (map.getLayer(QUALITY_LAYER_ID)) {
        map.off("mouseenter", QUALITY_LAYER_ID, onMouseEnter);
        map.off("mouseleave", QUALITY_LAYER_ID, onMouseLeave);
        map.on("mouseenter", QUALITY_LAYER_ID, onMouseEnter);
        map.on("mouseleave", QUALITY_LAYER_ID, onMouseLeave);
      }
      const key = fitKey(current.fitRouteList);
      if (key && key !== lastFitKeyRef.current) {
        lastFitKeyRef.current = key;
        fitRoutes(map, current.fitRouteList ?? []);
      }
    };

    const onMouseEnter = () => {
      const map = mapRef.current;
      if (map) {
        map.getCanvas().style.cursor = "pointer";
      }
    };
    const onMouseLeave = () => {
      const map = mapRef.current;
      if (map) {
        map.getCanvas().style.cursor = "";
      }
    };

    const onMapClick = (event: maplibregl.MapMouseEvent) => {
      const map = mapRef.current;
      if (!map || !map.getLayer(QUALITY_LAYER_ID)) {
        return;
      }
      const features = map.queryRenderedFeatures(event.point, {
        layers: [QUALITY_LAYER_ID],
      });
      const feature = features[0];
      const segmentId = feature?.properties?.segmentId;
      if (typeof segmentId !== "string" || segmentId.length === 0) {
        popupRef.current?.remove();
        clickHandlerRef.current?.(null);
        return;
      }

      clickHandlerRef.current?.(segmentId);

      const props = feature.properties as unknown as QualityFeatureProperties;
      if (!popupRef.current) {
        popupRef.current = new maplibregl.Popup({
          closeButton: true,
          closeOnClick: false,
          maxWidth: "280px",
          className: "rs-map-popup-root",
          offset: 14,
        });
      }
      popupRef.current.setLngLat(event.lngLat).setHTML(buildPopupHtml(props)).addTo(map);
    };

    const handle = createMapLibreMap({
      container,
      onError: (message) => {
        if (!cancelled) {
          setErrorMessage(message);
        }
      },
      onLoad: (map) => {
        if (cancelled) {
          return;
        }
        styleReadyRef.current = true;
        setStyleReady(true);
        syncTrip();
        if (map.getLayer(QUALITY_LAYER_ID)) {
          map.on("mouseenter", QUALITY_LAYER_ID, onMouseEnter);
          map.on("mouseleave", QUALITY_LAYER_ID, onMouseLeave);
        }
      },
    });

    mapRef.current = handle.map;
    handle.map.on("click", onMapClick);

    const onDragStart = () => {
      if (suppressFollowProgrammaticRef.current) {
        return;
      }
      if (navigationActiveRef.current) {
        userInteractRef.current?.();
      }
    };
    const onZoomStart = (
      event: maplibregl.MapLibreEvent<MouseEvent | TouchEvent | WheelEvent | undefined>,
    ) => {
      if (suppressFollowProgrammaticRef.current) {
        return;
      }
      // Ignore programmatic easeTo/flyTo.
      if (event.originalEvent && navigationActiveRef.current) {
        userInteractRef.current?.();
      }
    };
    handle.map.on("dragstart", onDragStart);
    handle.map.on("zoomstart", onZoomStart);

    const resizeObserver = new ResizeObserver(() => {
      handle.map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      cancelled = true;
      styleReadyRef.current = false;
      setStyleReady(false);
      handle.map.off("click", onMapClick);
      handle.map.off("dragstart", onDragStart);
      handle.map.off("zoomstart", onZoomStart);
      handle.map.off("mouseenter", QUALITY_LAYER_ID, onMouseEnter);
      handle.map.off("mouseleave", QUALITY_LAYER_ID, onMouseLeave);
      resizeObserver.disconnect();
      popupRef.current?.remove();
      popupRef.current = null;
      originMarkerRef.current?.remove();
      destinationMarkerRef.current?.remove();
      liveMarkerRef.current?.remove();
      originMarkerRef.current = null;
      destinationMarkerRef.current = null;
      liveMarkerRef.current = null;
      removeNavigationProgressOverlay(handle.map);
      removeQualityOverlay(handle.map);
      removeRouteOverlay(handle.map);
      mapRef.current = null;
      handle.destroy();
    };
  }, []);

  // Markers + camera — independent of GeoJSON overlays.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !styleReady) {
      return;
    }

    // Planned A/B stay on RouteSummary endpoints — never replaced by live GPS.
    upsertMarker(map, originMarkerRef, origin, "origin", {
      forceLetterMarker: navigationActive,
    });
    upsertMarker(map, destinationMarkerRef, destination, "destination");

    const key = fitKey(fitRouteList);
    if (key && key !== lastFitKeyRef.current) {
      lastFitKeyRef.current = key;
      fitRoutes(map, fitRouteList ?? []);
      return;
    }

    if (!route && !alternateRoute) {
      lastFitKeyRef.current = "";
      popupRef.current?.remove();
      if (destination) {
        focusPlace(map, destination);
      } else if (origin) {
        focusPlace(map, origin);
      }
    }
  }, [origin, destination, route, alternateRoute, fitRouteList, styleReady, navigationActive]);

  // Route LineString only — do not re-run when quality overlay updates.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !styleReady) {
      return;
    }
    setRouteData(map, route, alternateRoute);
  }, [route, alternateRoute, styleReady]);

  // Quality overlay — separate from route so analysis updates cannot abort route setData.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !styleReady) {
      return;
    }
    setQualityData(map, qualityGeoJson ?? emptyQualityCollection(), {
      beforeLayerId: ROUTE_CASING_LAYER_ID,
      selectedSegmentId,
    });
    if (navigationActive) {
      raiseNavigationProgressLayers(map);
      applyNavigationQualityPresentation(map, true);
    }
  }, [qualityGeoJson, selectedSegmentId, styleReady, navigationActive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReady) {
      return;
    }
    setQualityHighlight(map, selectedSegmentId);
    if (!selectedSegmentId) {
      popupRef.current?.remove();
    }
  }, [selectedSegmentId, styleReady]);

  // Navigation puck + camera:
  // - On-route: follow live GPS when followCamera is enabled.
  // - Off-route: keep planned route in view; Recenter refits the selected route (not GPS).
  const liveLon = liveLocation?.lon ?? null;
  const liveLat = liveLocation?.lat ?? null;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !styleReady) {
      return;
    }

    if (!navigationActive) {
      upsertLiveLocationMarker(map, liveMarkerRef, null, false);
      lastOffRouteFitKeyRef.current = "";
      lastRecenterNonceRef.current = 0;
      return;
    }

    const location = liveLon != null && liveLat != null ? { lon: liveLon, lat: liveLat } : null;
    upsertLiveLocationMarker(map, liveMarkerRef, location, navigationOffRoute);

    const followLive = shouldFollowLiveGps(followCamera, navigationOffRoute);

    if (location && followLive) {
      suppressFollowProgrammaticRef.current = true;
      map.easeTo({
        center: [location.lon, location.lat],
        zoom: Math.max(map.getZoom(), followZoom),
        duration: 500,
        essential: true,
        padding: { top: 56, bottom: 220, left: 20, right: 20 },
      });
      const timer = window.setTimeout(() => {
        suppressFollowProgrammaticRef.current = false;
      }, 550);
      return () => {
        window.clearTimeout(timer);
      };
    }

    // User Recenter while off-route: refit the selected route — never fly to distant GPS.
    if (
      navigationOffRoute &&
      recenterNonce > 0 &&
      recenterNonce !== lastRecenterNonceRef.current &&
      recenterCameraAction(true) === "fit_selected_route" &&
      route &&
      route.geometry.length >= 2
    ) {
      lastRecenterNonceRef.current = recenterNonce;
      lastOffRouteFitKeyRef.current = `offroute:${route.id}`;
      lastFitKeyRef.current = fitKey(fitRouteList) || lastOffRouteFitKeyRef.current;
      suppressFollowProgrammaticRef.current = true;
      fitRoutes(map, [route]);
      const timer = window.setTimeout(() => {
        suppressFollowProgrammaticRef.current = false;
      }, 1200);
      return () => {
        window.clearTimeout(timer);
      };
    }
  }, [
    navigationActive,
    liveLon,
    liveLat,
    followCamera,
    followZoom,
    styleReady,
    navigationOffRoute,
    recenterNonce,
    route,
    fitRouteList,
  ]);

  // When significantly off-route, keep the selected RouteSummary visible (not live GPS).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !styleReady || !navigationActive) {
      return;
    }

    if (!navigationOffRoute || !route || route.geometry.length < 2) {
      if (!navigationOffRoute) {
        lastOffRouteFitKeyRef.current = "";
      }
      return;
    }

    const fitId = `offroute:${route.id}`;
    if (lastOffRouteFitKeyRef.current === fitId) {
      return;
    }
    lastOffRouteFitKeyRef.current = fitId;
    lastFitKeyRef.current = fitKey(fitRouteList) || fitId;
    suppressFollowProgrammaticRef.current = true;
    fitRoutes(map, [route]);
    const timer = window.setTimeout(() => {
      suppressFollowProgrammaticRef.current = false;
    }, 1200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [navigationActive, navigationOffRoute, route, fitRouteList, styleReady]);

  // Completed / remaining / alert / off-route connector presentation.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !styleReady) {
      return;
    }

    if (!navigationActive) {
      setNavigationProgressData(map, emptyNavigationProgressCollection());
      applyNavigationQualityPresentation(map, false);
      if (map.getLayer(ROUTE_LAYER_ID)) {
        map.setPaintProperty(ROUTE_LAYER_ID, "line-opacity", 0.95);
      }
      if (map.getLayer(ROUTE_CASING_LAYER_ID)) {
        map.setPaintProperty(ROUTE_CASING_LAYER_ID, "line-opacity", 0.9);
      }
      if (map.getLayer(ALT_ROUTE_LAYER_ID)) {
        map.setPaintProperty(ALT_ROUTE_LAYER_ID, "line-opacity", 0.65);
      }
      return;
    }

    setNavigationProgressData(
      map,
      navigationProgressGeoJson ?? emptyNavigationProgressCollection(),
    );
    raiseNavigationProgressLayers(map);
    applyNavigationQualityPresentation(map, true);
    // Soften the full-route stroke so completed/remaining + quality strip read clearly.
    if (map.getLayer(ROUTE_LAYER_ID)) {
      map.setPaintProperty(ROUTE_LAYER_ID, "line-opacity", 0.12);
    }
    if (map.getLayer(ROUTE_CASING_LAYER_ID)) {
      map.setPaintProperty(ROUTE_CASING_LAYER_ID, "line-opacity", 0.08);
    }
    // Hide alternate while navigating — avoids a second competing path.
    if (map.getLayer(ALT_ROUTE_LAYER_ID)) {
      map.setPaintProperty(ALT_ROUTE_LAYER_ID, "line-opacity", 0);
    }
    // Off-route: keep blue selected-route guidance, but let quality colors stay readable.
    if (map.getLayer(NAV_REMAINING_LAYER_ID)) {
      map.setPaintProperty(NAV_REMAINING_LAYER_ID, "line-opacity", navigationOffRoute ? 0.72 : 1);
    }
  }, [navigationActive, navigationProgressGeoJson, styleReady, navigationOffRoute]);

  // Skip auto fitBounds churn while navigating — follow camera owns the view.
  useEffect(() => {
    if (navigationActive) {
      lastFitKeyRef.current = fitKey(fitRouteList);
    }
  }, [navigationActive, fitRouteList]);

  const provenanceLabel =
    isPrototypeQuality === true
      ? "Prototype road-quality data"
      : isPrototypeQuality === false
        ? "Real external road-condition data"
        : null;

  return (
    <div
      className={className ? `relative ${className}` : "relative h-full w-full"}
      data-route-id={route?.id ?? ""}
      data-alt-route-id={alternateRoute?.id ?? ""}
      data-has-origin={origin ? "1" : "0"}
      data-has-destination={destination ? "1" : "0"}
      data-quality-features={String(qualityGeoJson?.features.length ?? 0)}
      data-style-ready={styleReady ? "1" : "0"}
      data-geometry-count={String(route?.geometry.length ?? 0)}
    >
      <div
        ref={containerRef}
        className="rs-map-container h-full w-full"
        data-testid="maplibre-map-container"
      />

      {!navigationActive ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 p-3 sm:p-4">
          <MapLegend />
          {provenanceLabel ? (
            <div className="border-rs-border/70 bg-rs-panel/90 pointer-events-auto max-w-[16rem] rounded-lg border px-2.5 py-2 shadow-md backdrop-blur-md">
              <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
                Evidence
              </p>
              <p className="text-rs-fg mt-0.5 text-[11px] leading-snug">{provenanceLabel}</p>
              {qualitySourceLabels.length > 0 && isPrototypeQuality === false ? (
                <p className="text-rs-muted mt-1 text-[10px] leading-snug">
                  {qualitySourceLabels.join(" · ")}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="pointer-events-none absolute top-20 left-3 z-10 flex max-w-[11rem] flex-col gap-2 sm:top-24 sm:left-4">
          <MapLegend selectedRouteOnly />
          {provenanceLabel ? (
            <div className="border-rs-border/70 bg-rs-panel/90 pointer-events-auto rounded-lg border px-2.5 py-2 shadow-md backdrop-blur-md">
              <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
                Evidence
              </p>
              <p className="text-rs-fg mt-0.5 text-[11px] leading-snug">{provenanceLabel}</p>
            </div>
          ) : null}
        </div>
      )}

      {errorMessage ? (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-20 flex justify-center px-4">
          <div className="bg-rs-panel/95 text-rs-fg pointer-events-auto max-w-md rounded-lg border border-red-500/40 px-4 py-3 text-sm shadow-lg backdrop-blur">
            <p className="font-medium text-red-300">Map failed to load</p>
            <p className="text-rs-muted mt-1">{errorMessage}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
