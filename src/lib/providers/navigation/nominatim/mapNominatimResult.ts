import { parseLatLng } from "@/lib/providers/navigation/nominatim/parseCoordinates";
import type { NominatimSearchResult } from "@/lib/providers/navigation/nominatim/types";
import type { Place } from "@/types/place";

function primaryLabel(result: NominatimSearchResult): string {
  if (result.name && result.name.trim().length > 0) {
    return result.name.trim();
  }

  const address = result.address;
  const candidate =
    address?.city ||
    address?.town ||
    address?.village ||
    address?.municipality ||
    address?.county ||
    result.display_name.split(",")[0];

  return (candidate ?? result.display_name).trim();
}

function buildContext(result: NominatimSearchResult): string | undefined {
  const address = result.address;
  if (!address) {
    const parts = result.display_name.split(",").map((part) => part.trim());
    if (parts.length <= 1) {
      return undefined;
    }
    return parts.slice(1).join(", ");
  }

  const label = primaryLabel(result).toLowerCase();
  const locality =
    address.city || address.town || address.village || address.municipality || address.suburb;
  const parts = [
    locality && locality.trim().toLowerCase() !== label ? locality : null,
    address.state || address.state_district || address.region,
    address.country,
  ].filter((part): part is string => Boolean(part && part.trim()));

  if (parts.length === 0) {
    const fallback = result.display_name.split(",").map((part) => part.trim());
    return fallback.length > 1 ? fallback.slice(1).join(", ") : undefined;
  }

  return parts.join(", ");
}

/**
 * Convert Nominatim bounding box [south, north, west, east]
 * into Place bbox [west, south, east, north].
 */
export function mapNominatimBoundingBox(
  boundingbox: NominatimSearchResult["boundingbox"],
): Place["bbox"] | undefined {
  if (!boundingbox || boundingbox.length !== 4) {
    return undefined;
  }

  const south = Number.parseFloat(boundingbox[0]);
  const north = Number.parseFloat(boundingbox[1]);
  const west = Number.parseFloat(boundingbox[2]);
  const east = Number.parseFloat(boundingbox[3]);

  if (![south, north, west, east].every(Number.isFinite)) {
    return undefined;
  }

  return [west, south, east, north];
}

export function mapNominatimResult(result: NominatimSearchResult): Place | null {
  const coordinates = parseLatLng(result.lat, result.lon);
  if (!coordinates) {
    return null;
  }

  const osmKey =
    result.osm_type && result.osm_id !== undefined
      ? `${result.osm_type}:${result.osm_id}`
      : `place:${result.place_id}`;

  return {
    id: `nominatim:${osmKey}`,
    label: primaryLabel(result),
    coordinates,
    context: buildContext(result),
    country: result.address?.country,
    region: result.address?.state || result.address?.state_district || result.address?.region,
    bbox: mapNominatimBoundingBox(result.boundingbox),
    source: "nominatim",
  };
}

export function mapNominatimResults(results: NominatimSearchResult[]): Place[] {
  return results
    .map((result) => mapNominatimResult(result))
    .filter((place): place is Place => place !== null);
}
