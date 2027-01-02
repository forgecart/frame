import type { OutgoingPicture } from "@frame/data/chat/chats.ts";
import {
  kindOfPicture,
  MOST_PICTURES,
  type PictureKind,
} from "@frame/data/chat/picture-limits.ts";
import { randomUuid } from "@frame/ui/util/secure-context.util.ts";
import { createStore, type StoreApi } from "zustand";

import { admitBatch } from "../chat-attachment.util.ts";
import * as browser from "./picture-draw.ts";
import {
  fitPictures,
  type DrawPicture,
  type PictureSource,
} from "./picture-fit.ts";

/** Why pictures are not taken, or why the message with them cannot go. */
export type PictureRefusal = "tooMany" | "wrongKind" | "tooLarge";

/** What stands over the box for one picture. */
export interface PictureChip {
  /** Its identity in the list. */
  readonly key: string;
  readonly name: string;
  readonly status: "reading" | "done";
  /** An address of the page's memory; null while the picture is being read. */
  readonly preview: string | null;
}

export interface ComposerAttachments {
  /** One chip per picture, in the order in which they came. */
  readonly chips: readonly PictureChip[];
  /** Files are held over the box — the drop ring. */
  readonly isDragging: boolean;
  /** Nothing is being read or drawn, and the message can go with what is there. */
  readonly isReady: boolean;
  /** Takes one batch, whole or not at all. */
  add(files: readonly File[]): void;
  /**
   * A paste whose clipboard carries FILES (a screenshot) is taken over —
   * default prevented, the files added — while a plain text paste stays the
   * browser's own, as does every paste on a box that takes no files.
   */
  pasted(event: Pick<ClipboardEvent, "clipboardData" | "preventDefault">): void;
  /**
   * The drag handlers ALWAYS prevent the default: a file dropped on the box
   * must never navigate the page to the picture (the browser's default drop
   * action), whatever the state of the box. Only a box that takes files shows
   * the ring and takes them.
   */
  draggedOver(event: DragMove): void;
  dragLeft(event: DragMove): void;
  dropped(event: DragMove & Pick<DragEvent, "dataTransfer">): void;
  /** The file dialog's pick: takes the files and resets the field, so the same file can be picked again. */
  picked(event: Pick<Event, "target">): void;
  /** Takes one out. Those that are left can be larger again. */
  remove(key: string): void;
  /** The pictures as they go with the message; null while `isReady` is false. */
  taken(): readonly OutgoingPicture[] | null;
  /** The message went: no chip is left. */
  clear(): void;
  /** The message came back with its pictures, the very objects that `taken` gave: they stand in front, and none is dropped. */
  putBack(pictures: readonly OutgoingPicture[]): void;
  /** The box is gone: nothing is told any more. */
  end(): void;
}

type DragMove = Pick<DragEvent, "preventDefault" | "stopPropagation">;

/** One picture of the message. */
interface Item {
  chip: PictureChip;
  /** As it came; null while it is being read. */
  source: PictureSource | null;
}

/** What each picture that goes was made of. It is asked when the picture comes back, perhaps to another box. */
const origins = new WeakMap<
  OutgoingPicture,
  { readonly name: string; readonly source: PictureSource }
>();

const previewOf = ({ kind, bytes }: PictureSource) =>
  URL.createObjectURL(new Blob([bytes], { type: kind }));

