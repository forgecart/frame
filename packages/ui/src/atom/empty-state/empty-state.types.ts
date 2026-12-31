/**
 * The shapes {@link EmptyState} can take.
 *
 * `page` is a centred column at `py-16`, `card` is the same column inside a
 * card at `py-10`, `dashed` is the dashed box of the "drop something here"
 * surfaces, and `inline` is a bare muted sentence. One icon size per weight,
 * one muted ink, one rhythm — which is what makes the variant a property
 * rather than many private copies.
 */
export type EmptyStateVariant = "page" | "card" | "inline" | "dashed";
