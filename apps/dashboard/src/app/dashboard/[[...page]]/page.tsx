import { redirect } from "next/navigation";

import { PersonProvider } from "@frame/data/person/person-provider.ts";

import { dataOfRequest } from "../../../data/data-of-request.ts";
import { mayOpen } from "../../../guard/auth.guard.ts";
import { Column } from "./column.ts";

/** What stands behind the path of an address, with its `?`; empty when nothing does. */
function queryOf(
  asked: Readonly<Record<string, string | string[] | undefined>>,
): string {
  const query = new URLSearchParams(
    Object.entries(asked).flatMap(([name, values = []]) =>
      [values].flat().map((value) => [name, value]),
    ),
  );
  return query.size === 0 ? "" : `?${query}`;
}

/**
 * Every address of the dashboard: draws the page that the asked one means, for whoever may open it.
 * From then on the browser is in charge, and the server is asked for no page that is opened there.
 */
export default async function Page({
  params,
  searchParams,
}: PageProps<"/dashboard/[[...page]]">) {
  const { page: parts = [] } = await params;
  const address =
    ["/dashboard", ...parts].join("/") + queryOf(await searchParams);
  const may = await mayOpen(await dataOfRequest(), address);
  if ("goTo" in may) redirect(may.goTo);

  return (
    <PersonProvider read={may.read}>
      <Column
        address={address}
        withSheetPages={process.env.FRAME_PARTS_SHEET === "1"}
      />
    </PersonProvider>
  );
}
