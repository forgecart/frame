/**
 * A router URL's PATH — everything before its query and its fragment. Two URLs
 * with one path name the same page; what differs is a tab, a filter or an
 * anchor the page itself reads.
 */
export function urlPath(url: string): string {
  return url.split(/[?#]/, 1)[0];
}
