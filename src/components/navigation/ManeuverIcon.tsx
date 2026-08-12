import type { ManeuverIconKind } from "@/lib/navigation/maneuverGuidance";

type ManeuverIconProps = {
  kind: ManeuverIconKind;
  className?: string;
};

/**
 * Compact directional glyph for the maneuver card. Visual only — logic stays in maneuverGuidance.
 */
export function ManeuverIcon({ kind, className = "h-8 w-8" }: ManeuverIconProps) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true as const,
  };

  switch (kind) {
    case "left":
      return (
        <svg {...common}>
          <path d="M15 20v-7a3 3 0 0 0-3-3H6" />
          <path d="M9 6 5 10 9 14" />
        </svg>
      );
    case "right":
      return (
        <svg {...common}>
          <path d="M9 20v-7a3 3 0 0 1 3-3h6" />
          <path d="M15 6 19 10 15 14" />
        </svg>
      );
    case "slight-left":
      return (
        <svg {...common}>
          <path d="M12 20V9" />
          <path d="M12 9 7 4" />
          <path d="M7 4H7.01" />
        </svg>
      );
    case "slight-right":
      return (
        <svg {...common}>
          <path d="M12 20V9" />
          <path d="M12 9 17 4" />
        </svg>
      );
    case "sharp-left":
      return (
        <svg {...common}>
          <path d="M16 20V8H8" />
          <path d="M11 11 8 8 11 5" />
        </svg>
      );
    case "sharp-right":
      return (
        <svg {...common}>
          <path d="M8 20V8h8" />
          <path d="M13 11 16 8 13 5" />
        </svg>
      );
    case "uturn":
      return (
        <svg {...common}>
          <path d="M8 19V9a4 4 0 0 1 8 0v4" />
          <path d="M13 10 16 13 19 10" />
        </svg>
      );
    case "roundabout":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.5" />
          <path d="M12 3v3.5" />
          <path d="m17 7 2-2" />
          <path d="M12 17.5V21" />
        </svg>
      );
    case "arrive":
      return (
        <svg {...common}>
          <path d="M12 3v11" />
          <path d="m8 10 4 4 4-4" />
          <path d="M5 20h14" />
        </svg>
      );
    case "depart":
    case "straight":
      return (
        <svg {...common}>
          <path d="M12 20V6" />
          <path d="m8 10 4-4 4 4" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
  }
}
