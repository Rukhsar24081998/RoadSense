import { createCoverageAwareRoadQualityProvider } from "../src/lib/providers/roadQuality/coverageAwareProvider";

async function main() {
  const provider = createCoverageAwareRoadQualityProvider();

  const nyc = [
    { lon: -73.9857, lat: 40.7484 },
    { lon: -73.9903, lat: 40.7359 },
    { lon: -73.9969, lat: 40.7061 },
    { lon: -73.99, lat: 40.693 },
  ];
  const bokaro = [
    { lon: 86.1511, lat: 23.6693 },
    { lon: 86.1842, lat: 23.3441 },
  ];

  const a = await provider.analyzeRoute({ routeId: "nyc", geometry: nyc, distanceMeters: 8000 });
  const b = await provider.analyzeRoute({
    routeId: "bokaro",
    geometry: bokaro,
    distanceMeters: 40000,
  });

  console.log(
    JSON.stringify(
      {
        nyc: {
          isPrototype: a.isPrototype,
          observations: a.observations.length,
          score: a.score,
          band: a.band,
          knownMeters: a.goodLengthMeters + a.moderateLengthMeters + a.poorLengthMeters,
          unknownMeters: a.unknownLengthMeters,
          sources: a.sources.map((s) => s.label),
          sample: a.observations.slice(0, 3).map((o) => ({
            id: o.id,
            kind: o.kind,
            observedAt: o.observedAt.slice(0, 10),
            isPrototype: o.isPrototype,
            sourceKind: o.sourceKind,
          })),
        },
        bokaro: {
          isPrototype: b.isPrototype,
          observations: b.observations.length,
          datasetObservations: b.observations.filter((o) => o.sourceKind === "dataset").length,
          score: b.score,
        },
      },
      null,
      2,
    ),
  );
}

void main();
