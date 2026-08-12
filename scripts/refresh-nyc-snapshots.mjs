#!/usr/bin/env node
/**
 * Offline refresh for NYC road-condition snapshots.
 * Does NOT run at request time — use manually when refreshing demo data.
 *
 * Usage: node scripts/refresh-nyc-snapshots.mjs
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "../data/datasets/nyc");
const BBOX = [-74.03, 40.68, -73.96, 40.78]; // west,south,east,north
const [west, south, east, north] = BBOX;

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

function simplifyLine(line, maxPoints = 20) {
  const full = line
    .filter((c) => Array.isArray(c) && c.length >= 2)
    .map((c) => [Math.round(Number(c[0]) * 1e7) / 1e7, Math.round(Number(c[1]) * 1e7) / 1e7]);
  if (full.length < 2) return null;
  if (full.length <= maxPoints) return full;
  const step = Math.max(1, Math.floor((full.length - 1) / (maxPoints - 1)));
  const coords = full.filter((_, i) => i % step === 0);
  if (coords[coords.length - 1] !== full[full.length - 1]) {
    coords.push(full[full.length - 1]);
  }
  return coords;
}

const pavementUrl = new URL("https://data.cityofnewyork.us/resource/6yyb-pb25.json");
pavementUrl.searchParams.set(
  "$where",
  `systemrating IS NOT NULL AND inspection IS NOT NULL AND within_box(the_geom, ${north}, ${west}, ${south}, ${east})`,
);
pavementUrl.searchParams.set("$limit", "2000");
pavementUrl.searchParams.set("$order", "inspection DESC");

const potholeUrl = new URL("https://data.cityofnewyork.us/resource/erm2-nwe9.json");
potholeUrl.searchParams.set(
  "$where",
  `complaint_type='Street Condition' AND descriptor='Pothole' AND latitude IS NOT NULL AND longitude IS NOT NULL AND created_date > '2024-06-01T00:00:00' AND within_box(location, ${north}, ${west}, ${south}, ${east})`,
);
potholeUrl.searchParams.set("$limit", "500");
potholeUrl.searchParams.set("$order", "created_date DESC");
potholeUrl.searchParams.set(
  "$select",
  "unique_key,created_date,closed_date,complaint_type,descriptor,status,borough,latitude,longitude,incident_address,street_name",
);

const retrievedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

const rawPavement = await fetchJson(pavementUrl);
const byOft = new Map();
for (const row of rawPavement) {
  const oft = row.oftcode;
  if (!oft) continue;
  const prev = byOft.get(oft);
  if (!prev || String(row.inspection || "") > String(prev.inspection || "")) {
    byOft.set(oft, row);
  }
}

const pavementRecords = [];
for (const row of [...byOft.values()]
  .filter((r) => {
    const rating = Number(r.systemrating);
    return Number.isFinite(rating) && rating >= 1 && rating < 8;
  })
  .sort((a, b) => String(b.inspection || "").localeCompare(String(a.inspection || "")))
  .slice(0, 220)) {
  const geom = row.the_geom;
  if (!geom) continue;
  const iter =
    geom.type === "MultiLineString"
      ? geom.coordinates
      : geom.type === "LineString"
        ? [geom.coordinates]
        : [];
  const lines = [];
  for (const line of iter) {
    const simplified = simplifyLine(line);
    if (simplified) lines.push(simplified);
  }
  if (lines.length === 0) continue;
  pavementRecords.push({
    oftcode: row.oftcode,
    boroughname: row.boroughname,
    onstreetna: row.onstreetna,
    fromstreet: row.fromstreet,
    tostreetna: row.tostreetna,
    systemrating: Math.round(Number(row.systemrating) * 100) / 100,
    inspection: row.inspection,
    lines,
  });
}

const raw311 = await fetchJson(potholeUrl);
const openish = raw311.filter((r) => String(r.status || "").toLowerCase() !== "closed");
const pool = openish.length >= 40 ? openish : raw311;
const potholeRecords = [];
const seen = new Set();
for (const row of pool) {
  const key = String(row.unique_key || "");
  if (!key || seen.has(key) || !row.created_date) continue;
  const lat = Number(row.latitude);
  const lon = Number(row.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  seen.add(key);
  potholeRecords.push({
    unique_key: key,
    created_date: row.created_date,
    closed_date: row.closed_date ?? null,
    complaint_type: row.complaint_type,
    descriptor: row.descriptor,
    status: row.status,
    borough: row.borough,
    latitude: Math.round(lat * 1e7) / 1e7,
    longitude: Math.round(lon * 1e7) / 1e7,
    incident_address: row.incident_address,
    street_name: row.street_name,
  });
  if (potholeRecords.length >= 180) break;
}

mkdirSync(outDir, { recursive: true });

const pavementDoc = {
  schemaVersion: 1,
  datasetId: "6yyb-pb25",
  datasetName: "Street Pavement Ratings",
  agency: "NYC Department of Transportation (DOT)",
  sourceUrl: "https://data.cityofnewyork.us/Transportation/Street-Pavement-Ratings/6yyb-pb25",
  sodaResource: "https://data.cityofnewyork.us/resource/6yyb-pb25.json",
  retrievedAt,
  geographicFilter: {
    name: "manhattan-midtown-downtown-brooklyn-demo",
    bbox: BBOX,
    bboxOrder: "west,south,east,north",
    note: "Demo subset. Fair/Poor only (1 <= systemrating < 8); latest inspection per oftcode.",
  },
  normalizationVersion: "nyc-pavement-1.0.0",
  recordCount: pavementRecords.length,
  records: pavementRecords,
};

const potholesDoc = {
  schemaVersion: 1,
  datasetId: "erm2-nwe9",
  datasetName: "311 Service Requests from 2020 to Present (Street Condition / Pothole filter)",
  agency: "NYC 311 / DOT",
  sourceUrl:
    "https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2020-to-Present/erm2-nwe9",
  sodaResource: "https://data.cityofnewyork.us/resource/erm2-nwe9.json",
  retrievedAt,
  geographicFilter: {
    name: "manhattan-midtown-downtown-brooklyn-demo",
    bbox: BBOX,
    bboxOrder: "west,south,east,north",
    note: "Street Condition + Pothole; created_date >= 2024-06-01; prefers non-closed.",
  },
  normalizationVersion: "nyc-311-pothole-1.0.0",
  recordCount: potholeRecords.length,
  records: potholeRecords,
};

const manifest = {
  regionId: "nyc",
  coverageName: "New York City (demo corridor subset)",
  coverageBbox: BBOX,
  bboxOrder: "west,south,east,north",
  retrievedAt,
  sources: [
    {
      id: "nyc-pavement-ratings",
      datasetId: "6yyb-pb25",
      file: "pavement-ratings.snapshot.json",
      role: "primary",
      recordCount: pavementRecords.length,
    },
    {
      id: "nyc-311-street-condition-pothole",
      datasetId: "erm2-nwe9",
      file: "street-condition-potholes.snapshot.json",
      role: "secondary",
      recordCount: potholeRecords.length,
    },
  ],
  licenseNotes:
    "NYC Open Data FAQ: no restrictions on use of Open Data; NYC.gov Terms of Use and informational disclaimer apply. Attribution: City of New York / NYC DOT / 311. Data provided as-is without warranty.",
  attribution:
    "Contains information from NYC Open Data (Street Pavement Ratings, 311 Service Requests), modified for RoadSense prototype use.",
};

writeFileSync(join(outDir, "pavement-ratings.snapshot.json"), JSON.stringify(pavementDoc));
writeFileSync(join(outDir, "street-condition-potholes.snapshot.json"), JSON.stringify(potholesDoc));
writeFileSync(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(
  `Refreshed NYC snapshots @ ${retrievedAt}: pavement=${pavementRecords.length}, 311=${potholeRecords.length}`,
);
