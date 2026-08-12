import type { LonLat } from "@/types/geo";
import type { JourneyQualitySection } from "@/types/journeyQuality";
import type { RoadQualityBand, RoadSegment } from "@/types/roadQuality";

export type NavigationMode = "planning" | "navigating";

export type GeolocationPermissionState =
  "unknown" | "prompting" | "granted" | "denied" | "unavailable";

export type NavigationPosition = {
  coordinates: LonLat;
  /** Horizontal accuracy in meters when provided by the platform. */
  accuracyMeters: number | null;
  timestampMs: number;
};

export type RouteProgress = {
  /** Distance along the route using the OSRM meter axis. */
  progressMeters: number;
  remainingMeters: number;
  /** Fraction 0–1 along the route. */
  fraction: number;
  /** Distance from GPS fix to the route polyline (meters). */
  distanceToRouteMeters: number;
  snappedPoint: LonLat;
  currentSegment: RoadSegment | null;
  currentSegmentId: string | null;
};

export type NavigationAlertSeverity = "primary" | "secondary";

export type NavigationAlert = {
  sectionId: string;
  band: Extract<RoadQualityBand, "poor" | "moderate">;
  severity: NavigationAlertSeverity;
  fromMeters: number;
  toMeters: number;
  lengthMeters: number;
  /** Meters from current progress to section start (ahead). */
  distanceAheadMeters: number;
  message: string;
};

export type NavigationDegradedReason =
  "permission_denied" | "unavailable" | "poor_accuracy" | "off_route" | "no_route" | null;

export type NavigationSessionSnapshot = {
  mode: NavigationMode;
  position: NavigationPosition | null;
  progress: RouteProgress | null;
  alert: NavigationAlert | null;
  isOffRoute: boolean;
  degradedReason: NavigationDegradedReason;
  permission: GeolocationPermissionState;
  remainingMeters: number | null;
  arrived: boolean;
};

/** Memory key for a section+band alert within one journey. */
export function alertMemoryKey(sectionId: string, band: string): string {
  return `${sectionId}:${band}`;
}

export type LookAheadSection = Pick<
  JourneyQualitySection,
  "id" | "band" | "fromMeters" | "toMeters" | "lengthMeters"
>;
