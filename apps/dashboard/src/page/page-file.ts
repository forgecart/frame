import type { ComponentType, ReactNode } from "react";

/** What draws a page. A page with panes gets the one that is open as its child. */
export type PageComponent = ComponentType<{ children?: ReactNode }>;

/** Where a page stands in the menu. */
export interface PageMenu {
  /**
   * The heading above the row; empty for the first section. The others stand in
   * the order of the smallest `place` among their own rows, and then of their
   * headings. A page of the settings names the band of their menu that it stands
   * in, `store` or `account`.
   */
  readonly section: string;
  readonly label: string;
  /** The name of the icon, for example `lucide--house`. */
  readonly icon: string;
  /** The rows of a section stand in the order of this number. */
  readonly place: number;
  /**
   * The address of the row under which this one stands, for a group, whatever
   * `section` says. That row must have no `below` of its own: the menu has two
   * levels. Where no such row is there, this one stands by itself in its section.
   */
  readonly below?: string;
}

/** What a page says of itself: `export const page: PageFile` in the `page.ts` beside its component. */
export interface PageFile {
  /** The path, with `:name` for a part that changes: `/dashboard/orders/:id`. */
  readonly address: string;
  /** What the page is called while it has no heading of its own. */
  readonly title: string;
  /** Its row in the menu; a page without one is opened from another page. */
  readonly menu?: PageMenu;
  /** One word for all pages that share one set of data. */
  readonly family?: string;
  /** The right without which the page is not offered. */
  readonly needs?: string;
  /** Fetches the component, once the page is opened. */
  readonly load: () => Promise<PageComponent>;
  /** The page has pages of its own, as the settings do; they name this word in `under`. */
  readonly panes?: string;
  /** The word in `panes` of the page that this one stands in. */
  readonly under?: string;
  /** The address of another page: whoever asks for this one is led there. */
  readonly opens?: string;
}
