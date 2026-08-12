import { describe, expect, it } from "vitest";

import { formatDistanceMeters, formatDurationSeconds } from "@/lib/routing/formatRouteMetrics";

describe("formatRouteMetrics", () => {
  it("formats short and long distances", () => {
    expect(formatDistanceMeters(250)).toBe("250 m");
    expect(formatDistanceMeters(1500)).toBe("1.5 km");
    expect(formatDistanceMeters(12500)).toBe("12.5 km");
    expect(formatDistanceMeters(125000)).toBe("125 km");
  });

  it("formats durations", () => {
    expect(formatDurationSeconds(45)).toBe("1 min");
    expect(formatDurationSeconds(600)).toBe("10 min");
    expect(formatDurationSeconds(3600)).toBe("1 hr");
    expect(formatDurationSeconds(5400)).toBe("1 hr 30 min");
  });

  it("handles invalid values", () => {
    expect(formatDistanceMeters(Number.NaN)).toBe("—");
    expect(formatDurationSeconds(-1)).toBe("—");
  });
});
