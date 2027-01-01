import type { ChatComposerLook } from "../type/chat-composer.types.ts";

/**
 * THE CHAT COMPOSER'S LOOK in the command bar: a plain field on the bar's tinted glass, as
 * high at every width of its edge, the box as tall as the round controls beside it at
 * rest and four lines at most, and the controls on the box's last line, the send arrow
 * behind the words while there are any. It is that line alone: what stands over it are
 * pieces of their own above the bar (styles/pages/layout.css). On a phone the line is
 * drawn closer and the empty box's words are smaller, so that they can be read; what one
 * types keeps its size, for a phone zooms into a box with a smaller one.
 *
 * Every class list is a full literal, so Tailwind's source scan generates it.
 */
export const CHAT_COMPOSER_LOOK: ChatComposerLook = {
  root: "rounded-box border-base-content/15 ring-accent/60 bg-base-100 flex flex-col gap-1.5 border-(length:--line-width) px-2.5 py-[calc(0.5rem+1px-var(--line-width))] text-base leading-6 max-sm:px-1.5",
  over: "fc-command-bar-pieces",
  row: "flex min-w-0 items-end gap-1 max-sm:gap-0",
  // The placeholder never wraps: a wrapped one counts into the box's scroll height, and an emptied box would keep its lines.
  box: "text-base-content placeholder:text-base-content/60 m-0 max-h-26 min-h-8 w-full min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-1 text-base leading-6 placeholder:truncate focus:outline-none max-sm:px-0.5 max-sm:text-ellipsis max-sm:placeholder:text-sm/6",
  mirror: "px-1 py-1 text-base leading-6 max-sm:px-0.5",
  stop: "btn btn-error btn-sm btn-circle shrink-0 max-sm:ms-1",
  stopIcon: "iconify lucide--square size-3.5",
  send: "btn btn-accent btn-sm btn-circle shrink-0",
  sendIcon: "iconify lucide--arrow-up size-4",
};
