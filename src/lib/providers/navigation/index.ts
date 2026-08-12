export type {
  GeocodeSearchOptions,
  GeocodingProvider,
  NavigationProvider,
  RouteSearchOptions,
  RoutingProvider,
} from "@/lib/providers/navigation/types";

/**
 * MapLibre map factory: `./maplibre`
 * Nominatim geocoding: `./nominatim` (server) + API proxy
 * OSRM routing: `./osrm` (server) + API proxy
 */
