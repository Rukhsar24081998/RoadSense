"use client";

import dynamic from "next/dynamic";

import type { NavigationMapLocation } from "@/components/map/MapView";
import type { NavigationProgressGeoJson } from "@/lib/providers/navigation/maplibre/navigationProgressOverlay";
import type { QualityFeatureCollection } from "@/lib/quality/toQualityGeoJson";
import type { Place } from "@/types/place";
import type { RouteSummary } from "@/types/route";

const MapView = dynamic(() => import("@/components/map/MapView").then((module) => module.MapView), {
  ssr: false,
  loading: () => (
    <div
      className="rs-map-container text-rs-muted absolute inset-0 flex items-center justify-center text-sm"
      aria-label="Loading map"
    >
      Loading map…
    </div>
  ),
});

type MapCanvasProps = {
  className?: string;
  origin?: Place | null;
  destination?: Place | null;
  route?: RouteSummary | null;
  alternateRoute?: RouteSummary | null;
  fitRoutes?: RouteSummary[] | null;
  qualityGeoJson?: QualityFeatureCollection | null;
  selectedSegmentId?: string | null;
  onQualitySegmentClick?: (segmentId: string | null) => void;
  isPrototypeQuality?: boolean | null;
  qualitySourceLabels?: string[];
  navigationActive?: boolean;
  liveLocation?: NavigationMapLocation | null;
  followCamera?: boolean;
  followZoom?: number;
  onUserMapInteract?: () => void;
  navigationProgressGeoJson?: NavigationProgressGeoJson | null;
  navigationOffRoute?: boolean;
  recenterNonce?: number;
};

/**
 * Client-only MapLibre mount point.
 * Uses `dynamic(..., { ssr: false })` so maplibre-gl never runs during SSR.
 */
export function MapCanvas({
  className,
  origin = null,
  destination = null,
  route = null,
  alternateRoute = null,
  fitRoutes = null,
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
}: MapCanvasProps) {
  return (
    <MapView
      className={className}
      origin={origin}
      destination={destination}
      route={route}
      alternateRoute={alternateRoute}
      fitRoutes={fitRoutes}
      qualityGeoJson={qualityGeoJson}
      selectedSegmentId={selectedSegmentId}
      onQualitySegmentClick={onQualitySegmentClick}
      isPrototypeQuality={isPrototypeQuality}
      qualitySourceLabels={qualitySourceLabels}
      navigationActive={navigationActive}
      liveLocation={liveLocation}
      followCamera={followCamera}
      followZoom={followZoom}
      onUserMapInteract={onUserMapInteract}
      navigationProgressGeoJson={navigationProgressGeoJson}
      navigationOffRoute={navigationOffRoute}
      recenterNonce={recenterNonce}
    />
  );
}
