import { createElement, Fragment, useState } from "react";

import type { PartState } from "../../sheet/part-state.ts";
import { Avatar } from "./avatar.tsx";

const mira = { name: "Mira Sample", email: " Mira@Shop.example " };
const joon = { name: "Joon Example", email: "joon@shop.example" };

/** One avatar that shows another person after a press. */
function Changing() {
  const [person, setPerson] = useState(mira);
  return createElement(
    Fragment,
    null,
    createElement(Avatar, person),
    createElement(
      "button",
      { type: "button", onClick: () => setPerson(joon) },
      "Another person",
    ),
  );
}

export const states: PartState[] = [
  {
    name: "two-words",
    draw: () => createElement(Avatar, { name: "Mira Sample" }),
  },
  {
    name: "one-word",
    draw: () => createElement(Avatar, { name: "Mira", size: 64 }),
  },
  { name: "no-name", draw: () => createElement(Avatar) },
  {
    name: "quiet",
    draw: () =>
      createElement(Avatar, { name: "Mira van Sample", size: 28, quiet: true }),
  },
  // These ask for a picture, two of them at Gravatar, so none is taken of them.
  { name: "gravatar", noPicture: true, draw: () => createElement(Changing) },
  {
    name: "own-picture",
    noPicture: true,
    draw: () =>
      createElement(Avatar, {
        ...mira,
        url: "/apple-touch-icon.png",
        size: 64,
      }),
  },
  {
    name: "own-picture-gone",
    noPicture: true,
    draw: () => createElement(Avatar, { ...mira, url: "/gone.png" }),
  },
  {
    name: "own-picture-empty",
    noPicture: true,
    draw: () => createElement(Avatar, { ...mira, url: "", size: 64 }),
  },
];
