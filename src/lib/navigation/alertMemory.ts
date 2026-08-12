import { alertMemoryKey, type NavigationAlert } from "@/lib/navigation/types";

const DEFAULT_PASS_CLEAR_METERS = 40;

function hasPassed(
  progressMeters: number,
  alert: Pick<NavigationAlert, "toMeters">,
  passClearMeters = DEFAULT_PASS_CLEAR_METERS,
): boolean {
  return progressMeters >= alert.toMeters + passClearMeters;
}

/**
 * Tracks which section alerts have been shown/cleared for one journey.
 * Prevents re-firing the same section after the driver passes it.
 */
export class AlertMemory {
  private active: NavigationAlert | null = null;
  private clearedKeys = new Set<string>();

  getActive(): NavigationAlert | null {
    return this.active;
  }

  getClearedKeys(): ReadonlySet<string> {
    return this.clearedKeys;
  }

  hasCleared(sectionId: string, band: string): boolean {
    return this.clearedKeys.has(alertMemoryKey(sectionId, band));
  }

  /** Test helper — mark a section as already cleared. */
  seedCleared(sectionId: string, band: string): void {
    this.clearedKeys.add(alertMemoryKey(sectionId, band));
  }

  /**
   * Apply a candidate look-ahead alert against progress.
   * Returns the alert that should be visible this tick (or null).
   */
  apply(progressMeters: number, candidate: NavigationAlert | null): NavigationAlert | null {
    if (this.active) {
      if (hasPassed(progressMeters, this.active)) {
        this.clearedKeys.add(alertMemoryKey(this.active.sectionId, this.active.band));
        this.active = null;
      } else {
        if (
          candidate &&
          candidate.sectionId === this.active.sectionId &&
          candidate.band === this.active.band
        ) {
          this.active = candidate;
        }
        return this.active;
      }
    }

    if (!candidate) {
      return null;
    }

    if (this.hasCleared(candidate.sectionId, candidate.band)) {
      return null;
    }

    this.active = candidate;
    return this.active;
  }

  clear(): void {
    this.active = null;
    this.clearedKeys.clear();
  }

  snapshot(): { active: NavigationAlert | null; cleared: string[] } {
    return {
      active: this.active,
      cleared: [...this.clearedKeys],
    };
  }
}

export { hasPassed as hasPassedAlertSectionForMemory };
