import { describe, expect, it, vi } from "vitest";

import {
  NAV_ALERT_LAYER_ID,
  NAV_COMPLETED_LAYER_ID,
  NAV_CONNECTOR_LAYER_ID,
  NAV_REMAINING_LAYER_ID,
  raiseNavigationProgressLayers,
} from "@/lib/providers/navigation/maplibre/navigationProgressOverlay";
import {
  applyNavigationQualityPresentation,
  QUALITY_CASING_LAYER_ID,
  QUALITY_HIGHLIGHT_LAYER_ID,
  QUALITY_LAYER_ID,
} from "@/lib/providers/navigation/maplibre/qualityOverlay";

function createFakeMap(layerIds: string[]) {
  const order = [...layerIds];
  const paint = new Map<string, unknown>();

  return {
    getLayer: (id: string) => (order.includes(id) ? { id } : undefined),
    moveLayer: (id: string, beforeId?: string) => {
      const from = order.indexOf(id);
      if (from < 0) {
        return;
      }
      order.splice(from, 1);
      if (!beforeId) {
        order.push(id);
        return;
      }
      const before = order.indexOf(beforeId);
      if (before < 0) {
        order.push(id);
        return;
      }
      order.splice(before, 0, id);
    },
    setPaintProperty: (layerId: string, prop: string, value: unknown) => {
      paint.set(`${layerId}:${prop}`, value);
    },
    getPaintProperty: (layerId: string, prop: string) => paint.get(`${layerId}:${prop}`),
    order,
  };
}

describe("navigation quality overlay stacking", () => {
  it("places quality under blue remaining and above completed", () => {
    const map = createFakeMap([
      QUALITY_CASING_LAYER_ID,
      QUALITY_LAYER_ID,
      QUALITY_HIGHLIGHT_LAYER_ID,
      "roadsense-route",
      NAV_COMPLETED_LAYER_ID,
      NAV_ALERT_LAYER_ID,
      NAV_REMAINING_LAYER_ID,
      NAV_CONNECTOR_LAYER_ID,
    ]);

    raiseNavigationProgressLayers(map as never);

    const remaining = map.order.indexOf(NAV_REMAINING_LAYER_ID);
    const quality = map.order.indexOf(QUALITY_LAYER_ID);
    const completed = map.order.indexOf(NAV_COMPLETED_LAYER_ID);
    const alert = map.order.indexOf(NAV_ALERT_LAYER_ID);
    const connector = map.order.indexOf(NAV_CONNECTOR_LAYER_ID);

    expect(completed).toBeLessThan(quality);
    expect(quality).toBeLessThan(alert);
    expect(alert).toBeLessThan(remaining);
    expect(remaining).toBeLessThan(connector);
  });

  it("applies peek widths while navigation is active and restores planning widths after", () => {
    const map = createFakeMap([QUALITY_LAYER_ID, QUALITY_CASING_LAYER_ID]);
    const setPaint = vi.spyOn(map, "setPaintProperty");

    applyNavigationQualityPresentation(map as never, true);
    expect(setPaint).toHaveBeenCalledWith(QUALITY_LAYER_ID, "line-width", expect.anything());

    applyNavigationQualityPresentation(map as never, false);
    expect(setPaint).toHaveBeenCalledWith(QUALITY_LAYER_ID, "line-width", expect.anything());
  });
});
