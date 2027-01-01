"use client";

import { useEffect } from "react";

import type { OwnDomain } from "@frame/data/domains/domains.ts";
import { stepOf, type DomainStep } from "@frame/data/domains/step.ts";
import { useDomains } from "@frame/data/domains/use-domains.ts";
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

import { useTurn } from "../../util/stream/stream-turn-context.ts";
import { CopiedValue } from "./copied-value.tsx";
import { words } from "./words.ts";

/** How long the page waits before it asks again how far its domains are. */
const POLL_MS = 10_000;

/** The phase of the list → the state of a reading. */
const READING: Record<ReturnType<typeof useDomains>["phase"], AsyncStatus> = {
  loading: "loading",
  ready: "success",
  error: "error",
};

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
 * Settings → Domains: the shop's own domains, how far each of them is, and the
 * entry its owner still has to make. While one of them is on its way, the page
 * asks again by itself.
 */
export function SettingsDomains() {
  const said = useWords(words);
  const { phase, domains, moving, reload, askAgain } = useDomains();
  const drawn = useLoadingPhase({ status: READING[phase], data: domains });
  const near = useTurn()?.near ?? true;

  useEffect(() => {
    if (!moving) return;
    const ticks = visibilityGatedTicks(POLL_MS, () => askAgain(true), { near });
    return () => ticks.end();
  }, [moving, near, askAgain]);

  return (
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
  );
}

function DomainRow({
  domain: { name, use },
  step,
  entry,
}: Pick<DomainStep, "step" | "entry"> & { domain: OwnDomain }) {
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

      {/* In a narrow column the badge takes its own line under the name; from
          36rem up it sits inline at the row's end. */}
      <div className="flex w-full flex-wrap items-center gap-2 @xl/page:ml-auto @xl/page:w-auto">
        <StatusBadge map={domainSteps(said)} value={step} />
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
