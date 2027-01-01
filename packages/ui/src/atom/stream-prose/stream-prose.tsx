"use client";

import { memo, useMemo, type ComponentProps, type ReactElement } from "react";

import type { Cell, Piece } from "../../type/stream/piece.types.ts";
import { piecesOf } from "../../util/stream/stream-markdown.ts";
import { useWords } from "../../words/words.ts";
import styles from "./stream-prose.module.css";
import { words } from "./words.ts";

/**
 * ONE BLOCK OF AN ANSWER'S PROSE, FROM ITS PIECES: headings, lists, code, quotes,
 * tables and links in the stream's own reading type, with no card around them.
 *
 * Every word goes in as a child and none is read as HTML. An address is taken as
 * it is: whoever makes a link sees to it that it may be followed. The part sets
 * no size for its letters, the box around it does.
 *
 * @example
 * <div className="text-base-content text-sm leading-6">
 *   <StreamPieces pieces={[{ kind: "paragraph", pieces: [{ kind: "text", text: "Saved." }] }]} />
 * </div>
 */
export const StreamPieces = memo(function StreamPieces({
  pieces,
  "aria-hidden": ariaHidden,
  "data-testid": testId,
}: {
  pieces: readonly Piece[];
  "aria-hidden"?: ComponentProps<"div">["aria-hidden"];
  "data-testid"?: string;
}) {
  return (
    <div
      className="block min-w-0"
      aria-hidden={ariaHidden}
      data-testid={testId}
    >
      <div className={styles["fc-stream-prose"]}>{drawn(pieces)}</div>
    </div>
  );
});

/**
 * ONE BLOCK OF AN ANSWER'S PROSE, READ AS MARKDOWN: {@link StreamPieces} with the
 * pieces of a text. What the text holds of HTML is shown as it was written.
 *
 * @example
 * <div className="text-base-content text-sm leading-6">
 *   <StreamProse source="The page has a **larger title**." />
 * </div>
 */
export function StreamProse({
  source,
  "aria-hidden": ariaHidden,
  "data-testid": testId,
}: {
  /** The block as the assistant wrote it. */
  source: string;
  "aria-hidden"?: ComponentProps<"div">["aria-hidden"];
  "data-testid"?: string;
}) {
  const pieces = useMemo(() => piecesOf(source), [source]);
  return (
    <StreamPieces
      pieces={pieces}
      aria-hidden={ariaHidden}
      data-testid={testId}
    />
  );
}

/** The pieces in their order. They have no names of their own, so the place of each is its key. */
function drawn(pieces: readonly Piece[]): ReactElement[] {
  return pieces.map((piece, index) => <Drawn key={index} piece={piece} />);
}

/** One piece as its element. A kind without a case does not pass the types. */
function Drawn({ piece }: { piece: Piece }): ReactElement {
  switch (piece.kind) {
    case "heading": {
      const Heading = `h${piece.level}` as const;
      return <Heading>{drawn(piece.pieces)}</Heading>;
    }
    case "paragraph":
      return <p>{drawn(piece.pieces)}</p>;
    case "quote":
      return <blockquote>{drawn(piece.pieces)}</blockquote>;
    case "strong":
      return <strong>{drawn(piece.pieces)}</strong>;
    case "em":
      return <em>{drawn(piece.pieces)}</em>;
    case "del":
      return <del>{drawn(piece.pieces)}</del>;
    case "list": {
      const rows = piece.items.map((item, index) => (
        <li key={index}>{drawn(item)}</li>
      ));
      if (piece.start === null) return <ul>{rows}</ul>;
      return (
        <ol start={piece.start === 1 ? undefined : piece.start}>{rows}</ol>
      );
    }
    case "table":
      return <Table head={piece.head} rows={piece.rows} />;
    case "codeBlock": {
      const language =
        piece.language === null ? undefined : `language-${piece.language}`;
      return (
        <pre>
          <code className={language}>{piece.text}</code>
        </pre>
      );
    }
    case "code":
      return <code>{piece.text}</code>;
    case "text":
      return <>{piece.text}</>;
    case "link":
      return (
        <a
          href={piece.href}
          title={piece.title || undefined}
          target="_blank"
          rel="noopener noreferrer"
        >
          {drawn(piece.pieces)}
        </a>
      );
    case "task":
      return <TaskSign isDone={piece.isDone} />;
    case "rule":
      return <hr />;
    case "break":
      return <br />;
  }
}

/** A table in a box that scrolls sideways. */
function Table({
  head,
  rows,
}: {
  head: readonly Cell[];
  rows: readonly (readonly Cell[])[];
}) {
  return (
    <div className={styles["fc-stream-prose-scroll"]}>
      <table>
        <thead>
          <tr>
            {head.map((cell, index) => (
              <th key={index} align={cell.align ?? undefined}>
                {drawn(cell.pieces)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, row) => (
            <tr key={row}>
              {cells.map((cell, index) => (
                <td key={index} align={cell.align ?? undefined}>
                  {drawn(cell.pieces)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Whether a task is done: a sign and no field, so there is nothing to tick. */
function TaskSign({ isDone }: { isDone: boolean }) {
  const { done, toDo } = useWords(words);
  const icon = isDone ? "lucide--square-check" : "lucide--square";
  return (
    <>
      <span
        className={`${styles["fc-stream-prose-task"]} iconify ${icon}`}
        role="img"
        aria-label={isDone ? done : toDo}
      />{" "}
    </>
  );
}
