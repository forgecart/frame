import {
  createElement,
  Fragment,
  useEffect,
  useState,
  type KeyboardEvent,
} from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";
import type { ShellLeaveCheck } from "@frame/ui/type/stream/shell-layout.types.ts";

import {
  RightbarProvider,
  useRightbar,
} from "../../service/rightbar.service.ts";
import { useStreamLayout } from "../../service/stream-layout.service.ts";
import { Rightbar } from "./rightbar.tsx";

/** The drawer, open once it is drawn. It comes at once: a picture does not wait until it has slid in. */
function Opened() {
  const { open } = useRightbar();
  useEffect(() => open(), [open]);
  return createElement(
    Fragment,
    null,
    createElement(
      "style",
      null,
      ".drawer-side, .drawer-side > * { transition: none; }",
    ),
    createElement(Rightbar),
  );
}

/** Asks before every switch, and the answer is no. */
const no: ShellLeaveCheck = {
  asks: () => true,
  mayLeave: async () => false,
};

/** The drawer with the buttons that the focus goes back to, in a box that counts each Escape that reaches it. */
function Tried() {
  const { open } = useRightbar();
  const { setLeaveCheck, clearLeaveCheck } = useStreamLayout();
  const [escapes, setEscapes] = useState(0);
  const [saysNo, setSaysNo] = useState(false);

  useEffect(() => {
    if (!saysNo) return;
    setLeaveCheck(no);
    return () => clearLeaveCheck(no);
  }, [saysNo, setLeaveCheck, clearLeaveCheck]);

  return createElement(
    "div",
    {
      onKeyDown: ({ key }: KeyboardEvent) => {
        if (key === "Escape") setEscapes((count) => count + 1);
      },
    },
    createElement("p", null, `Escape came through ${escapes} times`),
    createElement(
      "div",
      { "data-testid": "opener-box" },
      createElement(
        "button",
        { type: "button", className: "btn btn-sm", onClick: open },
        "Theme",
      ),
    ),
    createElement(
      "button",
      { type: "button", className: "fc-nav-opener btn btn-sm" },
      "Navigation",
    ),
    createElement(
      "label",
      null,
      createElement("input", {
        type: "checkbox",
        checked: saysNo,
        onChange: () => setSaysNo(!saysNo),
      }),
      " Say no to a switch",
    ),
    createElement(Rightbar),
  );
}

export const states: PartState[] = [
  {
    name: "open",
    draw: () => createElement(RightbarProvider, null, createElement(Opened)),
  },
  {
    name: "tried",
    noPicture: true,
    draw: () => createElement(RightbarProvider, null, createElement(Tried)),
  },
];
