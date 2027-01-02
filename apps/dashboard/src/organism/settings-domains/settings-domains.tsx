"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import type { DomainUse, OwnDomain } from "@frame/data/domains/domains.ts";
import { stepOf, type DomainStep } from "@frame/data/domains/step.ts";
import { useDomains } from "@frame/data/domains/use-domains.ts";
import { textOf } from "@frame/data/service/error-message.service.ts";
import { BusyButton } from "@frame/ui/atom/busy-button/busy-button.tsx";
import { ConfirmModal } from "@frame/ui/atom/confirm-modal/confirm-modal.tsx";
import { EmptyState } from "@frame/ui/atom/empty-state/empty-state.tsx";
import { ErrorState } from "@frame/ui/atom/error-state/error-state.tsx";
import { StatusBadge } from "@frame/ui/atom/status-badge/status-badge.tsx";
import { PageHeader } from "@frame/ui/molecule/page-header/page-header.tsx";
import { PageSkeleton } from "@frame/ui/molecule/page-skeleton/page-skeleton.tsx";
import type { AsyncStatus } from "@frame/ui/type/home.types.ts";
import type { StatusBadgeEntry } from "@frame/ui/type/status-badge.types.ts";
import { useLoadingPhase } from "@frame/ui/util/loading-policy.util.ts";
import { visibilityGatedTicks } from "@frame/ui/util/visibility-poll.util.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { useUnsaved } from "../../directive/unsaved.directive.ts";
import { useTurn } from "../../util/stream/stream-turn-context.ts";
import { CopiedValue } from "./copied-value.tsx";
import { nameTyped } from "./name-typed.ts";
import { words } from "./words.ts";

/** How long the page waits before it asks again how far its domains are. */
const POLL_MS = 10_000;

/** The phase of the list → the state of a reading. */
const READING: Record<ReturnType<typeof useDomains>["phase"], AsyncStatus> = {
  loading: "loading",
  ready: "success",
  error: "error",
};

/** What a domain can be for, in the order of the choice. */
const USES: readonly DomainUse[] = ["dashboard", "storefront"];

/** The five steps as one badge vocabulary: the words on the tone each step speaks in. */
const domainSteps = (
  said: typeof words.en,
): Record<DomainStep["step"], StatusBadgeEntry> => ({
  live: { label: said.live, tone: "success" },
  waiting: { label: said.waiting, tone: "warning" },
  elsewhere: { label: said.elsewhere, tone: "warning" },
  certifying: { label: said.certifying, tone: "warning" },
  taken: { label: said.taken, tone: "error" },
});

/**
 * The draft of the domain to connect, and its one call. It belongs to the page and
 * not to the card, so that what was typed outlives a list that is read anew.
 * `tell` says why a call was refused, and with no words that nothing is wrong.
 */
function useConnecting(
  enter: ReturnType<typeof useDomains>["enter"],
  tell: (refusal: string) => void,
) {
  const [typed, setTyped] = useState("");
  const [use, setUse] = useState<DomainUse>(USES[0]);
  /** No domain was found in what was typed when `Connect` was pressed. */
  const [isNoAddress, setIsNoAddress] = useState(false);
  const [connecting, setConnecting] = useState(false);
  /** A call runs. The state says so one drawing later, and a second press can come before that. */
  const callRuns = useRef(false);

  async function connect(): Promise<void> {
    if (callRuns.current) return;
    tell("");
    const name = nameTyped(typed);
    setIsNoAddress(name === null);
    if (name === null) return;
    callRuns.current = true;
    setConnecting(true);
    try {
      await enter(name, use);
      // Only what was sent goes: words typed meanwhile are the next domain.
      setTyped((now) => (now === typed ? "" : now));
    } catch (fault) {
      tell(textOf(fault));
    }
    callRuns.current = false;
    setConnecting(false);
  }

  return {
    typed,
    type(text: string): void {
      setTyped(text);
      setIsNoAddress(false);
    },
    use,
    setUse,
    isNoAddress,
    connecting,
    connect,
  };
}

/**
 * Settings → Domains: a card that connects a domain, then the shop's own domains,
 * how far each of them is, and the entry its owner still has to make. While one of
 * them is on its way, the page asks again by itself. A domain is disconnected after
 * one question.
 */
