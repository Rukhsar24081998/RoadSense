import { NextResponse } from "next/server";

import {
  getOsrmRoutingProvider,
  OsrmNoRouteError,
  OsrmProviderError,
} from "@/lib/providers/navigation/osrm";
import { validateTripEndpoints, tripValidationMessage } from "@/lib/routing/validateTrip";
import type { Place } from "@/types/place";
import type { RouteSummary } from "@/types/route";

export const runtime = "nodejs";

type RouteApiBody = {
  origin?: Place;
  destination?: Place;
  /** Request OSRM alternatives in a single call (default true). */
  alternatives?: boolean;
};

type RouteApiSuccess = {
  routes: RouteSummary[];
};

type RouteApiError = {
  error: string;
  code?: string;
};

/**
 * Server proxy for driving routes (optionally with alternatives).
 * Keeps OSRM User-Agent / throttling / caching off the browser.
 */
export async function POST(request: Request) {
  let body: RouteApiBody;

  try {
    body = (await request.json()) as RouteApiBody;
  } catch {
    return NextResponse.json<RouteApiError>(
      { error: "Invalid JSON body.", code: "BadRequest" },
      { status: 400 },
    );
  }

  const origin = body.origin ?? null;
  const destination = body.destination ?? null;
  const alternatives = body.alternatives !== false;
  const validation = validateTripEndpoints(origin, destination);

  if (!validation.ok) {
    return NextResponse.json<RouteApiError>(
      { error: tripValidationMessage(validation.reason), code: validation.reason },
      { status: 400 },
    );
  }

  try {
    const result = await getOsrmRoutingProvider().getRoutesForPlaces(
      {
        request: {
          origin: origin!.coordinates,
          destination: destination!.coordinates,
          alternatives,
        },
        origin: origin!,
        destination: destination!,
      },
      { signal: request.signal },
    );

    return NextResponse.json<RouteApiSuccess>(
      { routes: result.routes },
      {
        headers: {
          "Cache-Control": "private, max-age=60",
        },
      },
    );
  } catch (error) {
    if (isAbortError(error)) {
      return new NextResponse(null, { status: 499 });
    }

    if (error instanceof OsrmNoRouteError) {
      return NextResponse.json<RouteApiError>(
        { error: error.message, code: "NoRoute" },
        { status: 404 },
      );
    }

    if (error instanceof OsrmProviderError) {
      const status = error.code === "RateLimited" ? 429 : 502;
      return NextResponse.json<RouteApiError>(
        { error: error.message, code: error.code },
        { status },
      );
    }

    console.error("[route]", error);
    return NextResponse.json<RouteApiError>(
      { error: "Routing failed. Please try again.", code: "ProviderError" },
      { status: 502 },
    );
  }
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}
