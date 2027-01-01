import {
  createElement,
  Fragment,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";

import { useToast } from "../../service/toast.service.ts";
import type { PartState } from "../../sheet/part-state.ts";
import {
  findBarActions,
  returnBarActions,
  seatBarActions,
} from "../../util/stream/stream-bar-actions.ts";
import { PageHeader } from "./page-header.tsx";

type Head = ComponentProps<typeof PageHeader>;
type Press = MouseEvent<HTMLButtonElement>;

/** A button of a head, which says with a message that it was pressed. */
function Action({
  label,
  icon,
  look = "btn-primary",
}: {
  label: string;
  icon?: string;
  look?: string;
}) {
  const toast = useToast();
  return createElement(
    "button",
    {
      type: "button",
      className: `btn ${look} btn-sm gap-2`,
      onClick: () => toast.success(`${label} was pressed`),
    },
    icon &&
      createElement("span", {
        className: `iconify ${icon} size-4`,
        "aria-hidden": "true",
      }),
    label,
  );
}

const statusOf = (label: string) =>
  createElement("span", { className: "badge badge-sm" }, label);

/** A button of the state itself, beside its head. */
function Control({
  label,
  onClick,
}: {
  label: string;
  onClick: (press: Press) => void;
}) {
  return createElement("button", { type: "button", onClick }, label);
}

const products = { label: "Products", route: "/dashboard/products" };

const allSlots: Head = {
  title: "Blue cup",
  subtitle: "A cup of blue clay.",
  breadcrumbs: [products, { label: "Blue cup" }],
  back: { label: "Back to products", route: "/dashboard/products" },
  count: 1284,
  meta: [
    { label: "Product id", value: "product-27", mono: true },
    { label: "Changed", value: "3m ago" },
  ],
  status: statusOf("Active"),
  actions: createElement(
    Fragment,
    null,
    createElement(Action, { label: "Preview", look: "btn-ghost" }),
    createElement(Action, { label: "Save" }),
  ),
  hasTabs: true,
  tabs: createElement(
    "div",
    { role: "tablist", className: "tabs tabs-border" },
    createElement(
      "button",
      {
        type: "button",
        role: "tab",
        className: "tab tab-active",
      },
      "Details",
    ),
    createElement(
      "button",
      {
        type: "button",
        role: "tab",
        className: "tab",
      },
      "Prices",
    ),
  ),
};

/** A head that begins to load, and stops, with each press of the button below it. */
function Loading(props: Omit<Head, "loading">) {
  const [loading, setLoading] = useState(true);
  return createElement(
    Fragment,
    null,
    createElement(PageHeader, { ...props, loading }),
    createElement(Control, {
      label: "Load or stop",
      onClick: () => setLoading(!loading),
    }),
  );
}

/** The title, the buttons and the box for them, on the page on which `pressed` stands. */
function partsOf(pressed: HTMLElement) {
  const page = pressed.parentElement;
  const title = page?.querySelector("h1");
  const seat = page?.querySelector<HTMLElement>('[data-testid="seat"]');
  if (!page || !title || !seat) return {};
  return { seat, buttons: findBarActions(page, title, new Set()) };
}

function moveAway({ currentTarget }: Press) {
  const { seat, buttons } = partsOf(currentTarget);
  if (seat && buttons) seatBarActions(buttons, seat);
}

function bringBack({ currentTarget }: Press) {
  const { buttons } = partsOf(currentTarget);
  if (buttons) returnBarActions(buttons);
}

/** A head whose buttons are moved into a box below it, as a bar that stays in sight does it. */
function Moved() {
  const [shown, setShown] = useState(true);
  const [loading, setLoading] = useState(false);
  const [changed, setChanged] = useState(false);

  const actions = changed
    ? createElement(
        Fragment,
        null,
        createElement(Action, { label: "Archive", look: "btn-ghost" }),
        createElement(Action, { label: "Publish" }),
      )
    : createElement(Action, { label: "Save" });
  return createElement(
    "div",
    null,
    shown &&
      createElement(PageHeader, {
        title: "Blue cup",
        status: changed && statusOf("Draft"),
        loading,
        actions,
      }),
    createElement("div", { "data-testid": "seat" }),
    createElement(Control, { label: "Move them", onClick: moveAway }),
    createElement(Control, { label: "Bring them back", onClick: bringBack }),
    createElement(Control, {
      label: "Change them",
      onClick: () => setChanged(!changed),
    }),
    createElement(Control, {
      label: "Load or stop",
      onClick: () => setLoading(!loading),
    }),
    createElement(Control, {
      label: "Head away or back",
      onClick: () => setShown(!shown),
    }),
  );
}

const stateOf = (name: string, props: Head): PartState => ({
  name,
  draw: () => createElement(PageHeader, props),
});

/** One that only a test needs. */
const tried = (name: string, draw: () => ReactNode): PartState => ({
  name,
  noPicture: true,
  draw,
});

export const states: PartState[] = [
  stateOf("page", {
    title: "Products",
    subtitle: "Everything your store sells.",
    actions: createElement(Action, {
      label: "Add product",
      icon: "lucide--plus",
    }),
  }),
  stateOf("section", {
    level: "section",
    title: "Team",
    subtitle: "Who can open this dashboard.",
    actions: createElement(Action, { label: "Invite" }),
  }),
  stateOf("compact", {
    density: "compact",
    breadcrumbs: [{ label: "Pages", route: "/dashboard/pages" }],
    title: "Summer sale",
    status: statusOf("Draft"),
    meta: [
      { label: "Page id", value: "page-27", mono: true },
      { label: "Saved", value: "3m ago" },
    ],
    actions: createElement(Action, { label: "Publish" }),
  }),
  stateOf("loading", {
    loading: true,
    title: "Blue cup",
    breadcrumbs: [products, { label: "Blue cup" }],
  }),
  stateOf("all-slots", allSlots),
  tried("all-slots-section", () =>
    createElement(PageHeader, { ...allSlots, level: "section" }),
  ),
  tried("stops-loading", () => createElement(Loading, allSlots)),
  tried("stops-loading-section", () =>
    createElement(Loading, { ...allSlots, level: "section" }),
  ),
  tried("stops-loading-compact", () =>
    createElement(Loading, { ...allSlots, density: "compact" }),
  ),
  tried("links", () =>
    createElement(PageHeader, {
      title: "Blue cup",
      back: {
        label: "Back to the shelf",
        route: ["/dashboard/shelves", "top / left", "cups"],
        queryParams: { tab: "blue & red", page: "2" },
      },
      backTestId: "back-to-shelf",
      breadcrumbs: [
        { label: "Commerce" },
        { ...products, queryParams: { tab: "drafts" } },
        { label: "Blue cup", route: "/dashboard/products/cup" },
      ],
    }),
  ),
  tried("moved", () => createElement(Moved)),
];
