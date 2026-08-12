import { NextResponse } from "next/server";

import { getNominatimGeocodingProvider } from "@/lib/providers/navigation/nominatim";

export const runtime = "nodejs";

/**
 * Server proxy for reverse geocoding.
 * Keeps Nominatim User-Agent / throttling / caching off the browser.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number.parseFloat(searchParams.get("lat") ?? "");
  const lng = Number.parseFloat(searchParams.get("lng") ?? "");

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { error: "Valid lat and lng query parameters are required.", place: null },
      { status: 400 },
    );
  }

  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json(
      { error: "Coordinates are out of range.", place: null },
      { status: 400 },
    );
  }

  try {
    const place = await getNominatimGeocodingProvider().reverseGeocode(
      { lat, lng },
      { signal: request.signal },
    );

    return NextResponse.json(
      { place },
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

    console.error("[geocode/reverse]", error);
    return NextResponse.json(
      { error: "Could not look up that location. Please try again.", place: null },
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