/** The kind by the first bytes of a file; null too for what cannot be read, such as a folder. */
async function kindOf(file: File): Promise<PictureKind | null> {
  try {
    return kindOfPicture(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  } catch {
    return null;
  }
}

/**
 * THE PICTURES OF ONE MESSAGE — the chips above the box and the ONE path every
 * file takes to become one, whichever way it arrived: a paste whose clipboard
 * carries files, a drop on the box, or the file dialog.
 *
 * Every batch is taken WHOLE or not at all, with one reason. The pictures are
 * made to fit together, always from the files as they came. What is read and
 * drawn goes one after the other, and the message waits for the last of it.
 *
 * One per box, and it lives exactly as long as the box does.
 */
export function makeComposerAttachments(given: {
  tell(reason: PictureRefusal): void;
  /** Whether the box takes files now. */
  mayTake(): boolean;
  readonly sourceOf?: (file: File) => Promise<PictureSource | null>;
  readonly draw?: DrawPicture;
}): StoreApi<ComposerAttachments> {
  const { sourceOf = browser.sourceOf, draw = browser.drawPicture } = given;

  return createStore<ComposerAttachments>()((set, get) => {
    let items: readonly Item[] = [];
    /** The pictures as they go, and for which items they were made; null where those do not fit. */
    let fitted: {
      readonly items: readonly Item[];
      readonly pictures: readonly OutgoingPicture[] | null;
    } = { items, pictures: [] };
    /** What is read and drawn, one after the other, and how much of it is not done. */
    let turn: Promise<void> = Promise.resolve();
    let works = 0;
    /** Counts the messages: a batch that was added for an earlier one is taken no more. */
    let message = 0;
    /** It was told that the pictures that are there do not fit. */
    let isTold = false;
    let ended = false;

    const takesFiles = () => !ended && given.mayTake();
    const isThere = (item: Item) => items.includes(item);

    function show(): void {
      set({
        chips: items.map(({ chip }) => chip),
        isReady:
          works === 0 &&
          items.length <= MOST_PICTURES &&
          fitted.pictures !== null,
      });
    }

    function tell(reason: PictureRefusal): void {
      if (ended) return;
      if (reason === "tooLarge") isTold = true;
      given.tell(reason);
    }

    /** Takes the items out that go, and gives their addresses back. */
    function drop(goes: (item: Item) => boolean): void {
      for (const { chip } of items.filter(goes))
        if (chip.preview !== null) URL.revokeObjectURL(chip.preview);
      items = items.filter((item) => !goes(item));
    }

    function work(run: () => Promise<void>): void {
      works += 1;
      show();
      turn = turn.then(run).finally(() => {
        works -= 1;
        show();
      });
    }

    /** Makes those that are there fit, and again where others are there by then. */
    async function fit(): Promise<void> {
      while (
        fitted.items.length !== items.length ||
        fitted.items.some((item, at) => item !== items[at])
      ) {
        const asked = items;
        // One that cannot be drawn cannot be made smaller.
        const pictures = await fitPictures(
          asked.flatMap(({ source }) => source ?? []),
          draw,
        ).catch(() => null);
        pictures?.forEach((picture, at) => {
          const { chip, source } = asked[at];
          if (source) origins.set(picture, { name: chip.name, source });
        });
        fitted = { items: asked, pictures };
      }
    }

    async function read(item: Item, file: File): Promise<void> {
      item.source = await sourceOf(file).catch(() => null);
      if (!item.source || !isThere(item)) return;
      const preview = previewOf(item.source);
      item.chip = { ...item.chip, status: "done", preview };
      show();
    }

    async function take(files: readonly File[], own: number): Promise<void> {
      const kinds = await Promise.all(files.map(kindOf));
      if (own !== message) return;
      const reason = admitBatch(kinds, items.length);
      if (reason !== null) return tell(reason);

      const batch = files.map(({ name }): Item => ({
        chip: { key: randomUuid(), name, status: "reading", preview: null },
        source: null,
      }));
      items = [...items, ...batch];
      show();
      await Promise.all(batch.map((item, at) => read(item, files[at])));

      if (batch.some((item) => isThere(item) && item.source === null)) {
        drop((item) => batch.includes(item));
        tell("wrongKind");
        return fit();
      }
      const before = fitted;
      await fit();
      if (fitted.pictures !== null || !batch.some(isThere)) return;
      drop((item) => batch.includes(item));
      fitted = before;
      tell("tooLarge");
      return fit();
    }

    return {
      chips: [],
      isDragging: false,
      isReady: true,
      add(files) {
        if (ended || files.length === 0) return;
        const own = message;
        work(() => take(files, own));
      },
      pasted(event) {
        if (!takesFiles()) return;
        const files = Array.from(event.clipboardData?.files ?? []);
        if (files.length === 0) return;
        event.preventDefault();
        get().add(files);
      },
      draggedOver(event) {
        event.preventDefault();
        event.stopPropagation();
        set({ isDragging: takesFiles() });
      },
      dragLeft(event) {
        event.preventDefault();
        event.stopPropagation();
        set({ isDragging: false });
      },
      dropped(event) {
        event.preventDefault();
        event.stopPropagation();
        set({ isDragging: false });
        if (!takesFiles()) return;
        get().add(Array.from(event.dataTransfer?.files ?? []));
      },
      picked(event) {
        const input = event.target as HTMLInputElement;
        const files = Array.from(input.files ?? []);
        if (files.length === 0) return;
        input.value = "";
        if (takesFiles()) get().add(files);
      },
      remove(key) {
        const goes = ({ chip }: Item) => chip.key === key;
        if (!items.some(goes)) return;
        drop(goes);
        work(fit);
      },
      taken: () => (get().isReady ? fitted.pictures : null),
      clear() {
        message += 1;
        drop(() => true);
        fitted = { items, pictures: [] };
        show();
      },
      putBack(pictures) {
        if (ended || pictures.length === 0) return;
        const back = pictures.map((picture): Item => {
          const origin = origins.get(picture);
          if (!origin) throw new Error("This picture was never taken.");
          const { name, source } = origin;
          const preview = previewOf(source);
          return {
            chip: { key: randomUuid(), name, status: "done", preview },
            source,
          };
        });
        items = [...back, ...items];
        isTold = false;
        work(async () => {
          await fit();
          if (fitted.pictures === null && !isTold) tell("tooLarge");
        });
        if (items.length > MOST_PICTURES) tell("tooMany");
      },
      end() {
        get().clear();
        set({ isDragging: false });
        ended = true;
      },
    };
  });
}
