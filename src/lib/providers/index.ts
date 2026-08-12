import { createCoverageAwareRoadQualityProvider } from "@/lib/providers/roadQuality/coverageAwareProvider";
import type { RoadQualityProvider } from "@/lib/providers/roadQuality";
import { getClientGeocodingProvider } from "@/lib/providers/navigation/geocoding/clientGeocodingProvider";
import { getClientRoutingProvider } from "@/lib/providers/navigation/routing/clientRoutingProvider";
import type { GeocodingProvider, RoutingProvider } from "@/lib/providers/navigation/types";

/**
 * Composition root for provider wiring.
 *
 * Layering:
 *   UI → Navigation / Route Logic → Provider Interfaces → External Providers / Data
 *
 * Road quality: NYC snapshot evidence when the route intersects NYC coverage;
 * otherwise prototype fixtures (explicitly labelled).
 */

export function getRoadQualityProvider(): RoadQualityProvider {
  return createCoverageAwareRoadQualityProvider();
}

export function getGeocodingProvider(): GeocodingProvider {
  return getClientGeocodingProvider();
}

export function getRoutingProvider(): RoutingProvider {
  return getClientRoutingProvider();
}
