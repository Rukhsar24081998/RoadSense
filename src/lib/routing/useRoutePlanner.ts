"use client";

import { useCallback, useRef, useState } from "react";

import {
  getClientRoutingProvider,
  RouteRequestError,
} from "@/lib/providers/navigation/routing/clientRoutingProvider";
import { filterDiverseRoutes } from "@/lib/routing/filterDiverseRoutes";
import { toRouteOptions } from "@/lib/routing/mapRouteOptions";
import { tripValidationMessage, validateTripEndpoints } from "@/lib/routing/validateTrip";
import type { Place } from "@/types/place";
import type { RouteOption } from "@/types/routeComparison";
import type { RouteSummary } from "@/types/route";

export type RouteStatus = "idle" | "loading" | "success" | "error";

type UseRoutePlannerResult = {
  origin: Place | null;
  destination: Place | null;
  /** Accepted route options after diversity filtering (max 2). */
  options: RouteOption[];
  selectedRouteId: string | null;
  /** Selected route summary (default = fastest). */
  route: RouteSummary | null;
  /** Non-selected option for muted map stroke, if any. */
  alternateRoute: RouteSummary | null;
  status: RouteStatus;
  errorMessage: string | null;
  setOrigin: (place: Place | null) => void;
  setDestination: (place: Place | null) => void;
  requestRoute: () => Promise<void>;
  clearRoute: () => void;
  selectRoute: (routeId: string) => void;
  canRequestRoute: boolean;
};

export function useRoutePlanner(): UseRoutePlannerResult {
  const [origin, setOriginState] = useState<Place | null>(null);
  const [destination, setDestinationState] = useState<Place | null>(null);
  const [options, setOptions] = useState<RouteOption[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [status, setStatus] = useState<RouteStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const provider = getClientRoutingProvider();

  const clearRoute = useCallback(() => {
    abortRef.current?.abort();
    requestIdRef.current += 1;
    setOptions([]);
    setSelectedRouteId(null);
    setStatus("idle");
    setErrorMessage(null);
  }, []);

  const setOrigin = useCallback(
    (place: Place | null) => {
      setOriginState(place);
      clearRoute();
    },
    [clearRoute],
  );

  const setDestination = useCallback(
    (place: Place | null) => {
      setDestinationState(place);
      clearRoute();
    },
    [clearRoute],
  );

  const selectRoute = useCallback((routeId: string) => {
    setSelectedRouteId((current) => {
      if (current === routeId) {
        return current;
      }
      return routeId;
    });
  }, []);

  const validation = validateTripEndpoints(origin, destination);
  const canRequestRoute = validation.ok && status !== "loading";

  const requestRoute = useCallback(async () => {
    const currentValidation = validateTripEndpoints(origin, destination);
    if (!currentValidation.ok) {
      setStatus("error");
      setErrorMessage(tripValidationMessage(currentValidation.reason));
      setOptions([]);
      setSelectedRouteId(null);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;

    setStatus("loading");
    setErrorMessage(null);
    setOptions([]);
    setSelectedRouteId(null);

    try {
      const result = await provider.getRoutesForPlaces(origin!, destination!, {
        signal: controller.signal,
        alternatives: true,
      });

      if (requestId !== requestIdRef.current) {
        return;
      }

      const diverse = filterDiverseRoutes(result.routes);
      const nextOptions = toRouteOptions(diverse, { maxOptions: 2 });
      const fastestId = nextOptions[0]?.id ?? null;

      setOptions(nextOptions);
      setSelectedRouteId(fastestId);
      setStatus("success");
    } catch (error) {
      if (controller.signal.aborted || requestId !== requestIdRef.current) {
        return;
      }

      setOptions([]);
      setSelectedRouteId(null);
      setStatus("error");

      if (error instanceof RouteRequestError) {
        setErrorMessage(error.message);
        return;
      }

      setErrorMessage(error instanceof Error ? error.message : "Routing failed.");
    }
  }, [destination, origin, provider]);

  const selectedOption =
    options.find((option) => option.id === selectedRouteId) ?? options[0] ?? null;
  const route = selectedOption?.summary ?? null;
  const alternateRoute =
    options.find((option) => option.id !== selectedOption?.id)?.summary ?? null;

  // Keep selectedRouteId valid if options change
  const resolvedSelectedId = selectedOption?.id ?? null;

  return {
    origin,
    destination,
    options,
    selectedRouteId: resolvedSelectedId,
    route,
    alternateRoute,
    status,
    errorMessage,
    setOrigin,
    setDestination,
    requestRoute,
    clearRoute,
    selectRoute: (routeId: string) => {
      if (options.some((option) => option.id === routeId)) {
        selectRoute(routeId);
      }
    },
    canRequestRoute,
  };
}
