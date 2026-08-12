import { readEnv } from "@/lib/config/readEnv";

/**
 * Centralized environment access.
 * Public values use the NEXT_PUBLIC_ prefix so they can be read in the browser.
 * Secrets must never use NEXT_PUBLIC_ and must never be committed.
 *
 * MapLibre + OpenFreeMap require no API key.
 * Nominatim public API requires identification (User-Agent), not a secret key.
 */

export const env = {
  appName: readEnv("NEXT_PUBLIC_APP_NAME", "RoadSense"),
  appEnv: readEnv("NEXT_PUBLIC_APP_ENV", "development"),
} as const;

/** Server-only Nominatim configuration (safe defaults for a portfolio prototype). */
export const nominatimConfig = {
  /**
   * Configurable so the service can be switched without a client software update
   * (Nominatim usage policy requirement for apps).
   */
  baseUrl: readEnv("NOMINATIM_BASE_URL", "https://nominatim.openstreetmap.org"),
  /**
   * Must identify this application. Stock HTTP-library User-Agents are rejected.
   * @see https://operations.osmfoundation.org/policies/nominatim/
   */
  userAgent: readEnv(
    "NOMINATIM_USER_AGENT",
    "RoadSense/0.1 (portfolio prototype; https://github.com/rukhsarkhan/RoadSense)",
  ),
  /** Soft client/server throttle target — policy max is 1 request/second. */
  minIntervalMs: Number(readEnv("NOMINATIM_MIN_INTERVAL_MS", "1100")),
  cacheTtlMs: Number(readEnv("NOMINATIM_CACHE_TTL_MS", "300000")),
  defaultLimit: Number(readEnv("NOMINATIM_DEFAULT_LIMIT", "5")),
  maxLimit: 10,
} as const;

/**
 * Server-only OSRM configuration.
 * Public demo server is for low-volume non-commercial prototype use only
 * (≤ ~1 req/s; no uptime/SLA guarantees).
 * @see https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server
 */
export const osrmConfig = {
  baseUrl: readEnv("OSRM_BASE_URL", "https://router.project-osrm.org"),
  profile: readEnv("OSRM_PROFILE", "driving"),
  userAgent: readEnv(
    "OSRM_USER_AGENT",
    "RoadSense/0.1 (portfolio prototype; https://github.com/rukhsarkhan/RoadSense)",
  ),
  minIntervalMs: Number(readEnv("OSRM_MIN_INTERVAL_MS", "1100")),
  cacheTtlMs: Number(readEnv("OSRM_CACHE_TTL_MS", "300000")),
} as const;
