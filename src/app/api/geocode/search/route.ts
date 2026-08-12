import { NextResponse } from "next/server";

import { nominatimConfig } from "@/lib/config/env";
import { getNominatimGeocodingProvider } from "@/lib/providers/navigation/nominatim";

export const runtime = "nodejs";

/**
 * Server proxy for place search.
 * Keeps Nominatim User-Agent / throttling / caching off the browser.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Number.parseInt(limitParam, 10) : nominatimConfig.defaultLimit;

  if (query.length < 2) {
    return NextResponse.json(
      { error: "Query must be at least 2 characters.", places: [] },
      { status: 400 },
    );
  }

  try {
    const places = await getNominatimGeocodingProvider().searchPlaces(query, {
      limit,
      signal: request.signal,
    });

    return NextResponse.json(
      { places },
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

    console.error("[geocode/search]", error);
    return NextResponse.json(
      { error: "Place search failed. Please try again.", places: [] },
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
