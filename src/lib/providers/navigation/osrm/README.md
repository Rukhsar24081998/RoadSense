# OSRM routing provider

Isolates OSRM HTTP usage from RoadSense UI.

## Endpoint

Default: `https://router.project-osrm.org` (FOSSGIS-sponsored public demo)

Configurable via `OSRM_BASE_URL` so the service can be switched without a client update.

## Policy / limitations

From the [OSRM demo server wiki](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server):

- Reasonable, non-commercial / showcase use only
- Do not exceed **1 request per second**
- **No guarantees** for uptime, latency, or data freshness
- Not suitable for production traffic

RoadSense mitigations:

- Server-side proxy (`/api/route`)
- Identifying `User-Agent`
- ~1 req/s throttle + short TTL cache
- Explicit user-triggered route requests only

## Modules

| File                     | Role                                                 |
| ------------------------ | ---------------------------------------------------- |
| `OsrmRoutingProvider.ts` | `RoutingProvider` implementation                     |
| `mapOsrmRoute.ts`        | Response → `RouteSummary` / `RouteSummary[]` mapping |

## Alternatives (Phase 7)

When `alternatives: true` is requested, the provider sets OSRM `alternatives=2` on a **single** HTTP call and maps all returned routes. Missing alternatives are not an error — RoadSense diversity-filters near-duplicates client-side.
