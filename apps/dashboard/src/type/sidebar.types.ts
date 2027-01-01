export interface MenuItem {
  label: string;
  icon?: string;
  route?: string;
  /** What the address of the route says besides its path: one page may stand behind several entries. */
  query?: Readonly<Record<string, string>>;
  badge?: { text: string; class: string };
  children?: MenuItem[];
  /**
   * The right the signed-in person must hold for this entry to render. Omitted
   * entries are always shown.
   */
  permission?: string;
  /**
   * The group that takes the owner's own definitions: every page and content
   * group switched on for the menu stands in it as a row, behind its fixed
   * pages.
   */
  ownDefinitions?: boolean;
  /**
   * Addresses that belong to the entry though it does not lead there: it stands
   * for each of them, and for the pages below, as for its own.
   */
  activeUnder?: string[];
  /**
   * Pages of the entry that have no row in the menu: it stands for them as for
   * its own, and the search finds each by its name.
   */
  unlisted?: Required<Pick<MenuItem, "label" | "route">>[];
}

/** A part of the menu: its entries, and the name that tells it from the other. */
export interface MenuSection {
  label: string;
  items: MenuItem[];
}

/** Where the open page stands in the menu. */
export interface OpenEntry {
  /** The entry it belongs to: a page's own, or a group. */
  readonly item: MenuItem;
  /** The one row that stands for it; `null` in a group that has no row for it. */
  readonly row: MenuItem | null;
}

/** An entry of the small menu, whose sections stand in one row. */
export interface RailEntry {
  readonly item: MenuItem;
  /** Its place, counted from the store's tile. */
  readonly place: number;
  /** A section begins with it: a line stands above it. */
  readonly isRuledOff: boolean;
}

/** An entry of the menu over the command bar. */
export type NavEntry = Pick<RailEntry, "item" | "place">;

/** A part of that menu: a section with its entries. A line stands above one that has a label. */
export interface NavPart {
  readonly label: string;
  readonly entries: readonly NavEntry[];
  /** The place behind them, for the tool of the command bar that stands there on a phone. */
  readonly next: number;
}

/** What a pointer event says of where the pointer is, and when. */
export type PointerPlace = Pick<
  PointerEvent,
  "clientX" | "clientY" | "timeStamp"
>;

/** What a menu that pops out of its button is made of. */
export interface MenuPopoutParts {
  /** The component's element. The button and the pop-out stand in it. */
  host: () => HTMLElement | null;
  button: () => HTMLElement;
  /** The pop-out while it is open. */
  popout: () => HTMLElement | undefined;
  /** What the menu is called while it is open. */
  name: () => string;
  /** It stands beside the small plate, so a pointer at rest opens it too. */
  beside: () => boolean;
  /** The button is a link to a page of its own: a press on it opens that page. */
  leads: () => boolean;
}

/**
 * The profile menu's button: a tile of the small sidebar, a tile of the phone's menu,
 * the picture alone in the top bar.
 */
export type ProfileMenuLook = "tile" | "phone" | "picture";

/** What one look of the profile menu's button asks for. */
export interface ProfileMenuShape {
  /** The button's classes. */
  button: string;
  /** The classes that say where the menu opens, and how wide. */
  place: string;
  /** The picture's size in pixels. */
  face: number;
}

/** The first entry of the menu. */
export const HOME_ENTRY: MenuItem = {
  label: "Home",
  icon: "lucide--house",
  route: "/dashboard",
};
