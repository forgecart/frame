import {
  createElement,
  useEffect,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from "react";

import type { PartState } from "@frame/ui/sheet/part-state.ts";

import {
  ChatMessageInput,
  type ChatMessageInputHandle,
} from "./chat-message-input.tsx";

/** What the surface around the bar says of its height. */
const SURFACE = { "--fc-stream-view-h": "100dvh" } as CSSProperties;

/** `box` in a piece of the bar at the foot of the window, and `before` over it. */
function barWith(box: ReactNode, before?: ReactNode) {
  return createElement(
    "div",
    { className: "flex min-h-[calc(100vh-3rem)] flex-col" },
    before,
    createElement(
      "footer",
      {
        className:
          "fc-command-bar pointer-events-auto relative isolate mt-auto grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-2 px-3 py-2 max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-0.5 max-sm:ps-1.5 max-sm:pe-2 sm:gap-3 sm:px-4 lg:gap-0 lg:px-0",
        style: SURFACE,
      },
      createElement("div", {
        className: "fc-glass absolute inset-0 -z-10 rounded-[inherit]",
        "aria-hidden": true,
      }),
      createElement("div", { className: "flex h-12.5 items-center lg:ps-2" }),
      createElement(
        "div",
        {
          className:
            "grid min-w-0 grid-cols-[max-content_minmax(0,1fr)_max-content] items-end lg:ps-2",
        },
        createElement(
          "div",
          {
            className:
              "block min-w-0 max-lg:col-span-full max-lg:row-start-2 lg:col-start-2 lg:row-start-1",
          },
          box,
        ),
      ),
      createElement("div", {
        className:
          "flex h-12.5 items-center justify-self-end max-sm:hidden lg:pr-4 lg:pl-3",
      }),
    ),
  );
}

interface ShownProps extends Partial<ComponentProps<typeof ChatMessageInput>> {
  /** What stands in the box. */
  text?: string;
}

/** The box with a text in it. */
function Shown({ text = "", ...props }: ShownProps) {
  const [box, setBox] = useState<ChatMessageInputHandle | null>(null);
  useEffect(() => box?.hold(text), [box, text]);
  return barWith(
    createElement(ChatMessageInput, {
      onSend: () => true,
      onStop: () => undefined,
      ...props,
      ref: setBox,
    }),
  );
}

function shown(name: string, props: ShownProps = {}): PartState {
  return { name, draw: () => createElement(Shown, props) };
}

function button(label: string, onClick?: () => void) {
  return createElement(
    "button",
    { type: "button", className: "btn btn-ghost btn-sm", onClick },
    label,
  );
}

/** What the check boxes of `tried` say at the beginning. */
const SETTINGS = {
  disabled: false,
  sendable: true,
  queueing: false,
  stoppable: false,
  stopping: false,
  /** What a send is answered. */
  taken: true,
};

/** The box with a button in each of its places, and over it what sets it and what it told. */
function Tried() {
  const [box, setBox] = useState<ChatMessageInputHandle | null>(null);
  const [settings, setSettings] = useState(SETTINGS);
  const [sent, setSent] = useState<readonly string[]>([]);
  const [stops, setStops] = useState(0);
  const { taken, ...props } = settings;

  const checks = Object.entries(settings).map(([name, checked]) =>
    createElement(
      "label",
      { key: name, className: "flex items-center gap-2" },
      createElement("input", {
        type: "checkbox",
        className: "checkbox checkbox-sm",
        checked,
        onChange: () =>
          setSettings((before) => ({ ...before, [name]: !checked })),
      }),
      name,
    ),
  );
  const before = createElement(
    "div",
    { className: "flex flex-wrap items-center gap-4" },
    checks,
    button("Put a sentence", () => box?.putSentence("make the title larger")),
    button("Hold a draft", () => box?.hold("A kept draft")),
    createElement("p", { "data-testid": "sent" }, JSON.stringify(sent)),
    createElement("p", { "data-testid": "stops" }, stops),
  );
  return barWith(
    createElement(
      ChatMessageInput,
      {
        ...props,
        ref: setBox,
        top: createElement(
          "div",
          { className: "fc-chat-piece" },
          button("Over"),
        ),
        start: button("Before"),
        besideStop: button("Beside"),
        onSend: (text) => {
          setSent((earlier) => [...earlier, text]);
          return taken;
        },
        onStop: () => setStops((count) => count + 1),
      },
      button("Behind"),
    ),
    before,
  );
}

export const states: PartState[] = [
  shown("empty"),
  shown("written", { text: "Make the title larger" }),
  shown("grown", {
    text: [
      "Add a page that says who we are.",
      "Put our address on it.",
      "Add a picture of the shop.",
      "Write it in short sentences.",
      "Put a link to it at the foot.",
    ].join("\n"),
  }),
  shown("working", { stoppable: true, queueing: true }),
  shown("closed", { disabled: true }),
  { name: "tried", noPicture: true, draw: () => createElement(Tried) },
];
