import type { RoutingProvider, RouteSearchOptions } from "@/lib/providers/navigation/types";
import type { Place } from "@/types/place";
import type { RouteRequest, RouteResult, RouteSummary } from "@/types/route";

type RouteApiSuccess = {
  routes?: RouteSummary[];
  /** Legacy singular field — accepted if present. */
  route?: RouteSummary;
};

type RouteApiError = {
  error?: string;
  code?: string;
};

export type ClientRouteOptions = RouteSearchOptions & {
  alternatives?: boolean;
};

/**
 * Browser-facing routing adapter.
 * Calls RoadSense's route API so UI never talks to OSRM directly.
 */
export class ClientRoutingProvider implements RoutingProvider {
  readonly id = "roadsense-route-api" as const;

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

    return this.getRoutesForPlaces(origin, destination, {
      ...options,
      alternatives: request.alternatives,
    });
  }

  async getRoutesForPlaces(
    origin: Place,
    destination: Place,
    options?: ClientRouteOptions,
  ): Promise<RouteResult> {
    const response = await fetch("/api/route", {
      method: "POST",
      signal: options?.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        origin,
        destination,
        alternatives: options?.alternatives !== false,
      }),
    });

    const payload = (await response.json()) as RouteApiSuccess & RouteApiError;

    if (!response.ok) {
      throw new RouteRequestError(
        payload.error ?? `Routing failed (${response.status})`,
        payload.code ?? `HTTP_${response.status}`,
      );
    }

    const routes =
      payload.routes && payload.routes.length > 0
        ? payload.routes
        : payload.route
          ? [payload.route]
          : [];

    if (routes.length === 0) {
      throw new RouteRequestError("Routing response was empty.", "EmptyResponse");
    }

    return { routes };
  }

  /** Phase 3 compatibility — returns the fastest route. */
  async getRouteForPlaces(
    origin: Place,
    destination: Place,
    options?: ClientRouteOptions,
  ): Promise<RouteSummary> {
    const { routes } = await this.getRoutesForPlaces(origin, destination, options);
    const route = routes[0];
    if (!route) {
      throw new RouteRequestError("Routing response was empty.", "EmptyResponse");
    }
    return route;
  }
}

export class RouteRequestError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = "RouteRequestError";
    this.code = code;
  }
}

let clientProvider: ClientRoutingProvider | null = null;

export function getClientRoutingProvider(): ClientRoutingProvider {
  if (!clientProvider) {
    clientProvider = new ClientRoutingProvider();
  }
  return clientProvider;
}
