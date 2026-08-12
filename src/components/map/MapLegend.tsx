"use client";

import { QUALITY_BAND_COLORS } from "@/lib/providers/navigation/maplibre/qualityOverlay";

type MapLegendProps = {
  /** Clarify that colors describe the planned route, not live GPS surroundings. */
  selectedRouteOnly?: boolean;
};

/**
 * Compact map-corner legend for the full RoadSense quality vocabulary.
 * Always lists Good / Moderate / Poor / Unknown — never viewport-filtered.
 */
export function MapLegend({ selectedRouteOnly = false }: MapLegendProps) {
  const items = [
    { label: "Good", color: QUALITY_BAND_COLORS.good },
    { label: "Moderate", color: QUALITY_BAND_COLORS.moderate },
    { label: "Poor", color: QUALITY_BAND_COLORS.poor },
    { label: "Unknown", color: QUALITY_BAND_COLORS.unknown },
  ] as const;

  return (
    <div
      className="border-rs-border/70 bg-rs-panel/90 pointer-events-auto rounded-lg border px-2.5 py-2 shadow-md backdrop-blur-md"
      aria-label="Road quality legend"
    >
      <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">
        {selectedRouteOnly ? "Selected route quality" : "Road quality"}
      </p>
      <ul className="mt-1.5 space-y-1">
        {items.map((item) => (
          <li key={item.label} className="text-rs-fg flex items-center gap-2 text-[11px]">
            <span
              className="inline-block h-1.5 w-5 rounded-sm"
              style={{ backgroundColor: item.color }}
              aria-hidden
            />
            {item.label}
          </li>
        ))}
      </ul>
      <p className="text-rs-muted mt-1.5 max-w-[9.5rem] text-[10px] leading-snug">
        {selectedRouteOnly
          ? "Colors = planned route · not live GPS area"
          : "Colored road = quality · Blue line = route"}
      </p>
    </div>
  );
}
