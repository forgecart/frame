"use client";

import { useOpenShop } from "@frame/data/person/person-provider.ts";

import type { WebsitePlace } from "../type/website.types.ts";
import { websitePlaceOf } from "../util/website-place.util.ts";

/**
 * WHERE THE OPEN SHOP'S WEBSITE IS SEEN, for the way to it that stands on every page: published, or
 * the preview while nothing is. While no shop is known there is no address.
 */
export function useWebsite(): WebsitePlace {
  const { shop } = useOpenShop();
  const published = shop?.siteAddress ?? null;
  return websitePlaceOf({
    // Nobody tells yet how far a publish is: a site with an address runs.
    phase: published === null ? "idle" : "running",
    published,
    preview: shop?.previewAddress ?? null,
  });
}
