import type { GeocodingProvider } from "@/lib/providers/navigation/types";
import type { LatLng } from "@/types/geo";
import type { Place } from "@/types/place";

type SearchApiResponse = {
  places?: Place[];
  error?: string;
};

/**
 * Browser-facing geocoding adapter.
 * Calls RoadSense's geocode API so UI never talks to Nominatim directly.
 */
export class ClientGeocodingProvider implements GeocodingProvider {
  readonly id = "roadsense-geocode-api" as const;

  async searchPlaces(
    query: string,
    options?: { limit?: number; signal?: AbortSignal },
  ): Promise<Place[]> {
    const params = new URLSearchParams({ q: query.trim() });
    if (options?.limit) {
      params.set("limit", String(options.limit));
    }

    const response = await fetch(`/api/geocode/search?${params.toString()}`, {
      method: "GET",
      signal: options?.signal,
      headers: { Accept: "application/json" },
    });

    const payload = (await response.json()) as SearchApiResponse;

    if (!response.ok) {
      throw new Error(payload.error ?? `Search failed (${response.status})`);
    }

    return payload.places ?? [];
  }

  async reverseGeocode(
    coordinates: LatLng,
    options?: { signal?: AbortSignal },
  ): Promise<Place | null> {
    const params = new URLSearchParams({
      lat: String(coordinates.lat),
      lng: String(coordinates.lng),
    });

    const response = await fetch(`/api/geocode/reverse?${params.toString()}`, {
      method: "GET",
      signal: options?.signal,
      headers: { Accept: "application/json" },
    });

    const payload = (await response.json()) as { place?: Place | null; error?: string };

    if (!response.ok) {
      throw new Error(payload.error ?? `Reverse geocode failed (${response.status})`);
    }

    return payload.place ?? null;
  }
}

let clientProvider: ClientGeocodingProvider | null = null;

export function getClientGeocodingProvider(): GeocodingProvider {
  if (!clientProvider) {
    clientProvider = new ClientGeocodingProvider();
  }
  return clientProvider;
}
