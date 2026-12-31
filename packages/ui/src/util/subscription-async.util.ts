import type { AsyncState } from "../type/home.types.ts";

/** The canonical first-load {@link AsyncState}. */
export function loadingState<T>(): AsyncState<T> {
  return { status: "loading", data: null, refreshing: false };
}

/**
 * Keep-stale-while-revalidate fold: a loading state that follows settled data
 * keeps that data on screen under `refreshing: true` — filter/sort/range flips
 * never blank to skeletons. Errors still surface as errors.
 */
export function keepStaleFold<T>(
  previous: AsyncState<T>,
  next: AsyncState<T>,
): AsyncState<T> {
  if (
    next.status === "loading" &&
    previous.status === "success" &&
    previous.data !== null
  ) {
    return { status: "success", data: previous.data, refreshing: true };
  }
  return next;
}

/** Project settled data into a view model, passing loading/error through. */
export function mapAsync<T, R>(
  state: AsyncState<T>,
  project: (data: T) => R,
): AsyncState<R> {
  if (state.status === "error")
    return { status: "error", data: null, refreshing: false };
  if (state.status === "loading" || state.data === null)
    return loadingState<R>();
  return {
    status: "success",
    data: project(state.data),
    refreshing: state.refreshing,
  };
}
