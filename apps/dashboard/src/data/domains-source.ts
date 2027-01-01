"use client";

import { createElement, useState, type ReactNode } from "react";

import { sampleDomains } from "@frame/data/domains/sample.ts";
import { DomainsProvider } from "@frame/data/domains/use-domains.ts";
import type { SampleState } from "@frame/data/sample-data.ts";

/** Says whom an open page asks for the shop's own domains. */
export function DomainsSource({
  sample,
  children,
}: {
  /** The state of the sample data; null where the server gives none. */
  sample: SampleState | null;
  children?: ReactNode;
}) {
  // It stays the same one while the page is open.
  const [source] = useState(() =>
    sample === null ? null : () => sampleDomains(sample),
  );
  return createElement(DomainsProvider, { source }, children);
}
