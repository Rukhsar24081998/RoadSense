import type {
  GeolocationFix,
  GeolocationProvider,
  GeolocationWatchError,
  GeolocationWatchHandlers,
  GeolocationWatchOptions,
} from "@/lib/providers/geolocation/types";

function mapPositionError(error: GeolocationPositionError): GeolocationWatchError {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return {
        kind: "permission_denied",
        message: "Location permission denied. Allow location access to use your current position.",
      };
    case error.POSITION_UNAVAILABLE:
      return {
        kind: "unavailable",
        message: "Location unavailable. Check GPS or network and try again.",
      };
    case error.TIMEOUT:
      return {
        kind: "timeout",
        message: "Location timed out. Try again near a window or with a stronger GPS signal.",
      };
    default:
      return {
        kind: "unavailable",
        message: "Location unavailable. Please try again.",
      };
  }
}

function toFix(position: GeolocationPosition): GeolocationFix {
  return {
    coordinates: {
      lon: position.coords.longitude,
      lat: position.coords.latitude,
    },
    accuracyMeters:
      typeof position.coords.accuracy === "number" && Number.isFinite(position.coords.accuracy)
        ? position.coords.accuracy
        : null,
    timestampMs: position.timestamp,
  };
}

function toPositionOptions(options?: GeolocationWatchOptions): PositionOptions {
  return {
    enableHighAccuracy: options?.enableHighAccuracy ?? true,
    maximumAge: options?.maximumAgeMs ?? 2_000,
    timeout: options?.timeoutMs ?? 15_000,
  };
}

/**
 * Browser Geolocation API adapter.
 * Planning uses getCurrentPosition; Navigation Mode uses watchPosition.
 */
export class BrowserGeolocationProvider implements GeolocationProvider {
  isSupported(): boolean {
    return typeof navigator !== "undefined" && "geolocation" in navigator;
  }

  getCurrentPosition(options?: GeolocationWatchOptions): Promise<GeolocationFix> {
    return new Promise((resolve, reject) => {
      if (!this.isSupported()) {
        reject({
          kind: "unsupported",
          message: "Geolocation is not supported in this browser.",
        } satisfies GeolocationWatchError);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve(toFix(position));
        },
        (error) => {
          reject(mapPositionError(error));
        },
        toPositionOptions(options),
      );
    });
  }

  watch(handlers: GeolocationWatchHandlers, options?: GeolocationWatchOptions): () => void {
    if (!this.isSupported()) {
      handlers.onError({
        kind: "unsupported",
        message: "Geolocation is not supported in this browser.",
      });
      return () => {};
    }

    const id = navigator.geolocation.watchPosition(
      (position) => {
        handlers.onFix(toFix(position));
      },
      (error) => {
        handlers.onError(mapPositionError(error));
      },
      toPositionOptions(options),
    );

    return () => {
      navigator.geolocation.clearWatch(id);
    };
  }
}

export function createBrowserGeolocationProvider(): GeolocationProvider {
  return new BrowserGeolocationProvider();
}

export function isGeolocationWatchError(error: unknown): error is GeolocationWatchError {
  return (
    typeof error === "object" &&
    error !== null &&
    "kind" in error &&
    typeof (error as GeolocationWatchError).kind === "string" &&
    "message" in error
  );
}
