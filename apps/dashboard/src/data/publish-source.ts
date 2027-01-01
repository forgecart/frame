"use client";

import { createElement, useState, type ReactNode } from "react";

import { samplePublish } from "@frame/data/publish/sample.ts";
import { PublishProvider } from "@frame/data/publish/use-publish.ts";
import type { SampleState } from "@frame/data/sample-data.ts";
import { randomUuid } from "@frame/ui/util/secure-context.util.ts";

/** Says whom an open page asks for its publish, and hands down how it stands. */
export function PublishSource({
  sample,
  children,
}: {
  /** The state of the sample data; null where the server gives none. */
  sample: SampleState | null;
  children?: ReactNode;
}) {
  const [calls] = useState(() =>
    sample === null ? null : samplePublish(sample),
  );
  return createElement(PublishProvider, { calls, newId: randomUuid }, children);
}
