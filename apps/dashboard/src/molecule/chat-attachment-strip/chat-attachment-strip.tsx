"use client";

import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import type { PictureBytes } from "@frame/data/chat/chats.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { words } from "./words.ts";

/**
 * The kinds that are shown as a picture. An address of the page's own memory has the rights of
 * the page, and an SVG that is opened by it could run a script.
 */
const PICTURE_KINDS: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

/** One picture of a message. */
interface SentPicture {
  readonly id: string;
  readonly kind: string;
  /** Its bytes, where this page sent it itself. */
  readonly sent?: Uint8Array;
}

type ReadPicture = (id: string, signal: AbortSignal) => Promise<PictureBytes>;

interface ChatAttachmentStripProps {
  pictures: readonly SentPicture[];
  /** Reads the bytes of a picture. It is asked once for each, when the picture comes into sight. */
  readPicture: ReadPicture;
}

/** Tells once when `place` comes into sight, until it is stopped. */
type WatchPlace = (place: Element, tell: () => void) => () => void;

/**
 * One observer for all places of a row: those that come into sight together are told in the
 * order in which they are watched. Several observers would tell it in any order.
 */
function watchPlaces(): WatchPlace {
  const watched = new Map<Element, () => void>();
  let sight: IntersectionObserver | null = null;
  const stop = (place: Element) => {
    watched.delete(place);
    sight?.unobserve(place);
  };
  return (place, tell) => {
    sight ??= new IntersectionObserver((entries) => {
      const seen = new Set(
        entries
          .filter(({ isIntersecting }) => isIntersecting)
          .map(({ target }) => target),
      );
      for (const [each, tellOf] of watched)
        if (seen.has(each)) {
          stop(each);
          tellOf();
        }
    });
    watched.set(place, tell);
    sight.observe(place);
    return () => stop(place);
  };
}

/**
 * The ONE media strip under a chat message: each picture small, in one row, linked to the whole
 * one in a new tab. One that is gone, or that is no picture, keeps its name and stands as a muted
 * chip. Nothing is drawn for an empty list.
 */
export function ChatAttachmentStrip({
  pictures,
  readPicture,
}: ChatAttachmentStripProps) {
  const said = useWords(words);
  const [watch] = useState(watchPlaces);
  if (pictures.length === 0) return null;
  return (
    <div
      className="mt-1.5 flex flex-wrap items-start gap-1.5 gap-1"
      data-testid="chat-attachment-strip"
    >
      {pictures.map((picture, index) => (
        <Picture
          key={picture.id}
          picture={picture}
          name={said.picture(index + 1, pictures.length)}
          readPicture={readPicture}
          watch={watch}
        />
      ))}
    </div>
  );
}

function Picture({
  picture: { id, kind, sent },
  name,
  readPicture,
  watch,
}: {
  picture: SentPicture;
  name: string;
  readPicture: ReadPicture;
  /** The same one in every drawing. */
  watch: WatchPlace;
}) {
  /** Where the page keeps the bytes; `null` until they are there. */
  const [address, setAddress] = useState<string | null>(null);
  const [isGone, setIsGone] = useState(false);
  const placeRef = useRef<HTMLSpanElement>(null);

  const own = useEffectEvent(() =>
    sent === undefined ? null : { kind, bytes: sent },
  );
  const read = useEffectEvent((signal: AbortSignal) => readPicture(id, signal));

  // Before the first painting, so that a picture of this page's own stands there at once.
  useLayoutEffect(() => {
    const going = new AbortController();
    let made: string | null = null;

    const show = (picture: PictureBytes) => {
      if (!PICTURE_KINDS.has(picture.kind)) {
        setIsGone(true);
        return;
      }
      made = URL.createObjectURL(
        new Blob([new Uint8Array(picture.bytes)], { type: picture.kind }),
      );
      setAddress(made);
    };
    const readAndShow = async () => {
      try {
        const picture = await read(going.signal);
        if (!going.signal.aborted) show(picture);
      } catch {
        if (!going.signal.aborted) setIsGone(true);
      }
    };

    const known = own();
    let unwatch: (() => void) | undefined;
    if (known !== null) show(known);
    else if (placeRef.current !== null)
      unwatch = watch(placeRef.current, () => void readAndShow());

    return () => {
      unwatch?.();
      going.abort();
      if (made !== null) URL.revokeObjectURL(made);
    };
  }, [watch]);

  if (isGone)
    return (
      <span
        className="badge badge-ghost badge-sm text-base-content/50 max-w-full gap-1 line-through"
        title={name}
        data-testid="chat-attachment-removed"
      >
        <span
          className="iconify lucide--file-x size-3 shrink-0"
          aria-hidden="true"
        />
        <span className="truncate">{name}</span>
      </span>
    );
  // It holds the place, and its coming into sight is what asks for the bytes.
  if (address === null)
    return <span ref={placeRef} className="bg-base-300 size-24 rounded-md" />;
  return (
    <a href={address} target="_blank" rel="noopener" title={name}>
      <img
        className="bg-base-300 max-h-24 rounded-md object-cover"
        src={address}
        alt={name}
        onError={() => setIsGone(true)}
        data-testid="chat-attachment-image"
      />
    </a>
  );
}
