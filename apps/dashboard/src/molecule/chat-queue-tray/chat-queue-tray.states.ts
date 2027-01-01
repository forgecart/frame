import {
  createElement,
  Fragment,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
} from "react";

import type { Row } from "@frame/data/chat/chats.ts";
import type { PartState } from "@frame/ui/sheet/part-state.ts";

import { overTheBar } from "../../sheet/over-the-bar.ts";
import { ChatQueueTray } from "./chat-queue-tray.tsx";

/** A made-up message, with the number of its pictures. */
interface Message {
  readonly id: string;
  readonly text: string;
  readonly pictures?: number;
  readonly runId?: string | null;
}

function picturesOf({ id, pictures = 0 }: Message) {
  return Array.from({ length: pictures }, (_, index) => ({
    id: `${id}-picture-${index + 1}`,
    kind: "image/png",
    bytes: 1000,
  }));
}

/** The message as the engine gives one that waits. */
function rowOf(message: Message): Row {
  return {
    id: message.id,
    kind: "person",
    place: null,
    text: message.text,
    cut: false,
    tool: null,
    callId: null,
    failed: false,
    stopped: false,
    takenBack: false,
    byMemberId: null,
    runId: message.runId ?? null,
    runEnd: null,
    pictures: picturesOf(message),
    crash: null,
    at: new Date("2026-06-01T12:00:00Z"),
  };
}

function unsentOf(message: Message) {
  return {
    id: message.id,
    text: message.text,
    pictures: picturesOf(message),
  };
}

const TITLE: Message = {
  id: "title",
  text: "Make the title larger",
  runId: "run-title",
};
const PAGE: Message = {
  id: "page",
  text: "Add a page that says who we are",
  pictures: 2,
  runId: "run-page",
};
const SENTENCES: Message = {
  id: "sentences",
  text: "Write it in short sentences",
};
const COLOUR: Message = {
  id: "colour",
  text: "Change the colour of the buttons",
  runId: "run-colour",
};
const ADDRESS: Message = {
  id: "address",
  text: "Put our address at the foot",
  runId: "run-address",
};
const LINK: Message = {
  id: "link",
  text: "Put a link to it in the menu",
  runId: "run-link",
};

/** The tray of a conversation in which nothing is pressed. */
const AT_REST: ComponentProps<typeof ChatQueueTray> = {
  threadId: "one",
  waiting: [],
  unsent: [],
  hasReason: false,
  isStopping: false,
  takingBack: new Set(),
  wasTakenBack: () => false,
  onTakeBack: () => undefined,
  onTakeAway: () => undefined,
};

function shown(
  name: string,
  waiting: readonly Message[],
  unsent: readonly Message[] = [],
): PartState {
  const props = {
    ...AT_REST,
    waiting: waiting.map(rowOf),
    unsent: unsent.map(unsentOf),
  };
  return {
    name,
    draw: () => overTheBar(createElement(ChatQueueTray, props)),
  };
}

/** What the event `frame-queue` brings. What is left out is empty or false. */
interface Queue {
  readonly threadId?: string | null;
  readonly waiting?: readonly Message[];
  readonly unsent?: readonly Message[];
  readonly hasReason?: boolean;
  readonly isStopping?: boolean;
  /** The runs that are being taken back. */
  readonly takingBack?: readonly string[];
  /** The messages that were taken back. */
  readonly takenBack?: readonly string[];
}

/** The tray of the queue that the event `frame-queue` of the window brought last, a box to write in, and what the buttons told. */
function Given() {
  const [queue, setQueue] = useState<Queue>({});
  const [told, setTold] = useState<readonly string[]>([]);
  useEffect(() => {
    const take = (event: Event) =>
      setQueue((event as CustomEvent<Queue>).detail);
    window.addEventListener("frame-queue", take);
    return () => window.removeEventListener("frame-queue", take);
  }, []);

  const props = useMemo(() => {
    const takenBack = new Set(queue.takenBack);
    return {
      threadId: queue.threadId === undefined ? "one" : queue.threadId,
      waiting: (queue.waiting ?? []).map(rowOf),
      unsent: (queue.unsent ?? []).map(unsentOf),
      hasReason: queue.hasReason ?? false,
      isStopping: queue.isStopping ?? false,
      takingBack: new Set(queue.takingBack),
      wasTakenBack: (id: string) => takenBack.has(id),
    };
  }, [queue]);
  const tell = (what: string) => setTold((before) => [...before, what]);
  return createElement(
    Fragment,
    null,
    createElement("textarea", { "aria-label": "Box" }),
    createElement("p", { "data-testid": "told" }, told.join(", ")),
    overTheBar(
      createElement(ChatQueueTray, {
        ...props,
        onTakeBack: (runId) => tell(`back ${runId}`),
        onTakeAway: (id) => tell(`away ${id}`),
      }),
    ),
  );
}

export const states: PartState[] = [
  shown("one", [TITLE]),
  shown("three", [TITLE, PAGE], [SENTENCES]),
  shown("five-folded", [TITLE, PAGE, COLOUR, ADDRESS, LINK]),
  { name: "given", noPicture: true, draw: () => createElement(Given) },
];