export function SettingsDomains() {
  const said = useWords(words);
  const { phase, domains, moving, reload, askAgain, enter, takeBack } =
    useDomains();
  const drawn = useLoadingPhase({ status: READING[phase], data: domains });
  const near = useTurn()?.near ?? true;

  const [errorMessage, setErrorMessage] = useState("");
  const connecting = useConnecting(enter, setErrorMessage);
  const connectCard = useRef<HTMLElement>(null);
  useUnsaved(connectCard, connecting.typed !== "");
  /** The name of the domain that the question is about. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  /** A call to disconnect runs, which the state also says one drawing later. */
  const disconnectRuns = useRef(false);

  useEffect(() => {
    if (!moving) return;
    const ticks = visibilityGatedTicks(POLL_MS, () => askAgain(true), { near });
    return () => ticks.end();
  }, [moving, near, askAgain]);

  /** The question stays, busy, until the answer, and goes after a refusal too. */
  async function disconnect(name: string): Promise<void> {
    if (disconnectRuns.current) return;
    disconnectRuns.current = true;
    setDisconnecting(true);
    setErrorMessage("");
    try {
      await takeBack(name);
    } catch (fault) {
      setErrorMessage(textOf(fault));
    }
    disconnectRuns.current = false;
    setDisconnecting(false);
    setConfirming(null);
  }

  return (
    <>
      <div
        className="@container/page flex flex-col"
        data-testid="settings-domains"
      >
        <PageHeader
          title={said.title}
          level="section"
          loading={drawn === "skeleton"}
        />

        {drawn === "error" && (
          <ErrorState
            variant="card"
            title={said.failedTitle}
            description={said.failedDescription}
            onRetry={reload}
          />
        )}
        {drawn === "skeleton" && (
          <PageSkeleton layout="settings-card" header={false} sections={1} />
        )}
        {drawn === "content" && domains && (
          <div className="flex flex-col gap-6">
            {errorMessage && (
              <div data-testid="domains-error">
                <ErrorState
                  title={said.notDone}
                  description={errorMessage}
                  retryLabel={null}
                />
              </div>
            )}

            <ConnectCard card={connectCard} {...connecting} />

            <section className="card">
              <div className="card-body gap-4 p-4 @xl/page:p-5">
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-semibold">{said.connected}</h3>
                </div>

                {domains.names.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {domains.names.map((domain) => (
                      <DomainRow
                        key={domain.id}
                        domain={domain}
                        onDisconnect={() => setConfirming(domain.name)}
                        {...stepOf(domain, domains.site, domains.names)}
                      />
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    variant="card"
                    icon="lucide--globe"
                    title={said.emptyTitle}
                    description={said.emptyDescription}
                  />
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {confirming !== null && (
        <ConfirmModal
          title={said.disconnectTitle(confirming)}
          message={said.disconnectMessage}
          confirmLabel={said.disconnect}
          busyLabel={said.disconnecting}
          busy={disconnecting}
          onConfirmed={() => void disconnect(confirming)}
          onCancelled={() => {
            if (!disconnectRuns.current) setConfirming(null);
          }}
        />
      )}
    </>
  );
}

function ConnectCard({
  card,
  typed,
  type,
  use,
  setUse,
  isNoAddress,
  connecting,
  connect,
}: ReturnType<typeof useConnecting> & {
  card: RefObject<HTMLElement | null>;
}) {
  const said = useWords(words);
  return (
    <section ref={card} className="card">
      <div className="card-body gap-4 p-4 @xl/page:p-5">
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-semibold">{said.connectTitle}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            className="input input-sm w-full @xl/page:w-auto @xl/page:max-w-xs"
            aria-label={said.address}
            aria-invalid={isNoAddress ? "true" : undefined}
            placeholder={said.addressHint}
            value={typed}
            onChange={(event) => type(event.target.value)}
          />
          {/* In a narrow column it follows the box; where box, choice and button
              stand side by side, it has a line of its own below them. */}
          {isNoAddress && (
            <p className="label text-error w-full text-xs whitespace-normal @xl/page:order-last">
              {said.noAddress}
            </p>
          )}
          <select
            className="select select-sm w-full @xl/page:w-auto @xl/page:max-w-xs"
            aria-label={said.use}
            value={use}
            onChange={(event) => setUse(event.target.value as DomainUse)}
          >
            {USES.map((each) => (
              <option key={each} value={each}>
                {said[each]}
              </option>
            ))}
          </select>
          <BusyButton
            type="button"
            className="btn btn-primary btn-sm gap-2"
            label={said.connect}
            busyLabel={said.connecting}
            busy={connecting}
            disabled={typed === ""}
            onClick={() => void connect()}
          />
        </div>
      </div>
    </section>
  );
}

function DomainRow({
  domain: { name, use },
  step,
  entry,
  onDisconnect,
}: Pick<DomainStep, "step" | "entry"> & {
  domain: OwnDomain;
  onDisconnect: () => void;
}) {
  const said = useWords(words);
  return (
    <li
      className="rounded-box border-base-300 flex flex-wrap items-center gap-3 border p-4"
      data-testid={`domain-${name}`}
      data-state={step}
    >
      <div className="rounded-field bg-base-200 flex size-10 shrink-0 items-center justify-center">
        <span className="iconify lucide--globe size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <span className="font-medium break-words">{name}</span>
        <div className="text-base-content/60 text-sm">{said[use]}</div>
      </div>

      {/* Badge and button travel as one group: in a narrow column it takes its
          own line under the name; from 36rem up it sits inline at the row's end. */}
      <div className="flex w-full flex-wrap items-center gap-2 @xl/page:ml-auto @xl/page:w-auto">
        <StatusBadge map={domainSteps(said)} value={step} />
        <button
          type="button"
          className="btn btn-ghost btn-xs text-error"
          onClick={onDisconnect}
        >
          {said.disconnect}
        </button>
      </div>

      {entry && (
        <div className="flex w-full flex-col gap-2">
          <p className="text-base-content/60 text-sm">{said.makeEntries}</p>
          <CopiedValue
            legend={said.entryName(entry.type)}
            value={entry.name}
            copyLabel={said.copyName}
          />
          <CopiedValue
            legend={said.entryValue(entry.type)}
            value={entry.value}
            copyLabel={said.copyValue}
          />
          <p className="label text-xs whitespace-normal">{said.keepEntry}</p>
        </div>
      )}
    </li>
  );
}
