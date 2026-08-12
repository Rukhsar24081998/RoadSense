import { nominatimConfig } from "@/lib/config/env";
import {
  mapNominatimResult,
  mapNominatimResults,
} from "@/lib/providers/navigation/nominatim/mapNominatimResult";
import { RequestRateLimiter } from "@/lib/providers/navigation/nominatim/rateLimiter";
import { TtlCache } from "@/lib/providers/navigation/nominatim/ttlCache";
import type { NominatimSearchResult } from "@/lib/providers/navigation/nominatim/types";
import type { GeocodingProvider } from "@/lib/providers/navigation/types";
import type { LatLng } from "@/types/geo";
import type { Place } from "@/types/place";

export type NominatimGeocodingProviderOptions = {
  baseUrl?: string;
  userAgent?: string;
  minIntervalMs?: number;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
};

/**
 * Server-side Nominatim geocoding provider.
 *
 * Policy notes (https://operations.osmfoundation.org/policies/nominatim/):
 * - Max ~1 request/second
 * - Identify the app with a valid User-Agent
 * - Cache results; avoid repeated identical queries
 * - Do not build autocomplete against the public API
 * - Keep the endpoint configurable so it can be switched without a client update
 */
export class NominatimGeocodingProvider implements GeocodingProvider {
  readonly id = "nominatim" as const;
  readonly displayName = "Nominatim (OpenStreetMap)";

  private readonly baseUrl: string;
  private readonly userAgent: string;
  private readonly fetchImpl: typeof fetch;
  private readonly rateLimiter: RequestRateLimiter;
  private readonly searchCache: TtlCache<Place[]>;
  private readonly reverseCache: TtlCache<Place | null>;

  constructor(options: NominatimGeocodingProviderOptions = {}) {
    this.baseUrl = (options.baseUrl ?? nominatimConfig.baseUrl).replace(/\/$/, "");
    this.userAgent = options.userAgent ?? nominatimConfig.userAgent;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.rateLimiter = new RequestRateLimiter(
      options.minIntervalMs ?? nominatimConfig.minIntervalMs,
    );
    const ttl = options.cacheTtlMs ?? nominatimConfig.cacheTtlMs;
    this.searchCache = new TtlCache<Place[]>(ttl);
    this.reverseCache = new TtlCache<Place | null>(ttl);
  }

  async searchPlaces(
    query: string,
    options?: { limit?: number; signal?: AbortSignal },
  ): Promise<Place[]> {
    const normalized = query.trim();
    if (normalized.length < 2) {
      return [];
    }

    const limit = clampLimit(options?.limit);
    const cacheKey = `${normalized.toLowerCase()}::${limit}`;
    const cached = this.searchCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const url = new URL(`${this.baseUrl}/search`);
    url.searchParams.set("q", normalized);
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", String(limit));

    const payload = await this.rateLimiter.schedule(() =>
      this.requestJson<NominatimSearchResult[]>(url, options?.signal),
    );

    const places = mapNominatimResults(payload);
    this.searchCache.set(cacheKey, places);
    return places;
  }

  async reverseGeocode(
    coordinates: LatLng,
    options?: { signal?: AbortSignal },
  ): Promise<Place | null> {
    const cacheKey = `${coordinates.lat.toFixed(5)},${coordinates.lng.toFixed(5)}`;
    const cached = this.reverseCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const url = new URL(`${this.baseUrl}/reverse`);
    url.searchParams.set("lat", String(coordinates.lat));
    url.searchParams.set("lon", String(coordinates.lng));
    url.searchParams.set("format", "json");
    url.searchParams.set("addressdetails", "1");

    const payload = await this.rateLimiter.schedule(() =>
      this.requestJson<NominatimSearchResult | { error?: string }>(url, options?.signal),
    );

    if ("error" in payload && payload.error) {
      this.reverseCache.set(cacheKey, null);
      return null;
    }

    const place = mapNominatimResult(payload as NominatimSearchResult);
    this.reverseCache.set(cacheKey, place);
    return place;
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

    if (!response.ok) {
      throw new Error(`Nominatim request failed (${response.status})`);
    }

    return (await response.json()) as T;
  }
}

function clampLimit(limit: number | undefined): number {
  const value = limit ?? nominatimConfig.defaultLimit;
  return Math.min(Math.max(1, Math.floor(value)), nominatimConfig.maxLimit);
}

let sharedProvider: NominatimGeocodingProvider | null = null;

export function getNominatimGeocodingProvider(): NominatimGeocodingProvider {
  if (!sharedProvider) {
    sharedProvider = new NominatimGeocodingProvider();
  }
  return sharedProvider;
}
