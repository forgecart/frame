import { borderBoxOf } from "../overview/dl-observe-size.ts";

/**
 * ONE TURN'S READER — watches the turn's article and asks its frame to read
 * the page at most once per animation frame: on every resize of the article
 * (whose border-box height, lines included, is the height the turn keeps) and
 * on every mutation under it (a title leaving its loading skeleton late).
 */
export class TurnReader {
  private resize: ResizeObserver | null = null;
  private mutation: MutationObserver | null = null;
  private scheduled = 0;
  private measured: number | null = null;
  private readonly read: (height: number) => void;

  /** `read` receives the article's last measured height, rounded. */
  constructor(read: (height: number) => void) {
    this.read = read;
  }

  arm(article: HTMLElement): void {
    if (
      typeof ResizeObserver === "undefined" ||
      typeof MutationObserver === "undefined"
    )
      return;
    this.stop();
    this.resize = new ResizeObserver((entries) => {
      const entry = entries.at(-1);
      if (entry !== undefined)
        this.measured = Math.round(borderBoxOf(entry).height);
      this.schedule();
    });
    this.mutation = new MutationObserver(() => {
      this.schedule();
    });
    this.resize.observe(article);
    this.mutation.observe(article, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  stop(): void {
    this.resize?.disconnect();
    this.mutation?.disconnect();
    this.resize = null;
    this.mutation = null;
    cancelAnimationFrame(this.scheduled);
    this.scheduled = 0;
  }

  private schedule(): void {
    if (this.scheduled !== 0) return;
    this.scheduled = requestAnimationFrame(() => {
      this.scheduled = 0;
      if (this.measured !== null) this.read(this.measured);
    });
  }
}
