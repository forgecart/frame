"use client";

import { useState } from "react";

import { useWords } from "@frame/ui/words/words.ts";

import type { StreamToolLine } from "../../../type/stream/stream.types.ts";
import { toolRunView } from "../../../util/stream/stream-answer-blocks.ts";
import styles from "./stream-tool-run.module.css";
import { words } from "./words.ts";

interface StreamToolRunProps {
  /** The run's own id in the document — what ties the row to the panel it unfolds. */
  runId: string;
  steps: readonly StreamToolLine[];
  /** The answer is still being written and this run is its last block. */
  last?: boolean;
}

/**
 * THE TOOLS AN ANSWER CALLED BETWEEN TWO PIECES OF ITS PROSE, AS ONE ROW. While the run is live
 * the row reads the step in flight under the one shimmer; at rest it is one muted line — the one
 * step's own words, or a count — with a chevron after it. Pressing it unfolds the steps as a
 * timeline under it, and pressing it again folds them.
 *
 * It opens and closes by the merchant's press alone: a step that joins, comes back or fails never
 * moves it. Whether it is open is kept here, so it is gone with the row.
 *
 * The row is a real button: it says whether its steps are unfolded and names the panel that holds
 * them. The panel is inert while folded, so nothing in it is reached by the keyboard or read out
 * until the row is pressed. No rule and no ground: the row starts where the prose starts.
 */
export function StreamToolRun({
  runId,
  steps,
  last = false,
}: StreamToolRunProps) {
  const said = useWords(words);
  /** The steps are unfolded. */
  const [open, setOpen] = useState(false);
  const view = toolRunView(steps, last);
  const panelId = `stream-tool-run-${runId}`;

  return (
    <div className="block min-w-0">
      <div
        className={styles["fc-stream-tool-run"]}
        data-state={view.live ? "live" : "settled"}
        data-open={open ? "" : undefined}
        data-testid="stream-tool-run"
      >
        <button
          type="button"
          className="text-base-content/60 hover:text-base-content flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 text-start text-sm leading-6"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((before) => !before)}
          data-ground-ink=""
          data-testid="stream-tool-run-toggle"
        >
          <span
            className={`min-w-0 truncate ${view.tone}`}
            data-testid="stream-tool-run-label"
          >
            {view.label}
          </span>
          <span
            className={`${styles["fc-stream-tool-run-chevron"]} iconify lucide--chevron-right size-3.5 shrink-0`}
            aria-hidden="true"
          />
        </button>
        <div
          className={styles["fc-stream-tool-run-panel"]}
          id={panelId}
          inert={!open}
        >
          <ol
            className={styles["fc-stream-tool-run-steps"]}
            aria-label={said.steps}
            data-testid="stream-tool-run-steps"
          >
            {view.steps.map((step, index) => (
              <li
                key={step.key}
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
                  {(index < view.steps.length - 1 || view.done) && (
                    <span className="bg-base-content/15 w-px grow" />
                  )}
                </span>
                <span className="flex min-w-0 flex-col pb-1.5">
                  {/* A step's words wrap: unfolded, nothing of what was done is cut. */}
                  <span
                    className={`text-sm leading-6 break-words ${step.tone}`}
                  >
                    {step.label}
                  </span>
                  {step.detail && (
                    <span
                      className="text-base-content/60 truncate text-xs leading-5"
                      title={step.detail}
                      data-ground-ink=""
                      data-testid="stream-tool-step-detail"
                    >
                      {step.detail}
                    </span>
                  )}
                </span>
              </li>
            ))}
            {view.done && (
              <li
                className="text-base-content/80 flex min-w-0 gap-2"
                data-testid="stream-tool-run-done"
              >
                <span
                  className="flex h-6 w-4 shrink-0 items-center justify-center"
                  aria-hidden="true"
                >
                  <span className="iconify lucide--check size-3.5" />
                </span>
                <span className="text-sm leading-6">{said.done}</span>
              </li>
            )}
          </ol>
        </div>
      </div>
    </div>
  );
}
