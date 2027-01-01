"use client";

import { useEffect, useRef } from "react";

import { useRights } from "@frame/data/person/person-provider.ts";
import {
  usePublish,
  usePublishMaker,
} from "@frame/data/publish/use-publish.ts";
import { textOf } from "@frame/data/service/error-message.service.ts";
import { useToast } from "@frame/ui/service/toast.service.ts";
import { useWords } from "@frame/ui/words/words.ts";

import {
  outcomeOf,
  phaseOf,
  publishRuns,
} from "../../service/deployment.service.ts";
import { words } from "./words.ts";

/**
 * How the publish stands and the way to start one. Short messages say that the one of this
 * window began, why a press came to nothing, and how any publish ended, whoever started it.
 */
function useToldPublish() {
  const said = useWords(words);
  const toast = useToast();
  const { state, locked, refusal, press } = usePublish();
  /** What was known when a message was last thought of. At the first drawing that is what is known now. */
  const before = useRef({ state, refusal });
  /** This window pressed, and nothing was told of it yet. */
  const pressed = useRef(false);

  useEffect(() => {
    const last = before.current;
    before.current = { state, refusal };
    const outcome = outcomeOf(last.state, state, pressed.current);
    if (refusal !== null && refusal !== last.refusal)
      toast.error(textOf(refusal));
    else if (pressed.current && publishRuns(state)) toast.info(said.publishing);
    else if (outcome?.result === "published")
      toast.success(
        outcome.url === null ? said.published : said.publishedAt(outcome.url),
      );
    else if (outcome?.result === "failed")
      toast.error(outcome.errorMessage ?? said.publishFailed);
    else return;
    pressed.current = false;
  }, [state, refusal, toast, said]);

  function publish(): void {
    pressed.current = true;
    void press();
  }

  return { state, locked, publish };
}

/**
 * THE OPEN SITE'S BUTTON in the command bar: Publish, for who may publish. It says how far a
 * publish is while one is under way, and cannot be pressed then. On a phone it is its sign
 * alone, and its words are there for a screen reader and as its tooltip.
 */
export function CommandBarSite() {
  const said = useWords(words);
  const maker = usePublishMaker();
  const mayPublish = useRights().has("workspace.deployment.publish");
  // Before the cases in which nothing is drawn: who may only look hears how a publish ended, too.
  const { state, locked, publish } = useToldPublish();
  if (maker === null || !mayPublish) return null;

  const phase = phaseOf(state);
  const publishing = phase === "building" || phase === "staging";
  /** What Publish says while a publish is under way, and its name otherwise. */
  let label = said.publish;
  if (phase === "building") label = said.building;
  if (phase === "staging") label = said.deploying;
  return (
    <span className="shrink-0 lg:ms-3">
      <button
        type="button"
        className="btn btn-primary btn-sm max-sm:btn-square gap-1.5 sm:min-w-28"
        disabled={locked}
        aria-busy={publishing ? "true" : undefined}
        data-phase={phase}
        title={label}
        onClick={publish}
        data-testid="command-bar-publish"
      >
        {publishing ? (
          <span className="loading loading-spinner loading-xs" />
        ) : (
          <span className="iconify lucide--rocket size-4" aria-hidden="true" />
        )}
        <span className="max-sm:sr-only">{label}</span>
      </button>
    </span>
  );
}
