import { redirect } from "next/navigation";

import { signInAddress } from "@frame/data/service/session-check.service.ts";

import { checkOfRequest } from "../../../guard/check-of-request.ts";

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
 * Every address of the dashboard. It draws nothing: the layout draws the open pages. It sends whoever
 * may not open the asked one to sign in, because a layout is never told the query.
 */
export default async function Page({
  params,
  searchParams,
}: PageProps<"/dashboard/[[...page]]">) {
  if ("open" in (await checkOfRequest())) return null;
  const { page: parts = [] } = await params;
  const address =
    ["/dashboard", ...parts].join("/") + queryOf(await searchParams);
  redirect(signInAddress(address));
}
