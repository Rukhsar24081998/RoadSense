import type { LonLat } from "@/types/geo";

/**
 * Platform-agnostic location provider.
 * Browser prototype uses Geolocation API; native can replace later.
 */
export type GeolocationFix = {
  coordinates: LonLat;
  accuracyMeters: number | null;
  timestampMs: number;
};

export type GeolocationWatchError =
  | { kind: "permission_denied"; message: string }
  | { kind: "unavailable"; message: string }
  | { kind: "timeout"; message: string }
  | { kind: "unsupported"; message: string };

export type GeolocationWatchHandlers = {
  onFix: (fix: GeolocationFix) => void;
  onError: (error: GeolocationWatchError) => void;
};

export type GeolocationWatchOptions = {
  enableHighAccuracy?: boolean;
  maximumAgeMs?: number;
  timeoutMs?: number;
};

export interface GeolocationProvider {
  isSupported(): boolean;
  /**
   * One-shot current position for Planning ("Use my current location").
   * Permission is requested by the platform on first call.
   */
  getCurrentPosition(options?: GeolocationWatchOptions): Promise<GeolocationFix>;
  /**
   * Continuous watch for Navigation Mode. Returns a stop function.
   */
  watch(handlers: GeolocationWatchHandlers, options?: GeolocationWatchOptions): () => void;
}

export type { LonLat };
