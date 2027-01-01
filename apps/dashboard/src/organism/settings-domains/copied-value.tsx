"use client";

import { useEffect, useState } from "react";

import { copyText } from "@frame/ui/util/secure-context.util.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { words } from "./words.ts";

/** How long a copy button keeps its "Copied" confirmation up. */
const COPIED_FLASH_MS = 1500;

/** A value to read, with a button that copies it. */
export function CopiedValue({
  legend,
  value,
  copyLabel,
}: {
  legend: string;
  value: string;
  /** What the button says to a screen reader. */
  copyLabel: string;
}) {
  const said = useWords(words);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_FLASH_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy(): Promise<void> {
    await copyText(value);
    setCopied(true);
  }

  return (
    <fieldset className="fieldset">
      <legend className="fieldset-legend">{legend}</legend>
      <div className="flex items-center gap-2">
        <code className="bg-base-200 border-base-300 rounded-field min-w-0 flex-1 border px-3 py-2 font-mono text-sm break-all select-all">
          {value}
        </code>
        <div className="relative">
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-square"
            aria-label={copyLabel}
            onClick={() => void copy()}
          >
            {copied ? (
              <span
                className="iconify lucide--check text-success size-4"
                aria-hidden="true"
              />
            ) : (
              <span
                className="iconify lucide--copy size-4"
                aria-hidden="true"
              />
            )}
          </button>
          {copied && (
            <span
              className="bg-neutral text-neutral-content rounded-field absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 text-xs whitespace-nowrap"
              role="status"
            >
              {said.copied}
            </span>
          )}
        </div>
      </div>
    </fieldset>
  );
}
