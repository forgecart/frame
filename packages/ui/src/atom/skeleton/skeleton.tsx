import type { SkeletonVariant } from "./skeleton.types.ts";

/** Radius token per shape — daisyUI utilities so they track the radius knob. */
const VARIANT_RADIUS: Record<SkeletonVariant, string> = {
  text: "rounded-field",
  line: "rounded-full",
  rect: "rounded-box",
  circle: "rounded-full",
};

/** Width applied when the caller supplies none (`rect` must size itself). */
const VARIANT_DEFAULT_WIDTH: Record<SkeletonVariant, string | undefined> = {
  text: "100%",
  line: "100%",
  rect: undefined,
  circle: "2.5rem",
};

/** Height applied when the caller supplies none (`circle` mirrors its width). */
const VARIANT_DEFAULT_HEIGHT: Record<SkeletonVariant, string | undefined> = {
  text: "1rem",
  line: "0.5rem",
  rect: undefined,
  circle: undefined,
};

/**
 * Single shimmer placeholder for loading states. A thin semantic wrapper over
 * daisyUI's themed `.skeleton` that adds a shape `variant`, arbitrary
 * dimensions, and reduced-motion safety (`motion-reduce:animate-none` freezes the
 * shimmer to a static block), so every page shows one consistent loading
 * affordance. Decorative: the element is `aria-hidden`; the parent owns `aria-busy`.
 */
export function Skeleton({
  variant = "text",
  width,
  height,
  repeat = 1,
}: {
  variant?: SkeletonVariant;
  width?: string;
  height?: string;
  /** More than one stand one below the other, as the lines of a paragraph. */
  repeat?: number;
}) {
  const resolvedWidth = width ?? VARIANT_DEFAULT_WIDTH[variant];
  const resolvedHeight =
    height ||
    (variant === "circle" ? resolvedWidth : VARIANT_DEFAULT_HEIGHT[variant]);
  return (
    <div
      aria-hidden="true"
      className={repeat > 1 ? "flex flex-col gap-2" : undefined}
    >
      {Array.from({ length: Math.max(1, repeat) }, (_, index) => (
        <div
          key={index}
          className={`skeleton motion-reduce:animate-none ${VARIANT_RADIUS[variant]}`}
          style={{ width: resolvedWidth, height: resolvedHeight }}
        />
      ))}
    </div>
  );
}
