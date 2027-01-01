/**
 * WHETHER THE READER IS WITH THE END of something that grows, so that it is moved along with it. Only going up
 * leaves the end. That it is further away than it was says nothing: a text that is being written has grown again
 * before the word of our own scroll comes.
 */
export class ReaderAtEnd {
  stays = true;
  private top = 0;
  private readonly slackPx: number;

  /** `slackPx`: how near the end is still at the end. */
  constructor(slackPx: number) {
    this.slackPx = slackPx;
  }

  /** The box was scrolled, by the reader or by us. */
  scrolled({
    scrollTop,
    scrollHeight,
    clientHeight,
  }: Pick<Element, "scrollTop" | "scrollHeight" | "clientHeight">): void {
    const isNear = scrollHeight - scrollTop - clientHeight < this.slackPx;
    if (isNear) this.stays = true;
    else if (scrollTop < this.top) this.stays = false;
    this.top = scrollTop;
  }
}
