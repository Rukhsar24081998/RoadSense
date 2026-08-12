import { formatDistanceMeters, formatDurationSeconds } from "@/lib/routing/formatRouteMetrics";

/**
 * Format explicit tradeoff deltas for comparison UI (no fused score).
 */

export function formatDurationDelta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds === 0) {
    return "same time";
  }

  const abs = Math.abs(seconds);
  const label = formatDurationSeconds(abs);
  return seconds > 0 ? `+${label}` : `−${label}`;
}

export function formatDistanceDelta(meters: number): string {
  if (!Number.isFinite(meters) || meters === 0) {
    return "same distance";
  }

  const abs = Math.abs(meters);
  const label = formatDistanceMeters(abs);
  return meters > 0 ? `+${label}` : `−${label}`;
}

export function formatQualityDelta(points: number | null): string | null {
  if (points === null || !Number.isFinite(points) || points === 0) {
    return points === 0 ? "same quality score" : null;
  }
  const rounded = Math.round(points);
  return rounded > 0 ? `+${rounded} quality points` : `${rounded} quality points`;
}

export function formatPoorRoadDelta(meters: number): string {
  if (!Number.isFinite(meters) || meters === 0) {
    return "same poor-road exposure";
  }

  const abs = Math.abs(meters);
  const label = formatDistanceMeters(abs);
  // Negative delta = less poor road on the candidate
  return meters < 0 ? `${label} less poor-road exposure` : `${label} more poor-road exposure`;
}

export function formatCoverageDelta(percentPoints: number): string {
  if (!Number.isFinite(percentPoints) || percentPoints === 0) {
    return "same known coverage";
  }
  const rounded = Math.round(percentPoints);
  return rounded > 0 ? `+${rounded} pts known coverage` : `${rounded} pts known coverage`;
}
