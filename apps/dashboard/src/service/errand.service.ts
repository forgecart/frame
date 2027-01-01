import { shownSoFar } from "@frame/ui/util/markdown-in-writing.ts";
import { createStore, type StoreApi } from "zustand";

import type { ChatConfirmation } from "../type/chat-composer.types.ts";
import type { ChatReplyEnding } from "../type/chat-outbox.types.ts";
import type { ErrandCard, ErrandTab } from "../type/errand.types.ts";
import type {
  StreamAnswerLine,
  StreamChatTurn,
  StreamSaidLine,
  StreamState,
  StreamTurn,
} from "../type/stream/stream.types.ts";
import { errandEnd } from "../util/errand/errand-end.ts";
import { isReadAtOnce } from "../util/errand/errand-first-words.ts";
import { errandWords } from "../util/errand/errand-words.ts";
import {
  appendSaid,
  endAnswers,
  isGrowing,
  openAnswer,
  settleAnswers,
  settleTool,
  withdrawSaid,
  writeAnswer,
} from "../util/stream/stream-chat-turns.ts";
import { EMPTY_STREAM } from "../util/stream/stream-turns.ts";
import type { StreamStore } from "./stream.service.ts";

const DONE = "Done";
const STOPPED = "Stopped";

/** How long the tab stands when the errand is over: with one word, with a whole line, and with that line while the next errand waits. */
const WORD_MS = 1400;
const LINE_MS = 8000;
const LINE_BEFORE_NEXT_MS = 3000;

/** What a screen reader is told, once at each end. */
const BEGINS_WORDS = "The assistant is working on it.";
const SPEAKS_WORDS = "The assistant answered.";

/** What is shown of the errand, worked out from the rest once for each change. */
interface ErrandView {
  /** What stands on the bar's edge; `null` while there is no errand. */
  readonly tab: ErrandTab | null;
  /** What was done, for the empty box; `null` when nothing is to be confirmed there. */
  readonly confirmation: ChatConfirmation | null;
  /** The question and its answer on the card over the bar; none while there is no card. */
  readonly lines: readonly StreamChatTurn[];
  /** The card stands open. */
  readonly isShown: boolean;
  /** The assistant is done, and what it answered was not opened, or was folded away: it can be had. */
  readonly offered: boolean;
  /** The errand's beginning and its end, in words. */
  readonly status: string;
}

/** The errand with all that changes it. */
export interface ErrandStore extends ErrandView {
  /** A reply is on its way, or none is. */
  setStreaming(is: boolean): void;
  /** The connection went: until something of the reply is heard again, its end says nothing. */
  setOffline(): void;
  /** The conversation is in view, in the column. The card goes when that changes, and does not come back. */
  setInColumn(is: boolean): void;
  /** The bar's box says whether it has something else to show than a confirmation, or no room for one. */
  mindBox(isTaken: () => boolean): void;
  /** The person sends something: the card folds away, and what was done before is said no more. */
  onSent(): void;
  /** The confirmation goes. */
  letGo(): void;
  /** The errand opens where it is read, with all that was answered to it. */
  show(): void;
  /** The tab was pressed: what it tells of opens, or folds away again. */
  toggle(): void;
  /** The person uses the bar, or what stands over it: a card that came up by itself stays. */
  keep(): void;
  /** The card folds away; the answer on it can be had back. */
  fold(): void;
  /** The person's message was sent, just now or out of the queue: its errand begins. */
  begin(line: StreamSaidLine, isTyped: boolean): void;
  /** The reply is on its way. */
  awaitAnswer(at: number): void;
  /**
   * One line of the reply. The first line of a reply nothing was asked for here belongs to a question
   * from before the page was loaded: its errand is under way again.
   */
  answer(line: StreamAnswerLine, at: number): void;
  /** A step of the reply came back. */
  settleTool(toolId: string, failed: boolean): void;
  /** The reply is out of hearing. */
  settleAnswers(): void;
  /** The person's message was never taken: there is no errand. */
  withdraw(entryId: string): void;
  /** The reply is over. */
  end(ending: ChatReplyEnding): void;
  /** Whoever made the store is gone: no timer is left, and it listens to nothing any more. */
  dispose(): void;
}

