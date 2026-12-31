import { notFound, redirect } from "next/navigation";

import { PersonProvider } from "@frame/data/person/person-provider.ts";

import { dataOfRequest } from "../../../data/data-of-request.ts";
import { mayOpen } from "../../../guard/auth.guard.ts";
import { pages } from "../../../page/pages.ts";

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

/** Every address of the dashboard: draws the page whose file names exactly the asked one, for whoever may open it. */
export default async function Page({
  params,
  searchParams,
}: PageProps<"/dashboard/[[...page]]">) {
  const { page: parts = [] } = await params;
  const address = ["/dashboard", ...parts].join("/");
  const may = await mayOpen(
    await dataOfRequest(),
    address + queryOf(await searchParams),
  );
  if ("goTo" in may) redirect(may.goTo);

  const page = pages.find((one) => one.address === address);
  if (page === undefined) {
    // A copy without a page at `/dashboard` itself would be led there for ever.
    if (parts.length === 0) notFound();
    redirect("/dashboard");
  }
  const Drawn = await page.load();
  return (
    <PersonProvider read={may.read}>
      <Drawn />
    </PersonProvider>
  );
}
