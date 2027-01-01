"use client";

import { useOpenShop } from "@frame/data/person/person-provider.ts";
import { goToSite } from "@frame/data/publish/publish.ts";
import { usePublish } from "@frame/data/publish/use-publish.ts";

import type { WebsitePlace } from "../type/website.types.ts";
import { websitePlaceOf } from "../util/website-place.util.ts";
import { phaseOf } from "./deployment.service.ts";

/**
 * WHERE THE OPEN SHOP'S WEBSITE IS SEEN, for the way to it that stands on every page: published, or
 * the preview while nothing is. While no shop is known there is no address.
 *
 * How the publish stands says it. Until that is known, and for a person who may not read it, the
 * address counts that the shop itself has.
 */
export function useWebsite(): WebsitePlace {
  const { shop } = useOpenShop();
  const { state } = usePublish();
  const preview = shop?.previewAddress ?? null;
  if (state !== null)
    return websitePlaceOf({
      phase: phaseOf(state),
      published: goToSite(state),
      preview,
    });
  const published = shop?.siteAddress ?? null;
  return websitePlaceOf({
    phase: published === null ? "idle" : "running",
    published,
    preview,
  });
}
