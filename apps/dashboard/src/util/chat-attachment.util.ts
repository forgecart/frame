import {
  MOST_PICTURES,
  type PictureKind,
} from "@frame/data/chat/picture-limits.ts";

/**
 * Admit ONE batch of files against the chips already attached, or name the
 * reason that refuses the WHOLE batch — nothing is taken when any rule fails,
 * since a partial admission would silently truncate the user's drop. Rules in
 * precedence order, each evaluated batch-wide: the number of pictures
 * (existing chips included), a file that is no picture. Null admits.
 *
 * `kinds` has the kind of each file, null for one that is no picture.
 */
export function admitBatch(
  kinds: readonly (PictureKind | null)[],
  attachedCount: number,
): "tooMany" | "wrongKind" | null {
  if (attachedCount + kinds.length > MOST_PICTURES) return "tooMany";
  if (kinds.includes(null)) return "wrongKind";
  return null;
}
