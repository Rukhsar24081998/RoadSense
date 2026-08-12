/**
 * Nominatim JSON search / reverse response shapes (subset).
 * @see https://nominatim.org/release-docs/latest/api/Output/
 */

export type NominatimAddress = {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
  state_district?: string;
  region?: string;
  country?: string;
  country_code?: string;
  [key: string]: string | undefined;
};

export type NominatimSearchResult = {
  place_id: number;
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  address?: NominatimAddress;
  /**
   * Nominatim order: [south, north, west, east] (strings).
   */
  boundingbox?: [string, string, string, string];
};
