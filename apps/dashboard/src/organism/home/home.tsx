"use client";

import { PageHeader } from "@frame/ui/molecule/page-header/page-header.tsx";
import { useWords } from "@frame/ui/words/words.ts";

import { words } from "./words.ts";

/** The first page of the dashboard: its head, the same for each person and each shop. */
export function Home() {
  const said = useWords(words);
  return (
    // The page is its own container: what stands in it lays out by the width this box has,
    // through the named container `page`, and never by the window.
    <div className="@container/page flex flex-col" data-testid="ov5-page">
      <PageHeader title={said.title} breadcrumbs={[{ label: said.crumb }]} />
    </div>
  );
}
