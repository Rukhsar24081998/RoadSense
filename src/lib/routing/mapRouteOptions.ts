import type { RouteOption, RouteOptionRole } from "@/types/routeComparison";
import type { RouteSummary } from "@/types/route";

/**
 * Sort by duration ascending and label fastest vs alternative.
 * Caps at two options for MVP UI (caller should diversity-filter first).
 */
export function toRouteOptions(
  routes: RouteSummary[],
  options: { maxOptions?: number } = {},
): RouteOption[] {
  const maxOptions = options.maxOptions ?? 2;
  const sorted = [...routes].sort((a, b) => a.durationSeconds - b.durationSeconds);
  const limited = sorted.slice(0, Math.max(1, maxOptions));

  return limited.map((summary, index) => {
    const role: RouteOptionRole = index === 0 ? "fastest" : "alternative";
    return {
      id: summary.id,
      summary,
      rank: index,
      role,
    };
  });
}
