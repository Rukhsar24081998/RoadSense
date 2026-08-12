# Nominatim geocoding provider

Isolates Nominatim HTTP usage from RoadSense UI.

## Policy compliance

Public Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/

RoadSense:

- Proxies requests through `/api/geocode/*` so a proper `User-Agent` can be set
- Throttles to about 1 request/second
- Caches identical queries in-process
- Keeps `NOMINATIM_BASE_URL` configurable (switch without a client update)
- Does **not** implement high-volume autocomplete against the public API — UI searches on submit / Enter after the user finishes typing (with debounce safety)

## Modules

| File                            | Role                               |
| ------------------------------- | ---------------------------------- |
| `NominatimGeocodingProvider.ts` | `GeocodingProvider` implementation |
| `mapNominatimResult.ts`         | Response → `Place` mapping         |
| `parseCoordinates.ts`           | Lat/lng validation                 |
| `rateLimiter.ts`                | Serial 1 req/s throttle            |
| `ttlCache.ts`                   | Short TTL response cache           |
