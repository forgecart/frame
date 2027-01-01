"use client";

import {
  createContext,
  createElement,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useOpenShop, useRights } from "@frame/data/person/person-provider.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { words } from "../molecule/sidebar/words.ts";
import type { PageFile } from "../page/page-file.ts";
import type { MenuSection, OpenEntry } from "../type/sidebar.types.ts";
import { openEntryOf } from "../util/sidebar-nav.util.ts";
import { openPageOf, turnInView } from "./open-page.service.ts";
import { menuOf } from "./sidebar.service.ts";
import { useStream } from "./stream.service.ts";

interface SidebarMenu {
  /** The sections, for the person's rights. */
  readonly sections: readonly MenuSection[];
  /** Where the open page stands in the menu: what is marked is read off it. */
  readonly openEntry: OpenEntry | null;
  /** The open page's address: the profile menu marks its own row by it. */
  readonly url: string;
  /** The open store as the menu names it: by its name, or its code while it has none. */
  readonly store: string;
}

const SidebarMenuContext = createContext<SidebarMenu | null>(null);

/**
 * THE MENU AS IT IS DRAWN, one and the same wherever it stands: on the plate beside the pages
 * (`molecule/sidebar`) or out of the command bar. The entries are `menuOf`'s
 * (service/sidebar.service.ts); here is which of them is open, and what stands with them.
 *
 * It stands around the frame, and is gone with it.
 */
export function SidebarMenuProvider({
  pages,
  address,
  children,
}: {
  /** The pages that a row can come from. */
  pages: readonly PageFile[];
  /** The address the frame was opened with: it counts while no page is in view. */
  address: string;
  children?: ReactNode;
}) {
  const said = useWords(words);
  const { rights } = useRights();
  const { name } = useOpenShop();
  const { url } = openPageOf(useStream(turnInView), address);

  const sections = useUnchanged(menuOf(pages, rights));
  // A new one for every page opened, and when an entry comes or goes.
  const openEntry = useMemo(() => openEntryOf(url, sections), [url, sections]);

  const menu = { sections, openEntry, url, store: name ?? said.store };
  return createElement(SidebarMenuContext, { value: menu }, children);
}

/** The sections of the drawing before, for as long as the new ones say the same: the parts compare the entries themselves. */
function useUnchanged(made: MenuSection[]): readonly MenuSection[] {
  const [kept, setKept] = useState(made);
  if (JSON.stringify(kept) === JSON.stringify(made)) return kept;
  setKept(made);
  return made;
}

/** The menu, and where the open page stands in it. */
export function useSidebarMenu(): SidebarMenu {
  const menu = useContext(SidebarMenuContext);
  if (menu === null)
    throw new Error("useSidebarMenu() needs a SidebarMenuProvider.");
  return menu;
}
