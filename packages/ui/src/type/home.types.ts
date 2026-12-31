/** Independent lifecycle of each widget — one failing read never blanks the page. */
export type AsyncStatus = "loading" | "error" | "success";

/**
 * The lifecycle of one read. `refreshing` marks keep-stale-while-revalidate:
 * the widget still holds the previous data while the next one loads (dimmed
 * under a slim shimmer) — a widget only drops to a skeleton on its FIRST load,
 * and to the error affordance when a read fails. The flag is optional (absent ⇒
 * not revalidating) because other pages reuse this shape for plain three-state
 * lifecycles.
 */
export interface AsyncState<T> {
  status: AsyncStatus;
  data: T | null;
  refreshing?: boolean;
}
