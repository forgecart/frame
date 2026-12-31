import { createElement, useRef } from "react";

import { Skeleton } from "../atom/skeleton/skeleton.tsx";
import { useToast } from "../service/toast.service.ts";
import type { PartState } from "../sheet/part-state.ts";
import { usePageLoad } from "./page-load.util.ts";

/** A page that shows which of its answers it got: the first read takes four seconds, each later one takes one. */
function Page({ first }: { first?: string }) {
  const reads = useRef(0);
  const toast = useToast();
  const load = usePageLoad((signal) => {
    signal.addEventListener("abort", () => toast.info("A read was dropped"));
    reads.current += 1;
    const answer = `Answer ${reads.current}`;
    const wait = reads.current === 1 ? 4000 : 1000;
    return new Promise<string>((told) => setTimeout(told, wait, answer));
  }, first);
  return createElement(
    "div",
    null,
    createElement(
      "button",
      { type: "button", className: "btn btn-sm", onClick: load.reload },
      "Read again",
    ),
    load.skeleton && createElement(Skeleton),
    load.ready && createElement("p", null, load.state.data),
  );
}

export const states: PartState[] = [
  { name: "read", noPicture: true, draw: () => createElement(Page) },
  {
    name: "sent-along",
    noPicture: true,
    draw: () => createElement(Page, { first: "Sent with the page" }),
  },
];
