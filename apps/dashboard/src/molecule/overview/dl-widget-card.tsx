"use client";

import type { ReactNode } from "react";

import { EmptyState } from "@frame/ui/atom/empty-state/empty-state.tsx";
import { ErrorState } from "@frame/ui/atom/error-state/error-state.tsx";

import type {
  DlWidgetEmpty,
  DlWidgetError,
  DlWidgetFace,
  DlWidgetSkeletonSpec,
} from "../../type/overview/design-language.types.ts";
import { DlWidgetSkeleton } from "./dl-widget-skeleton.tsx";

/** The grey shapes of a card that names none. */
const DEFAULT_SKELETON: DlWidgetSkeletonSpec = { shape: "stack" };

interface DlWidgetCardProps {
  title: string;
  subtitle?: string;
  /** The id of the card in a test. Its body has it too, with the name of the face behind it. */
  testId: string;
  face?: DlWidgetFace;
  skeleton?: DlWidgetSkeletonSpec;
  empty?: DlWidgetEmpty | null;
  error?: DlWidgetError | null;
  /** `machine` gives the words and the buttons of the card the colours of the dark theme; its glass stays that of the page. */
  surface?: "glass" | "machine";
  padded?: boolean;
  /** The body takes the height that is left in the card, as a column. */
  fill?: boolean;
  /** Newer content is on its way: the old one stays, a little paler. */
  refreshing?: boolean;
  retryBusy?: boolean;
  /** What stands at the right of the head. */
  action?: ReactNode;
  /** The content, drawn in the face `loaded` alone. */
  children?: ReactNode;
  onRetry?: () => void;
  onEmptyAction?: () => void;
}

/**
 * The one card of the home page, with a head that always stays and one of four
 * faces below it. A card that could not load says so inside itself and draws no
 * second card.
 *
 * It holds no data: its caller says which face it has. The ids for a test are
 * made here and nowhere else, so no page can forget one.
 */
export function DlWidgetCard({
  title,
  subtitle = "",
  testId,
  face = "loaded",
  surface = "glass",
  padded = true,
  fill = false,
  refreshing = false,
  action,
  ...body
}: DlWidgetCardProps) {
  const bodyClasses = [
    padded && "p-4",
    fill && "flex min-h-0 flex-1 flex-col",
    "motion-safe:transition-opacity",
    refreshing && "opacity-60",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="block h-full min-w-0">
      <section
        className="card relative flex h-full flex-col"
        data-testid={testId}
        data-theme={surface === "machine" ? "forgecart-dark" : undefined}
        aria-busy={face === "loading" ? "true" : undefined}
      >
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-base-200 p-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 max-w-prose text-sm text-base-content/50">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">{action}</div>
        </div>

        <div className={bodyClasses}>
          <Body testId={testId} face={face} {...body} />
        </div>
      </section>
    </div>
  );
}

function Body({
  testId,
  face,
  skeleton = DEFAULT_SKELETON,
  empty = null,
  error = null,
  retryBusy = false,
  children,
  onRetry,
  onEmptyAction,
}: Omit<DlWidgetCardProps, "title">) {
  switch (face) {
    case "loading":
      return (
        <div data-testid={`${testId}-skeleton`}>
          <DlWidgetSkeleton spec={skeleton} />
        </div>
      );
    case "empty":
      return (
        empty && (
          <div data-testid={`${testId}-empty`}>
            <EmptyState
              variant={empty.variant}
              icon={empty.icon}
              title={empty.title}
              description={empty.description}
              actionLabel={empty.actionLabel}
              onAction={onEmptyAction}
            />
          </div>
        )
      );
    case "error":
      return (
        error && (
          <div data-testid={`${testId}-error`}>
            <ErrorState
              variant="card"
              tone="error"
              inset
              title={error.title}
              description={error.description}
              retryLabel={error.retryLabel}
              busy={retryBusy}
              onRetry={onRetry}
            />
          </div>
        )
      );
    default:
      return children;
  }
}
