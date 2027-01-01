import type { WebsiteAddresses, WebsitePlace } from "../type/website.types.ts";

/** Where a shop's website is seen: published, else its preview. */
export function websitePlaceOf({
  phase,
  published,
  preview,
}: WebsiteAddresses): WebsitePlace {
  // The address outlives a website that was stopped; it is kept while a new version is built.
  const live = phase === "idle" ? null : published;
  return { address: live ?? preview, published: live !== null };
}
