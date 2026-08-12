/**
 * Shared geospatial primitives.
 * Coordinates use WGS84 (EPSG:4326): longitude, latitude in degrees.
 */

export type LonLat = {
  lon: number;
  lat: number;
};

export type LatLng = {
  lat: number;
  lng: number;
};

/** Encoded or decoded route geometry placeholder for later phases. */
export type LineStringCoordinates = LonLat[];
