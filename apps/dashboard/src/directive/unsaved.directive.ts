"use client";

import { useEffect, useEffectEvent, useRef, type RefObject } from "react";

import { useTurn } from "../util/stream/stream-turn-context.ts";
import { settleTypedWords } from "../util/typed-words.ts";

/**
 * THE PART OF A PAGE THAT ONE SAVE STORES. The page says whether anything in it still waits
 * to be stored, as it does for its Save and Discard buttons. Once nothing does any more,
 * saved or given up, the words typed into the part are settled, and leaving asks nobody
 * about them. A refused save leaves the part unsaved, and the question comes.
 *
 * Every page that stays on screen after a save calls it, and so does a window whose boxes
 * outlive its closing. `part` stands round the boxes of that one save and round no others: a
 * form beside them with a save of its own keeps its words.
 */
export function useUnsaved(
  part: RefObject<HTMLElement | null>,
  /** Something in the part is not stored yet. */
  unsaved: boolean,
): void {
  const turn = useTurn();
  const turnId = turn?.id;
  /** Words typed before this code was there are marked, and nothing has stored them: only what was unsaved here is settled. */
  const wasUnsaved = useRef(false);

  const settle = useEffectEvent(() => {
    if (part.current !== null) settleTypedWords(part.current, turn);
  });
  useEffect(() => {
    if (wasUnsaved.current && !unsaved) settle();
    wasUnsaved.current = unsaved;
  }, [unsaved]);

  // No event tells the turn of words typed before the code came, and once React has drawn the
  // box again it looks as if it was drawn with them. So the page says it, and once more when
  // the turn has its id: at the very first drawing there is none.
  const keep = useEffectEvent(() => turn?.touched());
  useEffect(() => {
    if (unsaved) keep();
  }, [unsaved, turnId]);
}
