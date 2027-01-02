"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { ConfirmModal } from "@frame/ui/atom/confirm-modal/confirm-modal.tsx";
import type {
  ShellLayout,
  ShellLeaveCheck,
  ShellLeaving,
  ShellQuestion,
} from "@frame/ui/type/stream/shell-layout.types.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { useStreamLayout } from "../../service/stream-layout.service.ts";
import { useStreamRouter } from "../../service/stream-router.service.ts";
import { useStreamStore } from "../../service/stream.service.ts";
import { typedWordsStand, watchTypedWords } from "../../util/typed-words.ts";
import { words } from "./words.ts";

/** The question that is on the screen. */
interface Asking {
  /** What would take the pages away. */
  readonly leaving: ShellLeaving;
  answer(leave: boolean): void;
}

/**
 * THE FRAME AND ITS ONE QUESTION, before typed words go with the open pages.
 *
 * Signing out destroys the frame and all that stands in it, and a switch of the
 * layout draws the open page anew. Words that would be lost are asked about once.
 * Before a switch of the layout the router then goes to the page in view, which is
 * the one the other layout opens.
 *
 * `children` are the shell with the open pages in it.
 */
export function LayoutAlpha({ children }: { children?: ReactNode }) {
  const stream = useStreamStore();
  const router = useStreamRouter();
  const said = useWords(words);
  const { layout, setLeaveCheck, clearLeaveCheck } = useStreamLayout();
  const [asking, setAsking] = useState<Asking | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const shell = hostRef.current;
    if (shell === null) return;
    let waiting: Asking | null = null;

    /** Something would go with the pages: what one says is not saved, or words somebody typed. */
    const wouldLose = (leaving: ShellLeaving): boolean => {
      // A switch of the layout leaves the bar as it is.
      const gone = leaving === "sign-out" ? "frame" : "column";
      return stream.getState().holding || typedWordsStand(shell, gone);
    };

    function ask(leaving: ShellLeaving): Promise<boolean> {
      return new Promise((resolve) => {
        waiting = {
          leaving,
          answer(leave) {
            waiting = null;
            setAsking(null);
            resolve(leave);
          },
        };
        setAsking(waiting);
      });
    }

    const check: ShellLeaveCheck = {
      asks: wouldLose,
      async mayLeave(leaving) {
        // One question at a time: a second one is a no to one still waiting.
        waiting?.answer(false);
        if (wouldLose(leaving) && !(await ask(leaving))) return false;
        if (leaving === "switch") await router.standOnView();
        return true;
      },
    };
    const stopWatching = watchTypedWords(shell);
    setLeaveCheck(check);
    return () => {
      clearLeaveCheck(check);
      stopWatching();
    };
  }, [stream, router, setLeaveCheck, clearLeaveCheck]);

  const question = asking && questionBefore(asking.leaving, layout, said);
  return (
    <div ref={hostRef} className="contents">
      <div className="contents" inert={asking !== null}>
        {children}
      </div>

      {/* The open pages are about to go, so the one question stands over the whole frame, and
          nothing in it answers meanwhile. */}
      {asking && question && (
        <ConfirmModal
          screen
          title={question.title}
          message={question.message}
          confirmLabel={question.yes}
          confirmClass="btn-primary"
          onConfirmed={() => asking.answer(true)}
          onCancelled={() => asking.answer(false)}
        />
      )}
    </div>
  );
}

/** The words of the question. Nobody here opens another shop, so there are none for that. */
function questionBefore(
  leaving: ShellLeaving,
  layout: ShellLayout,
  said: (typeof words)["en"],
): ShellQuestion {
  if (leaving === "sign-out")
    return {
      title: said.signOut,
      message: said.signOutHint,
      yes: said.signOutYes,
    };
  return layout === "stream"
    ? {
        title: said.toClassic,
        message: said.toClassicHint,
        yes: said.switchYes,
      }
    : {
        title: said.toStream,
        message: said.toStreamHint,
        yes: said.switchYes,
      };
}
