import type { StatusBadgeMap } from "../../type/status-badge.types.ts";
import {
  STATUS_TONE_CLASSES,
  statusBadgeEntry,
} from "../../util/status-badge.util.ts";

/**
 * THE status badge — one way to draw the value of a state field. Its one
 * element is the pill, so it drops straight into a page header, a table cell or
 * a card title without a wrapper.
 *
 * A domain declares its vocabulary ONCE as a `StatusBadgeMap` (value → label,
 * tone, optional glyph) and every badge of that domain reads it; the tone can
 * then never drift between a list and its detail page. A value the map does not
 * know is drawn as itself on the neutral pill — a new server state is visible,
 * never blank.
 *
 * It carries `data-state` (the raw value) and `data-tone` for tests.
 *
 * @example
 * export const ORDER_STATES: StatusBadgeMap = {
 *   PaymentSettled: { label: "Payment settled", tone: "success" },
 *   Cancelled: { label: "Cancelled", tone: "error" },
 * };
 *
 * <StatusBadge map={ORDER_STATES} value={order.state} />
 */
export function StatusBadge({
  map,
  value,
  live = false,
  className = "",
}: {
  /** The domain's vocabulary. */
  map: StatusBadgeMap;
  /** The state as the API returned it. */
  value: string;
  /**
   * The state is moving right now (a sync running, a payment settling): a
   * turning ring takes the glyph's seat.
   */
  live?: boolean;
  className?: string;
}) {
  const { label, tone, icon } = statusBadgeEntry(map, value);
  return (
    <span
      className={`badge badge-sm ${STATUS_TONE_CLASSES[tone]} gap-1 whitespace-nowrap ${className}`.trim()}
      data-state={value}
      data-tone={tone}
    >
      {live ? (
        <span
          className="iconify lucide--loader-circle size-3.5 motion-safe:animate-spin"
          aria-hidden="true"
        />
      ) : (
        icon && (
          <span className={`iconify ${icon} size-3.5`} aria-hidden="true" />
        )
      )}
      {label}
    </span>
  );
}
