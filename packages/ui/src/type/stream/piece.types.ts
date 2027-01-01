/** One piece of a formatted text: what it is, and what stands in it. */
export type Piece =
  | {
      readonly kind: "heading";
      readonly level: 1 | 2 | 3 | 4 | 5 | 6;
      readonly pieces: readonly Piece[];
    }
  | {
      readonly kind: "paragraph" | "quote" | "strong" | "em" | "del";
      readonly pieces: readonly Piece[];
    }
  /** `start` is the first number; null is a list with dots. */
  | {
      readonly kind: "list";
      readonly start: number | null;
      readonly items: readonly (readonly Piece[])[];
    }
  | {
      readonly kind: "table";
      readonly head: readonly Cell[];
      readonly rows: readonly (readonly Cell[])[];
    }
  | {
      readonly kind: "codeBlock";
      readonly text: string;
      readonly language: string | null;
    }
  | { readonly kind: "code" | "text"; readonly text: string }
  | {
      readonly kind: "link";
      readonly href: string;
      readonly title: string | null;
      readonly pieces: readonly Piece[];
    }
  /** The sign of a task. It stands first in its row, or first in the first paragraph of it. */
  | { readonly kind: "task"; readonly isDone: boolean }
  | { readonly kind: "rule" | "break" };

export interface Cell {
  readonly align: "left" | "center" | "right" | null;
  readonly pieces: readonly Piece[];
}
