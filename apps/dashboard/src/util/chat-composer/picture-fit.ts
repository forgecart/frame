import type { OutgoingPicture } from "@frame/data/chat/chats.ts";
import {
  MOST_PICTURE_BYTES,
  MOST_PICTURE_SIDE,
  type PictureKind,
} from "@frame/data/chat/picture-limits.ts";

/** A picture as it came. */
export interface PictureSource {
  readonly kind: PictureKind;
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

/** How a picture is drawn anew. */
export interface PictureStep {
  /** The pixels of its longer side. */
  readonly side: number;
  /** From 0 to 1. */
  readonly quality: number;
}

/** Makes a picture smaller, from the one that came. */
export type DrawPicture = (
  source: PictureSource,
  step: PictureStep,
) => Promise<OutgoingPicture>;

/** What is tried with a picture that is too large, one after the other. */
export const PICTURE_STEPS: readonly PictureStep[] = [1_568, 1_176].flatMap(
  (side) => [0.85, 0.7, 0.55].map((quality) => ({ side, quality })),
);

const longerSideOf = ({ width, height }: PictureSource) =>
  Math.max(width, height);

/** The steps of one picture. None makes a side longer, and none comes twice. */
function stepsOf(source: PictureSource): PictureStep[] {
  // Drawn anew it would stand still.
  if (source.kind === "image/gif") return [];
  const longer = longerSideOf(source);
  return PICTURE_STEPS.filter(
    ({ side }) => side === PICTURE_STEPS[0].side || side < longer,
  ).map(({ side, quality }) => ({ side: Math.min(side, longer), quality }));
}

/**
 * The pictures of one message as the engine takes them, in their order, or null
 * where they do not fit. Those that fit together go as they are, byte for byte.
 * Else the largest is made smaller, step by step, until they do.
 */
export async function fitPictures(
  sources: readonly PictureSource[],
  draw: DrawPicture,
): Promise<OutgoingPicture[] | null> {
  const all = sources.map((source) => ({
    source,
    picture: { kind: source.kind, bytes: source.bytes } as OutgoingPicture,
    steps: stepsOf(source),
  }));

  /** Draws it with its next step, always from the first bytes: so it loses only once. */
  async function shrink(each: (typeof all)[number]): Promise<boolean> {
    const step = each.steps.shift();
    if (!step) return false;
    each.picture = await draw(each.source, step);
    return true;
  }

  for (const each of all)
    if (longerSideOf(each.source) > MOST_PICTURE_SIDE && !(await shrink(each)))
      return null;

  const bytesOf = ({ picture }: (typeof all)[number]) => picture.bytes.length;
  while (
    all.reduce((sum, each) => sum + bytesOf(each), 0) > MOST_PICTURE_BYTES
  ) {
    const [largest] = all
      .filter(({ steps }) => steps.length > 0)
      .sort((one, other) => bytesOf(other) - bytesOf(one));
    if (!largest) return null;
    await shrink(largest);
  }
  return all.map(({ picture }) => picture);
}
