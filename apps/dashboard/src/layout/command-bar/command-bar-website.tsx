"use client";

import { useWords } from "@frame/ui/words/words.ts";

import { useWebsite } from "../../service/website.service.ts";
import { words } from "./words.ts";

/**
 * THE WAY TO THE SHOP'S WEBSITE from every page of the dashboard: an icon, which opens it in a tab
 * of its own (`useWebsite`). While the shop has no address it is grey and cannot be pressed.
 */
export function CommandBarWebsite({
  className,
}: {
  /** Where it stands says what it looks like. */
  className: string;
}) {
  const said = useWords(words);
  const { address, published } = useWebsite();
  const leads = published ? said.opensPublished : said.opensPreview;
  return (
    <a
      className={address === null ? `${className} btn-disabled` : className}
      href={address ?? undefined}
      target="_blank"
      rel="noopener"
      aria-label={said.website}
      aria-disabled={address === null ? true : undefined}
      data-testid="command-bar-website"
      title={`${said.website}: ${address === null ? said.notConnected : leads}`}
    >
      <span
        className="iconify lucide--external-link size-4"
        aria-hidden="true"
      />
    </a>
  );
}
