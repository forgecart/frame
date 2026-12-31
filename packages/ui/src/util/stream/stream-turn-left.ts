/** The mark of a page the merchant has gone on from. */
const LEFT = "[data-stream-turn-left]";

/**
 * A window stays with the page that opened it, and is out of sight while the
 * merchant is on another page of the conversation (`styles/core/overlay.css`).
 * Until they are back no key is meant for it.
 */
export function waitsOutOfSight(window: Element): boolean {
  return window.closest(LEFT) !== null;
}
