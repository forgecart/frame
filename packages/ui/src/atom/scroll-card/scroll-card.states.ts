import {
  createElement,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { ScrollCard } from "./scroll-card.tsx";

interface ListProps extends Omit<
  ComponentProps<typeof ScrollCard>,
  "children"
> {
  /** How many entries it has. */
  entries: number;
  /** How long each of them is along the axis, in px. */
  length: number;
  /** How often the count at the end is pressed once the list is drawn. */
  presses?: number;
  /** The number of the entry that the card keeps in sight. */
  marked?: number;
}

/** A card of links that lead nowhere: the address alone says which was pressed. */
function List({ entries, length, presses = 0, marked, ...card }: ListProps) {
  const pressed = useRef(0);
  useEffect(() => {
    const partOf = (id: string) =>
      document.querySelector<HTMLElement>(`[data-testid=${id}]`);
    const count = partOf("dl-scroll-card-more-end");
    const list = partOf("dl-scroll-card-viewport");
    if (presses === 0 || !count || !list?.parentElement) return;
    // The browser tells the card of a scroll, and of a count that grew, a frame later. By then the page can be
    // hidden for its picture, where the card measures nothing: so it hears of both at once, until nothing changes.
    const tell = () => list.dispatchEvent(new Event("scroll"));
    const drawings = new MutationObserver(tell);
    drawings.observe(list.parentElement, { attributes: true, subtree: true });
    for (; pressed.current < presses; pressed.current += 1) count.click();
    tell();
    return () => drawings.disconnect();
  }, [presses]);

  const size = card.axis === "horizontal" ? "width" : "height";
  return createElement(
    ScrollCard,
    card,
    Array.from({ length: entries }, (_, index) =>
      createElement(
        "a",
        {
          key: index,
          href: `#entry-${index + 1}`,
          style: { display: "block", [size]: length },
          "data-dl-scroll-item": "",
          "data-dl-scroll-keep": index + 1 === marked ? "" : undefined,
        },
        `Entry ${index + 1}`,
      ),
    ),
  );
}

/** A card below the edge of the window, in a page that scrolls too; its mark and its box can be changed. */
function Kept({ hidden: startsHidden = false }: { hidden?: boolean }) {
  const [marked, setMarked] = useState(15);
  const [height, setHeight] = useState(320);
  const [hidden, setHidden] = useState(startsHidden);

  const button = (label: string, onClick: () => void) =>
    createElement("button", { type: "button", onClick }, label);
  return createElement(
    "div",
    { id: "page-around", className: "fixed inset-0 overflow-y-auto" },
    button("Mark 3", () => setMarked(3)),
    button("Mark 15", () => setMarked(15)),
    button("Mark 20", () => setMarked(20)),
    button("Lower", () => setHeight(240)),
    button("Hide", () => setHidden((before) => !before)),
    createElement("div", { style: { height: 1000 } }),
    createElement(
      "div",
      { style: { width: 256, height, display: hidden ? "none" : undefined } },
      createElement(List, {
        className: "h-full",
        entries: 20,
        length: 32,
        marked,
      }),
    ),
  );
}

const standing = (
  name: string,
  props: ListProps,
  noPicture?: boolean,
): PartState => ({
  name,
  noPicture,
  draw: () => createElement(List, { className: "h-80 w-64", ...props }),
});

/** In a box as wide as `width` says. */
const lying = (
  name: string,
  width: string,
  props: ListProps,
  noPicture?: boolean,
): PartState => ({
  name,
  noPicture,
  draw: () =>
    createElement(List, {
      axis: "horizontal",
      className: `h-12 ${width}`,
      ...props,
    }),
});

const sections = { itemWord: "section", itemsWord: "sections" };

export const states: PartState[] = [
  standing("fits", { entries: 4, length: 32 }),
  standing("start", { entries: 20, length: 32 }),
  standing("middle", { entries: 20, length: 32, presses: 1 }),
  standing("end", { entries: 20, length: 32, presses: 2 }),
  lying("lying", "w-80", { entries: 20, length: 120, presses: 1 }),

  lying("fits-lying", "w-160", { entries: 4, length: 120 }, true),
  standing("five-more", { entries: 9, length: 64 }, true),
  lying("five-more-lying", "w-160", { entries: 7, length: 200 }, true),
  standing("one-page", { entries: 4, length: 100 }, true),
  lying("one-page-lying", "w-160", { entries: 4, length: 200 }, true),
  standing("named", { entries: 5, length: 128, ...sections }, true),
  lying("named-lying", "w-160", { entries: 5, length: 250, ...sections }, true),

  { name: "kept", noPicture: true, draw: () => createElement(Kept) },
  {
    name: "kept-hidden",
    noPicture: true,
    draw: () => createElement(Kept, { hidden: true }),
  },
  lying("kept-lying", "w-160", { entries: 20, length: 120, marked: 15 }, true),
];
