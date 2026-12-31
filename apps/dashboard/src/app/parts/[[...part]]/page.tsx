import { notFound } from "next/navigation";

import { DrawnState, PartList } from "../../../sheet/sheet.ts";

/**
 * The sheet: every shared part in each of its states, for whoever builds one.
 * No shop's dashboard has it: it is there when the server was started with `FRAME_PARTS_SHEET=1`.
 */
export default async function Page({
  params,
  searchParams,
}: PageProps<"/parts/[[...part]]">) {
  const { part: names = [] } = await params;
  const { look } = await searchParams;
  if (process.env.FRAME_PARTS_SHEET !== "1") notFound();

  if (names.length === 0) return <PartList />;
  const [part, state, ...rest] = names;
  if (state === undefined || rest.length > 0) notFound();
  return (
    <DrawnState
      part={part}
      state={state}
      look={typeof look === "string" ? look : undefined}
    />
  );
}
