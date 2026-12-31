"use client";

import type { EmptyStateVariant } from "./empty-state.types.ts";

/**
 * Variant → its container. ONE vertical rhythm: 16 / 10 / 10 / 6. The page
 * variant centres by itself — a floor of 20rem and a share of whatever its
 * parent has to give — because a page is handed no height, so nothing may
 * centre against an `h-full` from above.
 */
const VARIANT_CLASSES: Record<EmptyStateVariant, string> = {
  page: "flex min-h-80 flex-1 flex-col items-center justify-center px-4 py-16 text-center",
  card: "flex flex-col items-center justify-center px-4 py-10 text-center",
  dashed:
    "flex flex-col items-center justify-center rounded-box border border-dashed border-base-300 px-4 py-10 text-center",
  inline: "py-6 text-center",
};

/** Variant → icon size. TWO sizes in the whole language, not five. */
const VARIANT_ICON: Record<EmptyStateVariant, string> = {
  page: "size-12",
  card: "size-8",
  dashed: "size-8",
  inline: "",
};

interface EmptyStateProps {
  variant?: EmptyStateVariant;
  /** The glyph. Unset, it is the inbox, or the search miss when `filtered`. */
  icon?: string;
  title: string;
  description?: string;
  /** The primary action is drawn when it has a label. */
  actionLabel?: string;
  actionIcon?: string;
  secondaryLabel?: string;
  /** The empty view is a FILTER miss, not a first run: a quieter sentence. */
  filtered?: boolean;
  onAction?: () => void;
  onSecondaryAction?: () => void;
}

/**
 * The "no data yet, here's the next step" surface: a centred decorative icon, a
 * title, an optional line that explains, and an optional primary action.
 *
 * `filtered` is a different SENTENCE rather than a different component: "no
 * results for this filter" is not "nothing here yet". So the action drops to
 * ghost, since offering *New product* to a merchant who has 400 of them behind a
 * search box is wrong, and the glyph, unless the caller names one, is the search
 * miss instead of the empty inbox.
 *
 * It never navigates itself, and carries no card of its own: it sits inside the
 * card or the table of its caller.
 *
 * @example
 * <EmptyState
 *   icon="lucide--map-pin" title="No locations yet"
 *   description="Add the first place you keep stock."
 *   actionLabel="New location" actionIcon="lucide--plus" onAction={create}
 * />
 */
export function EmptyState({ variant = "page", ...props }: EmptyStateProps) {
  const drawn = <Column variant={variant} {...props} />;
  // Only the page variant takes room of its own to centre in.
  if (variant !== "page") return drawn;
  return <div className="flex flex-1 flex-col">{drawn}</div>;
}

function Column({
  variant,
  icon,
  title,
  description,
  actionLabel,
  actionIcon,
  secondaryLabel,
  filtered = false,
  onAction,
  onSecondaryAction,
}: EmptyStateProps & { variant: EmptyStateVariant }) {
  const glyph = icon ?? (filtered ? "lucide--search-x" : "lucide--inbox");
  return (
    <div className={VARIANT_CLASSES[variant]} data-testid={`empty-${variant}`}>
      {VARIANT_ICON[variant] !== "" && (
        <span
          className={`iconify ${glyph} ${VARIANT_ICON[variant]} mb-3 opacity-25`}
          aria-hidden="true"
        />
      )}

      <p
        className={
          variant === "inline"
            ? "text-sm text-base-content/50"
            : "text-base font-medium text-base-content/70"
        }
      >
        {title}
      </p>

      {description && (
        <p
          className="mx-auto mt-1 max-w-sm text-sm text-base-content/50"
          data-ground-ink="faint"
        >
          {description}
        </p>
      )}

      {actionLabel && (
        <button
          type="button"
          className={
            filtered
              ? "btn btn-ghost btn-sm mt-4 gap-2"
              : "btn btn-primary btn-sm mt-4 gap-2"
          }
          onClick={() => onAction?.()}
          data-testid="empty-state-action"
        >
          {actionIcon && (
            <span
              className={`iconify ${actionIcon} size-4`}
              aria-hidden="true"
            />
          )}
          {actionLabel}
        </button>
      )}

      {secondaryLabel && (
        <button
          type="button"
          className="btn btn-ghost btn-xs mt-1"
          data-testid="empty-state-secondary"
          onClick={() => onSecondaryAction?.()}
        >
          {secondaryLabel}
        </button>
      )}
    </div>
  );
}
