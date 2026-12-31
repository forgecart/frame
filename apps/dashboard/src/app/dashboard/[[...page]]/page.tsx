import { notFound, redirect } from "next/navigation";

import { pages } from "../../../page/pages.ts";

/** Every address of the dashboard: draws the page whose file names exactly the asked one. */
export default async function Page({
  params,
}: PageProps<"/dashboard/[[...page]]">) {
  const { page: parts = [] } = await params;
  const address = ["/dashboard", ...parts].join("/");
  const page = pages.find((one) => one.address === address);
  if (page === undefined) {
    // A copy without a page at `/dashboard` itself would be led there for ever.
    if (parts.length === 0) notFound();
    redirect("/dashboard");
  }
  const Drawn = await page.load();
  return <Drawn />;
}
