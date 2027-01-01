import type { StreamTurnOutlet } from "../../service/stream-turn-outlet.service.ts";
import type {
  DrawnTurnPage,
  TurnDrawing,
  TurnDrawTarget,
} from "../../type/stream/turn-route.types.ts";

import { urlPath } from "./stream-url.ts";

/**
 * ONE TURN'S PAGE, KEPT IN STEP WITH ITS URL: `follow(url, draw)` draws the
 * URL's page through the turn outlet and, while the `draw` count stands, KEEPS
 * the page it holds when the URL moves under it — re-bound when only the query
 * or the fragment moved, re-seated when the URL is another pane of the page that
 * hosts it — and draws a fresh one when the count did.
 *
 * Drawing is asynchronous — a page's code loads first — so every clear raises a
 * generation, and a draw that resolves under a newer one is dropped instead of
 * shown. A move that arrives while a page is still loading is applied the moment
 * it is drawn. A draw that FAILS — the page's code did not load — is handed to
 * the caller, which says so in the page's place; `retry()` draws it again.
 */
export class TurnPageDrawer {
  private drawing: TurnDrawing | null = null;
  private generation = 0;
  private readonly outlet: StreamTurnOutlet;
  private readonly target: TurnDrawTarget;

  constructor(outlet: StreamTurnOutlet, target: TurnDrawTarget) {
    this.outlet = outlet;
    this.target = target;
  }

  /** The caller shows `url`'s page already, drawn by the server; `null` when its code did not load. */
  hold(url: string, draw: number, page: DrawnTurnPage | null): void {
    this.drawing = { url, seated: url, moving: false, draw, page };
  }

  /** The caller shows `url`'s page, drawn at `draw`. */
  follow(url: string, draw: number): void {
    const drawing = this.drawing;
    if (drawing === null || drawing.draw !== draw) {
      void this.draw(url, draw);
      return;
    }
    if (drawing.url === url) return;
    drawing.url = url;
    if (drawing.page !== null && !drawing.moving)
      this.move(drawing, drawing.page);
  }

  /** Draw the followed URL's page again — after a failure. */
  retry(): void {
    const drawing = this.drawing;
    if (drawing !== null) void this.draw(drawing.url, drawing.draw);
  }

  /** The caller shows nothing. */
  clear(): void {
    this.generation += 1;
    this.drawing = null;
    this.target.clear();
  }

  private async draw(url: string, draw: number): Promise<void> {
    this.clear();
    const generation = this.generation;
    const drawing: TurnDrawing = {
      url,
      seated: url,
      moving: false,
      draw,
      page: null,
    };
    this.drawing = drawing;
    let page: DrawnTurnPage | null;
    try {
      page = await this.outlet.render(url);
    } catch (error) {
      if (generation === this.generation) this.target.failed(error);
      return;
    }
    if (generation !== this.generation || page === null) return;
    drawing.page = page;
    this.target.drawn(page);
    // Moved while its page was loading: the page takes the newer URL.
    if (drawing.url !== url) this.move(drawing, page);
  }

  /** The held page takes the drawing's URL from the one it stands on. */
  private move(drawing: TurnDrawing, page: DrawnTurnPage): void {
    if (urlPath(drawing.seated) !== urlPath(drawing.url)) {
      void this.reseat(drawing, page);
      return;
    }
    this.seat(drawing, this.outlet.rebind(page, drawing.url));
  }

  /**
   * Another pane of the page the caller holds: the pane's code loads first,
   * and the swap is made unless the page was cleared meanwhile. One move
   * at a time — a URL that arrives while the pane loads waits, and the page
   * catches up with it once seated. A URL the held page does not host is drawn
   * afresh.
   */
  private async reseat(
    drawing: TurnDrawing,
    page: DrawnTurnPage,
  ): Promise<void> {
    const generation = this.generation;
    const url = drawing.url;
    drawing.moving = true;
    let seated: DrawnTurnPage | null;
    try {
      seated = await this.outlet.reseat(page, url);
      if (generation !== this.generation) return;
    } catch (error) {
      if (generation === this.generation) this.target.failed(error);
      return;
    } finally {
      drawing.moving = false;
    }
    if (seated === null) {
      void this.draw(drawing.url, drawing.draw);
      return;
    }
    this.seat(drawing, seated);
    if (drawing.url !== url) this.move(drawing, seated);
  }

  private seat(drawing: TurnDrawing, page: DrawnTurnPage): void {
    drawing.page = page;
    drawing.seated = page.recognised.url;
    this.target.moved(page);
  }
}
