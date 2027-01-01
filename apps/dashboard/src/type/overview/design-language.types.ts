import type { EmptyStateVariant } from "@frame/ui/atom/empty-state/empty-state.types.ts";

/** The one scale of tones for what a badge or a chip says. */
export type DlTone = "neutral" | "info" | "success" | "warning" | "error";

/** A small badge that says how something stands. */
export interface DlStatusChip {
  readonly label: string;
  readonly tone: DlTone;
  /** The whole class of the tone, never put together from pieces: Tailwind reads the code as text. */
  readonly classes: string;
}

/** One row of a list. */
export interface DlListRow {
  readonly id: string;
  readonly name: string;
  readonly sub: string;
  readonly badge: DlStatusChip;
}

/** What a grey cell holds the place of. Each column names its own, so a grey row is as high as a real one. */
export type DlSkeletonColumnShape =
  "text" | "avatar" | "thumb" | "badge" | "actions";

/** What a card shows below its head. */
export type DlWidgetFace = "loaded" | "loading" | "empty" | "error";

/** The body that the grey shapes of a card hold the place of. `ring` is the only round one. */
export type DlWidgetSkeletonShape =
  "chart" | "rank" | "rows" | "grid" | "stack" | "band" | "strip" | "ring";

/** The grey shapes of one card. Only `rows` reads `columns`. */
export interface DlWidgetSkeletonSpec {
  readonly shape: DlWidgetSkeletonShape;
  readonly rows?: number;
  readonly columns?: readonly DlSkeletonColumnShape[];
}

/** What a card says when there is nothing to show yet. */
export interface DlWidgetEmpty {
  readonly icon: string;
  readonly title: string;
  readonly description: string;
  readonly actionLabel: string;
  /** `card` inside a card, `dashed` where the merchant has to go and make the first one. */
  readonly variant: EmptyStateVariant;
}

/** What a card says when it could not load. It says so inside itself, never above the whole page. */
export interface DlWidgetError {
  readonly title: string;
  readonly description: string;
  readonly retryLabel: string;
}
