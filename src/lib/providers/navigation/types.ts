import type { Place } from "@/types/place";
import type { LatLng } from "@/types/geo";
import type { RouteRequest, RouteResult } from "@/types/route";

/**
 * Navigation / mapping provider interface.
 *
 * UI and route logic depend on this contract — not on MapLibre/OSRM/Nominatim SDK types.
 */
export type GeocodeSearchOptions = {
  limit?: number;
  signal?: AbortSignal;
};

export type RouteSearchOptions = {
  signal?: AbortSignal;
};

export interface GeocodingProvider {
  searchPlaces(query: string, options?: GeocodeSearchOptions): Promise<Place[]>;
  reverseGeocode(coordinates: LatLng, options?: { signal?: AbortSignal }): Promise<Place | null>;
}

export interface RoutingProvider {
  getRoutes(request: RouteRequest, options?: RouteSearchOptions): Promise<RouteResult>;
}

/**
 * Combined navigation surface for the MVP.
 * Map rendering stays in map-specific modules; this covers search + routing data.
 */
export interface NavigationProvider extends GeocodingProvider, RoutingProvider {
  /** Open mapping stack: MapLibre + Nominatim + OSRM (phased). */
  readonly id: "open-stack";
  readonly displayName: string;
}
