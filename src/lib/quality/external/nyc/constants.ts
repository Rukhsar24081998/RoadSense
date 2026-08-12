import type { BBox } from "@/lib/quality/external/bbox";
import type { FusionConfig } from "@/types/evidenceFusion";
import { createFusionConfig } from "@/lib/quality/fusion/sourcePriors";

/** Coverage bbox for bundled snapshots (Midtown–Downtown Manhattan / Brooklyn demo extent). */
export const NYC_COVERAGE_BBOX: BBox = [-74.03, 40.68, -73.96, 40.78];

export const NYC_REGION_ID = "nyc";

export const NYC_PAVEMENT_SOURCE_LABEL = "NYC DOT Street Pavement Ratings";
export const NYC_311_SOURCE_LABEL = "NYC 311 Street Condition reports";

export const NYC_PAVEMENT_DATASET_ID = "6yyb-pb25";
export const NYC_311_DATASET_ID = "erm2-nwe9";

export const NYC_PAVEMENT_TRUST = 0.65;
export const NYC_311_TRUST_OPEN = 0.4;
export const NYC_311_TRUST_PENDING = 0.35;

/**
 * Honest product disclosure for NYC real-evidence analyses.
 * Scores are known-portion only; Fair/Poor snapshot ≠ complete inventory.
 */
export const NYC_REAL_DATA_DISCLOSURE =
  "Uses NYC DOT Fair/Poor pavement ratings and NYC 311 reports only where they overlap this route. Journey scores reflect known portions — not a neighborhood rating. Uncovered segments stay unknown. Snapshot is partial, not a complete NYC road inventory.";

export const NYC_COVERAGE_NOTE =
  "Real road-condition evidence from NYC open-data snapshots (demo corridor). Canonical portfolio demo: Grand Central Terminal → SoHo.";

/**
 * Longer freshness windows for municipal survey / civic report evidence.
 * Pavement inspections are often months–years apart; do not treat them like sensor spikes.
 */
export function createNycDatasetFusionConfig(overrides: Partial<FusionConfig> = {}): FusionConfig {
  return createFusionConfig({
    freshnessWindowsDays: {
      fresh: 180,
      recent: 730,
      aging: 1825,
    },
    freshnessFactors: {
      fresh: 1.0,
      recent: 0.75,
      aging: 0.45,
      expired: 0.15,
    },
    ...overrides,
  });
}
