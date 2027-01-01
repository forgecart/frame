/**
 * A single crumb in the breadcrumb trail of {@link PageHeader}: a `label` plus
 * an optional `route`.
 *
 * Crumbs WITH a `route` are drawn as links; the final crumb is plain
 * `aria-current="page"` text (you are already on that page, so it is
 * intentionally not linked).
 */
export interface Breadcrumb {
  label: string;
  route?: string;
  /** Optional query params for the crumb's link (e.g. a tab selection). */
  queryParams?: Record<string, string>;
}

/**
 * The heading level a {@link PageHeader} draws its title at. A `page` header
 * opens a page with its one `h1`; a `section` header opens a page drawn inside a
 * shell that already owns the `h1`, such as a Settings child under the Settings
 * page's own heading, so the document keeps exactly one `h1`.
 */
export type PageHeaderLevel = "page" | "section";

/**
 * One entry of the meta row of {@link PageHeader} — the ids and stamps that
 * would masquerade as subtitles ("Order 1042 · placed 2 minutes ago").
 *
 * A subtitle EXPLAINS the page; meta IDENTIFIES this instance of it, so the two
 * are separate rows with separate ink. `mono` is a property of the VALUE, not of
 * the entry: an id, a token or a sha reads in the mono ink, a human phrase does
 * not.
 */
export interface PageMeta {
  label: string;
  value: string;
  mono?: boolean;
}

/**
 * The way BACK from a detail page to the page above it — drawn as a ghost link
 * over the trail. `route` is a path or its segments; `queryParams` restores the
 * list as the reader left it (a tab, a query).
 */
export interface PageBackLink {
  label: string;
  route: string | readonly string[];
  queryParams?: Record<string, string>;
}

/**
 * How much room a {@link PageHeader} takes. `default` is the header in rows that
 * opens every page; `compact` is the one-line band over a full-frame canvas (an
 * editor, a builder), where the trail, the title and its status share a line and
 * the facts take one line under it.
 */
export type PageHeaderDensity = "default" | "compact";
