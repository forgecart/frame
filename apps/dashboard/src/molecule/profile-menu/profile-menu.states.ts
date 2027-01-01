import {
  createElement,
  Fragment,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import { DataProvider } from "@frame/data/data.ts";
import { PersonProvider } from "@frame/data/person/person-provider.ts";
import { ConfirmModal } from "@frame/ui/atom/confirm-modal/confirm-modal.tsx";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import type { PageFile } from "../../page/page-file.ts";
import { RightbarProvider } from "../../service/rightbar.service.ts";
import {
  SidebarFlyoutProvider,
  useSidebarFlyout,
} from "../../service/sidebar-flyout.service.ts";
import { useStreamLayout } from "../../service/stream-layout.service.ts";
import { Rightbar } from "../rightbar/rightbar.tsx";
import { ProfileMenu } from "./profile-menu.tsx";

const pageAt = (address: string): PageFile => ({
  address,
  title: address,
  load: () => Promise.reject(new Error("No page is opened here.")),
});
const bothPages = [
  pageAt("/dashboard/settings"),
  pageAt("/dashboard/settings/profile"),
];
const noPage: readonly PageFile[] = [];

/** What the server read for a page of Mira's. */
const mira: ComponentProps<typeof PersonProvider>["read"] = {
  session: { id: "session-1", emailAddress: "mira@shop.example" },
  person: {
    id: "person-1",
    firstName: "Mira",
    lastName: "Sample",
    emailAddress: "mira@shop.example",
  },
  shops: null,
  rights: null,
  unconfirmed: false,
};

/** What stands around the menu in the dashboard. Without `read` nobody is known. */
function around(part: ReactNode, read?: typeof mira) {
  const props = {
    read,
    children: createElement(
      SidebarFlyoutProvider,
      null,
      createElement(RightbarProvider, null, part),
    ),
  };
  return createElement(
    DataProvider,
    { sample: "signed-in" },
    createElement(PersonProvider, props),
  );
}

interface PieceProps {
  pages: readonly PageFile[];
  url?: string;
  /** The menu is held open from the start. */
  held?: boolean;
}

/** Holds the menu open once it is drawn. */
function useHeld(held: boolean) {
  const flyouts = useSidebarFlyout();
  useEffect(() => {
    if (held) flyouts.getState().hold("profile-menu");
  }, [flyouts, held]);
}

/** The foot of the small menu beside the page. */
function Tile({ pages, url = "/dashboard", held = false }: PieceProps) {
  useHeld(held);
  return createElement(
    "div",
    {
      id: "layout-sidebar",
      className: "sidebar-menu",
      style: { height: 640 },
    },
    createElement(
      "div",
      {
        className:
          "fc-sidebar-rail fc-sidebar-content w-(--layout-sidebar-small-width)",
      },
      createElement("div", { className: "fc-sidebar-menus" }),
      createElement("hr", {
        className: "border-base-300 mx-(--glass-rim) my-1 border-dashed",
      }),
      createElement(ProfileMenu, { look: "tile", url, pages }),
    ),
  );
}

/** The last tile of the menu of a phone, with room above it. */
function Phone({ pages, url = "/dashboard", held = false }: PieceProps) {
  useHeld(held);
  return createElement(
    "div",
    { className: "sidebar-menu", style: { width: 88, paddingTop: 420 } },
    createElement(ProfileMenu, { look: "phone", url, pages }),
  );
}

/** The tile and the drawer on a page that may hold something, which then asks before it goes. */
function Tried() {
  const { setLeaveCheck, clearLeaveCheck } = useStreamLayout();
  const [holds, setHolds] = useState(false);
  /** Takes the answer while the question is open. */
  const [question, setQuestion] = useState<{
    answer(yes: boolean): void;
  } | null>(null);

  useEffect(() => {
    const check = {
      asks: () => holds,
      mayLeave: async () =>
        !holds ||
        new Promise<boolean>((resolve) => {
          setQuestion({
            answer(yes) {
              setQuestion(null);
              resolve(yes);
            },
          });
        }),
    };
    setLeaveCheck(check);
    return () => clearLeaveCheck(check);
  }, [holds, setLeaveCheck, clearLeaveCheck]);

  return createElement(
    Fragment,
    null,
    createElement(Tile, { pages: noPage }),
    createElement(
      "label",
      null,
      createElement("input", {
        type: "checkbox",
        checked: holds,
        onChange: () => setHolds(!holds),
      }),
      " The page holds something",
    ),
    createElement(Rightbar),
    question !== null &&
      createElement(ConfirmModal, {
        title: "Leave this page?",
        message: "What you typed here is not saved yet.",
        confirmLabel: "Leave",
        confirmClass: "btn-primary",
        onConfirmed: () => question.answer(true),
        onCancelled: () => question.answer(false),
      }),
  );
}

export const states: PartState[] = [
  {
    name: "tile",
    draw: () => around(createElement(Tile, { pages: bothPages }), mira),
  },
  {
    name: "tile-open",
    draw: () =>
      around(createElement(Tile, { pages: bothPages, held: true }), mira),
  },
  {
    name: "phone-open",
    draw: () =>
      around(createElement(Phone, { pages: noPage, held: true }), mira),
  },
  {
    name: "in-settings",
    noPicture: true,
    draw: () =>
      around(
        createElement(Tile, {
          pages: bothPages,
          url: "/dashboard/settings/profile",
        }),
        mira,
      ),
  },
  {
    name: "nobody-yet",
    noPicture: true,
    draw: () => around(createElement(Tile, { pages: noPage })),
  },
  {
    name: "tried",
    noPicture: true,
    draw: () => around(createElement(Tried), mira),
  },
];
