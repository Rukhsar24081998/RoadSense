import { osrmConfig } from "@/lib/config/env";
import {
  mapOsrmRoutes,
  OsrmNoRouteError,
  OsrmProviderError,
  type OsrmRouteResponse,
} from "@/lib/providers/navigation/osrm/mapOsrmRoute";
import { RequestRateLimiter } from "@/lib/providers/navigation/nominatim/rateLimiter";
import { TtlCache } from "@/lib/providers/navigation/nominatim/ttlCache";
import type { RoutingProvider, RouteSearchOptions } from "@/lib/providers/navigation/types";
import type { Place } from "@/types/place";
import type { RouteRequest, RouteResult, RouteSummary } from "@/types/route";

export type OsrmRoutingProviderOptions = {
  baseUrl?: string;
  profile?: string;
  userAgent?: string;
  minIntervalMs?: number;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
};

type RouteLookup = {
  request: RouteRequest;
  origin: Place;
  destination: Place;
};

/**
 * Server-side OSRM routing provider.
 *
 * Public demo endpoint policy (router.project-osrm.org):
 * - Reasonable, non-commercial / showcase use
 * - Do not exceed ~1 request per second
 * - No uptime, latency, or freshness guarantees
 * - Identify the application via User-Agent
 */
export class OsrmRoutingProvider implements RoutingProvider {
  readonly id = "osrm" as const;
  readonly displayName = "OSRM";

  private readonly baseUrl: string;
  private readonly profile: string;
  private readonly userAgent: string;
  private readonly fetchImpl: typeof fetch;
  private readonly rateLimiter: RequestRateLimiter;
  private readonly cache: TtlCache<RouteSummary[]>;

  constructor(options: OsrmRoutingProviderOptions = {}) {
    this.baseUrl = (options.baseUrl ?? osrmConfig.baseUrl).replace(/\/$/, "");
    this.profile = options.profile ?? osrmConfig.profile;
    this.userAgent = options.userAgent ?? osrmConfig.userAgent;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.rateLimiter = new RequestRateLimiter(options.minIntervalMs ?? osrmConfig.minIntervalMs);
    this.cache = new TtlCache<RouteSummary[]>(options.cacheTtlMs ?? osrmConfig.cacheTtlMs);
  }

  async getRoutes(request: RouteRequest, options?: RouteSearchOptions): Promise<RouteResult> {
    const origin: Place = {
      id: `coord:${request.origin.lat},${request.origin.lng}`,
      label: "Origin",
      coordinates: request.origin,
      source: "nominatim",
    };
    const destination: Place = {
      id: `coord:${request.destination.lat},${request.destination.lng}`,
      label: "Destination",
      coordinates: request.destination,
      source: "nominatim",
    };

    return this.getRoutesForPlaces({ request, origin, destination }, options);
  }

  /**
   * Fetch one or more routes in a single OSRM request.
   * When `request.alternatives` is true, requests `alternatives=2` (primary + one alt).
   */
  async getRoutesForPlaces(
    lookup: RouteLookup,
    options?: RouteSearchOptions,
  ): Promise<RouteResult> {
    const cacheKey = buildCacheKey(lookup.request);
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return {
        routes: cached.map((route) => ({
          ...route,
          origin: lookup.origin,
          destination: lookup.destination,
        })),
      };
    }

    const { origin, destination } = lookup.request;
    const coordinates = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
    const url = new URL(`${this.baseUrl}/route/v1/${this.profile}/${coordinates}`);
    url.searchParams.set("overview", "full");
    url.searchParams.set("geometries", "geojson");
    // Turn-by-turn for Navigation Mode (mapped onto RouteSummary.steps; never invented).
    url.searchParams.set("steps", "true");
    // Cap alternatives to limit payload size on the public demo (design §14).
    url.searchParams.set("alternatives", lookup.request.alternatives ? "2" : "false");

    const payload = await this.rateLimiter.schedule(() =>
      this.requestJson<OsrmRouteResponse>(url, options?.signal),
    );

    const routes = mapOsrmRoutes({
      response: payload,
      origin: lookup.origin,
      destination: lookup.destination,
    });

    this.cache.set(cacheKey, routes);
    return { routes };
  }

  /** Phase 3 compatibility — returns the fastest mapped route. */
  async getRouteForPlaces(
    lookup: RouteLookup,
    options?: RouteSearchOptions,
  ): Promise<RouteSummary> {
    const { routes } = await this.getRoutesForPlaces(lookup, options);
    const route = routes[0];
    if (!route) {
      throw new OsrmNoRouteError("No route found between these places.");
    }
    return route;
  }

  private async requestJson<T>(url: URL, signal?: AbortSignal): Promise<T> {
    const response = await this.fetchImpl(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": this.userAgent,
      },
      signal,
    });

    if (response.status === 429) {
      throw new OsrmProviderError(
        "Routing rate limit exceeded. Please wait and retry.",
        "RateLimited",
      );
    }

    if (!response.ok) {
      throw new OsrmProviderError(
        `OSRM request failed (${response.status}).`,
        `HTTP_${response.status}`,
      );
    }

    return (await response.json()) as T;
  }
}

function buildCacheKey(request: RouteRequest): string {
  const round = (value: number) => value.toFixed(5);
  return [
    round(request.origin.lat),
    round(request.origin.lng),
    round(request.destination.lat),
    round(request.destination.lng),
    request.alternatives ? "alt" : "single",
    "steps",
  ].join(":");
}

let sharedProvider: OsrmRoutingProvider | null = null;

export function getOsrmRoutingProvider(): OsrmRoutingProvider {
  if (!sharedProvider) {
    sharedProvider = new OsrmRoutingProvider();
  }
  return sharedProvider;
}

export { OsrmNoRouteError, OsrmProviderError };
