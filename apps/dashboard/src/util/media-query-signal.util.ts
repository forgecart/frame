/**
 * Says the answer of a media query at once and again at each change, until the
 * function it gives back is called. A window without `matchMedia` says nothing.
 */
export function watchMediaQuery(
  query: string,
  heard: (matches: boolean) => void,
): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const list = window.matchMedia(query);
  const hear = () => heard(list.matches);
  hear();
  list.addEventListener("change", hear);
  return () => list.removeEventListener("change", hear);
}
