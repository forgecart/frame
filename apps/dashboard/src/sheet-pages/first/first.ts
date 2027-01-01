import { createElement, Fragment } from "react";

import { useTurn } from "../../util/stream/stream-turn-context.ts";
import { SampleList, SamplePage } from "../sample-page.ts";

const CUPS = [
  { name: "Large cup", colour: "blue" },
  { name: "Small cup", colour: "blue" },
  { name: "Tea cup", colour: "red" },
];

/**
 * The cups of the colour that its own address names, or all of them. The page can
 * give its place to another one, and can be drawn with a mistake in it.
 */
export function First() {
  const turn = useTurn();
  if (turn?.query.mistake) throw new Error("The mistake of a sample page.");
  const colour = turn?.query.colour;
  const cups = CUPS.filter((cup) => !colour || cup.colour === colour);
  return createElement(
    SamplePage,
    { title: "First page", about: "Cups" },
    createElement(
      Fragment,
      null,
      createElement(
        "div",
        { className: "flex gap-2" },
        [
          ["All", "?"],
          ["Blue", "?colour=blue"],
          ["Red", "?colour=red"],
          ["With a mistake", "?mistake=1"],
        ].map(([label, to]) =>
          createElement(
            "button",
            {
              key: label,
              type: "button",
              className: "btn btn-sm",
              onClick: () => void turn?.go(to),
            },
            label,
          ),
        ),
      ),
      createElement(SampleList, { lines: cups.map(({ name }) => name) }),
      createElement(
        "button",
        {
          type: "button",
          className: "btn btn-sm",
          onClick: () =>
            void turn?.go("/dashboard/samples/third", { replace: true }),
        },
        "Give this place to the third page",
      ),
    ),
  );
}
