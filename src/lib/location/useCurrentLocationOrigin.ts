"use client";

import { useCallback, useRef, useState } from "react";

import {
  createCurrentLocationPlace,
  formatGeolocationUserMessage,
} from "@/lib/location/createCurrentLocationPlace";
import {
  createBrowserGeolocationProvider,
  isGeolocationWatchError,
  type GeolocationProvider,
} from "@/lib/providers/geolocation";
import { getClientGeocodingProvider } from "@/lib/providers/navigation/geocoding/clientGeocodingProvider";
import type { Place } from "@/types/place";

export type CurrentLocationStatus = "idle" | "loading" | "success" | "error";

type UseCurrentLocationOriginArgs = {
  onOrigin: (place: Place) => void;
  geolocation?: GeolocationProvider;
};

/**
 * Planning-mode one-shot current location → Place origin.
 * Reuses BrowserGeolocationProvider + server Nominatim reverse (no direct browser Nominatim).
 */
export function useCurrentLocationOrigin({ onOrigin, geolocation }: UseCurrentLocationOriginArgs) {
  const providerRef = useRef(geolocation ?? createBrowserGeolocationProvider());
  const [status, setStatus] = useState<CurrentLocationStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const useCurrentLocation = useCallback(async () => {
    setStatus("loading");
    setErrorMessage(null);

    const provider = providerRef.current;
    if (!provider.isSupported()) {
      const message = formatGeolocationUserMessage({
        kind: "unsupported",
        message: "Geolocation is not supported in this browser.",
      });
      setStatus("error");
      setErrorMessage(message);
      return;
    }

    try {
      const fix = await provider.getCurrentPosition({
        enableHighAccuracy: true,
        maximumAgeMs: 10_000,
        timeoutMs: 15_000,
      });

      let reversePlace: Place | null = null;
      try {
        reversePlace = await getClientGeocodingProvider().reverseGeocode({
          lat: fix.coordinates.lat,
          lng: fix.coordinates.lon,
        });
      } catch {
        // Reverse is best-effort; coordinates alone still make a valid origin.
        reversePlace = null;
      }

      const place = createCurrentLocationPlace(fix, reversePlace);
      onOrigin(place);
      setStatus("success");
    } catch (error) {
      const message = isGeolocationWatchError(error)
        ? formatGeolocationUserMessage(error)
        : "Could not use your current location. Search for a starting point instead.";
      setStatus("error");
      setErrorMessage(message);
    }
  }, [onOrigin]);

  return {
    status,
    errorMessage,
    useCurrentLocation,
    clearError: () => {
      setErrorMessage(null);
      if (status === "error") {
        setStatus("idle");
      }
    },
  };
}
