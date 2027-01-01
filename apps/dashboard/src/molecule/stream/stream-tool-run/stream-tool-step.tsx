"use client";

import { useState } from "react";

import { useWords } from "@frame/ui/words/words.ts";

import type { StreamToolText } from "../../../type/stream/stream.types.ts";
import type { ToolRunStep } from "../../../util/stream/stream-answer-blocks.ts";
import styles from "./stream-tool-run.module.css";
import { words } from "./words.ts";

/** The line of a detail, where it may wrap. */
const QUIET_CLASS = "text-base-content/60 text-xs leading-5";

interface StreamToolStepProps {
  step: ToolRunStep;
  /** Something stands below it in the list, and the rail leads there. */
  isFollowed: boolean;
}

/**
 * ONE STEP OF A RUN. Where it is known what was asked or what came back, its words are a button
 * that shows both below them, as plain text: nothing in them is read as a format. Whether it is
 * open is kept here, and a press alone changes it.
 */
export function StreamToolStep({ step, isFollowed }: StreamToolStepProps) {
  const said = useWords(words);
  const [open, setOpen] = useState(false);
  const { asked, came } = step;
  // A step's words wrap: unfolded, nothing of what was done is cut.
  const wordsClassName = `text-sm leading-6 break-words ${step.tone}`;
  const label = <span className={wordsClassName}>{step.label}</span>;

  return (
    <li
      className="flex min-w-0 gap-2"
      data-status={step.status}
      data-testid="stream-tool-step"
    >
      <span
        className="flex w-4 shrink-0 flex-col items-center"
        aria-hidden="true"
      >
        <span className="flex h-6 items-center">
          <span className={`iconify size-3.5 ${step.icon}`} />
        </span>
        {isFollowed && <span className="bg-base-content/15 w-px grow" />}
      </span>
      <span className="flex min-w-0 flex-col pb-1.5">
        {asked === null && came === null ? (
          label
        ) : (
          <button
            type="button"
            className="flex max-w-full cursor-pointer items-center gap-1.5 text-start"
            aria-expanded={open}
            onClick={() => setOpen((before) => !before)}
            data-testid="stream-tool-step-toggle"
          >
            {label}
            <span
              className={`${styles.stepChevron} iconify lucide--chevron-right size-3.5 shrink-0`}
              aria-hidden="true"
            />
          </button>
        )}
        <Detail detail={step.detail} testId="stream-tool-step-detail" />
        {step.parts.map((part, index) => (
          <span key={index} className="flex min-w-0 items-baseline gap-1.5">
            <span className={wordsClassName}>{part.label}</span>
            <Detail detail={part.detail} />
          </span>
        ))}
        {open && asked !== null && (
          <PlainText
            heading={said.asked}
            shown={asked}
            testId="stream-tool-step-asked"
          />
        )}
        {open && came !== null && (
          <PlainText
            heading={said.came}
            shown={came}
            testId="stream-tool-step-came"
          />
        )}
      </span>
    </li>
  );
}

/** One line of what the step, or a part of it, was called with. */
function Detail({
  detail,
  testId,
}: {
  detail: string | null;
  testId?: string;
}) {
  if (!detail) return null;
  return (
    <span
      className={`truncate ${QUIET_CLASS}`}
      title={detail}
      data-ground-ink=""
      data-testid={testId}
    >
      {detail}
    </span>
  );
}

/** A text letter by letter in a box that scrolls, under its heading, and below it whether it was cut. */
function PlainText({
  heading,
  shown,
  testId,
}: {
  heading: string;
  shown: StreamToolText;
  testId: string;
}) {
  const said = useWords(words);
  return (
    <>
      <span className={QUIET_CLASS} data-ground-ink="">
        {heading}
      </span>
      <div
        className="bg-base-200 rounded-field max-h-48 overflow-auto p-2 font-mono text-[11px] leading-snug"
        data-testid={testId}
      >
        <div className="break-all whitespace-pre-wrap">{shown.text}</div>
      </div>
      {shown.isCut && (
        <span className={QUIET_CLASS} data-ground-ink="">
          {said.cut}
        </span>
      )}
    </>
  );
}