const NOTHING: ErrandView = {
  tab: null,
  confirmation: null,
  lines: [],
  isShown: false,
  offered: false,
  status: "",
};

/**
 * THE ERRAND: one thing that a person asked for, and the assistant is doing.
 *
 * What was asked and what is answered to it stand out of sight while the errand is under way, and the tab
 * says what it is at. At the end the box says what was done, or the conversation opens, if the assistant
 * has anything else to say. For an answer nobody waits until the end: it opens with its first words, where
 * they tell something and nothing was changed before them.
 *
 * It opens where it is read: in the column as lines of `stream`, and where that is out of view on a card
 * over the bar. Once opened they are lines of the conversation, and the rest of the answer is written there.
 */
export function createErrandStore(
  stream: StoreApi<StreamStore>,
): StoreApi<ErrandStore> {
  return createStore<ErrandStore>()((set, get) => {
    /** The question and its answer while the conversation has not taken them in. */
    let kept: StreamState = EMPTY_STREAM;
    /** The question's line in the conversation, once it was taken in; `null` before. */
    let first: string | null = null;
    /** The reply was asked for, and its end was not heard yet. */
    let isOpen = false;
    let isStreaming = false;
    let isInColumn = false;
    /** What the tab says of an errand that is over, for as long as it says it. */
    let over: ErrandTab | null = null;
    let overEnds: ReturnType<typeof setTimeout> | undefined;
    let confirmed: ChatConfirmation | null = null;
    let announced = "";
    let card: ErrandCard | null = null;
    /** The first words of its answer were there to be read: from then on the person has it in hand. */
    let areWordsOut = false;
    let errands = 0;
    /** The connection went while the reply was written, and nothing of it was heard since. */
    let isMissed = false;
    /** Whether a confirmation cannot be read in the box. */
    let isBoxTaken: () => boolean = () => false;
    /** Something is being changed here, and is shown when that is done. */
    let isChanging = false;

    /** The one way the errand changes: what is shown of it is worked out once, at the end. */
    function change(by: () => void): void {
      isChanging = true;
      try {
        by();
      } finally {
        isChanging = false;
      }
      publish();
    }

    function publish(): void {
      const before = get();
      const isUnderWay = isOpen && isStreaming;
      const tab = tabNow(isUnderWay);
      const lines = cardLines();
      const isShown = card?.folded === false && lines.length > 0;
      const canBeHad =
        kept.turns.some(({ kind }) => kind === "answer") || lines.length > 0;
      set({
        tab: isSameTab(before.tab, tab) ? before.tab : tab,
        confirmation: confirmed,
        lines: isSameList(before.lines, lines) ? before.lines : lines,
        isShown,
        offered: !isUnderWay && !isShown && canBeHad,
        status: announced,
      });
    }

    function tabNow(isUnderWay: boolean): ErrandTab | null {
      if (over !== null || !isUnderWay) return over;
      return { mark: "working", words: errandWords(wholeLines()) };
    }

    function cardLines(): readonly StreamChatTurn[] {
      if (card === null) return [];
      const lines = exchange();
      return lines.at(0)?.id === card.first ? lines : linesFrom(card.first);
    }

    /** The errand that stands: its question, and all that was answered to it so far. */
    function exchange(): readonly StreamChatTurn[] {
      const lines = chatLines(kept.turns);
      return lines.length > 0 ? lines : linesFrom(first);
    }

    function answered(): readonly StreamAnswerLine[] {
      return exchange().flatMap((turn) =>
        turn.kind === "answer" ? turn.lines : [],
      );
    }

    /** What was answered, without a text that is still being written. */
    function wholeLines(): readonly StreamAnswerLine[] {
      return answered().filter((line) => !isGrowing(line));
    }

    /** The conversation's lines from `from` on, up to the next question. */
    function linesFrom(from: string | null): readonly StreamChatTurn[] {
      const lines = chatLines(
        stream.getState().entries.map(({ turn }) => turn),
      );
      const start = lines.findIndex(({ id }) => id === from);
      if (start === -1) return [];
      const next = lines.findIndex(
        ({ kind }, at) => at > start && kind === "said",
      );
      return lines.slice(start, next === -1 ? undefined : next);
    }

    function open(): void {
      errands += 1;
      isMissed = false;
      areWordsOut = false;
      first = null;
      kept = { ...EMPTY_STREAM, stream: `errand-${String(errands)}` };
      isOpen = true;
    }

    /**
     * Words of a text that is still being written, as far as they can be shown. The first ones open the
     * conversation, once for each errand, where it does not stand open already.
     */
    function hear(): void {
      const growing = answered().findLast(isGrowing);
      const question = exchange().at(0)?.id;
      if (growing === undefined || question === undefined || areWordsOut)
        return;
      if (!isReadAtOnce(shownSoFar(growing.text), wholeLines())) return;
      areWordsOut = true;
      if (isCardOpen()) return;
      tell();
      if (!isInColumn)
        card = { first: question, folded: false, untouched: true };
    }

    function isCardOpen(): boolean {
      return card?.folded === false && cardLines().length > 0;
    }

    /** The question and its answer become lines of the conversation. `false` when they are already. */
    function tell(): boolean {
      const lines = chatLines(kept.turns);
      const question = lines.at(0);
      if (question === undefined || !stream.getState().take(lines))
        return false;
      first = question.id;
      kept = EMPTY_STREAM;
      return true;
    }

    function show(): void {
      const question = exchange().at(0)?.id;
      if (question === undefined) return;
      const isNew = tell();
      if (!isInColumn) card = { first: question, folded: false };
      else if (!isNew) stream.getState().toFoot();
    }

    function fold(): void {
      if (card !== null) card = { ...card, folded: true };
    }

    /** It was done: the tab says so, and `words` say what. In the box where they are seen there, else on the tab. */
    function confirm(words: string | null): void {
      announced = words === null ? `${DONE}.` : `${DONE}: ${words}`;
      const isInBox = words !== null && !isBoxTaken();
      if (isInBox) confirmed = { words };
      if (words === null || isInBox)
        stand({ mark: "done", words: DONE }, WORD_MS);
      else stand({ mark: "done", words }, LINE_MS);
    }

    /** A card that came up by itself goes. What was opened in the column and is out of view now can be had here. */
    function keepAtHand(): void {
      if (card?.untouched === true) fold();
      if (first === null || isInColumn || card !== null) return;
      card = { first, folded: true };
    }

    /**
     * The assistant has something to say. In a column that was opened already its reader is left in place,
     * and a card that was folded away over the words does not come back by itself.
     */
    function speak(): void {
      const question = exchange().at(0)?.id;
      stand(null);
      announced = SPEAKS_WORDS;
      if (question === undefined) return;
      tell();
      const isFoldedAway =
        areWordsOut && card?.first === question && card.folded;
      if (!isInColumn && !isFoldedAway)
        card = { first: question, folded: false };
    }

    /** The conversation the errand belonged to was left: nothing of it stands in the bar. */
    function forget(): void {
      first = null;
      kept = EMPTY_STREAM;
      card = null;
      confirmed = null;
      stand(null);
      announced = "";
    }

    /** The tab says `words` for so long, or with `null` nothing of an errand that is over. */
    function stand(words: ErrandTab, ms: number): void;
    function stand(words: null): void;
    function stand(words: ErrandTab | null, ms?: number): void {
      clearTimeout(overEnds);
      over = words;
      if (ms === undefined) return;
      overEnds = setTimeout(() => {
        change(() => {
          over = null;
        });
      }, ms);
    }

    const stopListening = stream.subscribe((now, before) => {
      if (!isChanging && now.entries !== before.entries) publish();
    });

    return {
      ...NOTHING,

      setStreaming: (is) =>
        change(() => {
          isStreaming = is;
        }),
      setOffline() {
        isMissed = true;
      },
      setInColumn: (is) =>
        change(() => {
          if (is !== isInColumn) card = null;
          isInColumn = is;
        }),
      mindBox(isTaken) {
        isBoxTaken = isTaken;
      },
      onSent: () =>
        change(() => {
          card = null;
          confirmed = null;
        }),
      letGo: () =>
        change(() => {
          confirmed = null;
        }),
      show: () => change(show),
      toggle: () =>
        change(() => {
          const isOfErrand = cardLines().at(0)?.id === exchange().at(0)?.id;
          if (isCardOpen() && isOfErrand) fold();
          else show();
        }),
      keep: () =>
        change(() => {
          if (card?.untouched === true)
            card = { first: card.first, folded: card.folded };
        }),
      fold: () => change(fold),
      begin: (line, isTyped) =>
        change(() => {
          // One that had to wait comes while the answer before it is read: it opens at its end.
          const isReading = !isTyped && first !== null;
          open();
          areWordsOut = isReading;
          kept = appendSaid(kept, line);
          if (isTyped || over === null) {
            stand(null);
            announced = BEGINS_WORDS;
            return;
          }
          // The errand before it has only just ended: that is still seen, and heard.
          stand(over, over.words === DONE ? WORD_MS : LINE_BEFORE_NEXT_MS);
          announced = `${announced} ${BEGINS_WORDS}`;
        }),
      awaitAnswer: (at) =>
        change(() => {
          if (first !== null) stream.getState().awaitAnswer(at, "reply");
          else kept = openAnswer(kept, at);
        }),
      answer: (line, at) =>
        change(() => {
          isMissed = false;
          if (!isOpen) open();
          if (first !== null) stream.getState().answer(line, at);
          else kept = writeAnswer(kept, line, at);
          hear();
        }),
      settleTool: (toolId, failed) =>
        change(() => {
          kept = settleTool(kept, toolId, failed);
          stream.getState().settleTool(toolId, failed);
        }),
      settleAnswers: () =>
        change(() => {
          kept = settleAnswers(kept);
          stream.getState().settleAnswers();
        }),
      withdraw: (entryId) =>
        change(() => {
          isOpen = false;
          kept = withdrawSaid(kept, entryId);
          stream.getState().withdrawSaid(entryId);
        }),
      end: (ending) =>
        change(() => {
          const wasOpen = isOpen;
          isOpen = false;
          kept = endAnswers(kept);
          stream.getState().endAnswers();
          if (ending === "left") {
            forget();
            return;
          }
          if (!wasOpen || isMissed) return;
          const end = errandEnd(answered(), ending);
          if (end.kind === "quiet") {
            confirm(end.confirmation);
            keepAtHand();
          }
          if (end.kind === "stopped") {
            stand({ mark: "stopped", words: STOPPED }, WORD_MS);
            announced = `${STOPPED}.`;
          }
          if (end.kind === "speaks") speak();
        }),
      dispose() {
        clearTimeout(overEnds);
        stopListening();
      },
    };
  });
}

/** What was said to the assistant and what it answered: no page, and no line that a workplace runs. */
function chatLines(turns: readonly StreamTurn[]): readonly StreamChatTurn[] {
  return turns
    .filter((turn) => turn.kind !== "page")
    .filter((line) => line.kind === "answer" || line.handoff === null);
}

function isSameTab(a: ErrandTab | null, b: ErrandTab | null): boolean {
  return a?.mark === b?.mark && a?.words === b?.words;
}

function isSameList(
  a: readonly StreamChatTurn[],
  b: readonly StreamChatTurn[],
): boolean {
  return a.length === b.length && a.every((line, at) => line === b[at]);
}
