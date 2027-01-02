import { PersonProvider } from "@frame/data/person/person-provider.ts";

import { checkOfRequest } from "../../guard/check-of-request.ts";
import { UntoldFaults } from "../../service/error-message.service.ts";
import { LOAD_AGAIN } from "../../util/stream/stream-load-again.ts";
import { Column } from "./column.ts";

/**
 * What stands around every page of the dashboard: the script goes before all boxes that are drawn, and
 * then come the open pages, for whoever may open them. They stand here and not in the page, because
 * Next.js keeps what a layout draws when it reads the page again.
 */
export default async function Layout({ children }: LayoutProps<"/dashboard">) {
  const may = await checkOfRequest();
  return (
    <>
      <script>{LOAD_AGAIN}</script>
      {"open" in may && (
        <PersonProvider read={may.read}>
          <UntoldFaults />
          <Column withSheetPages={process.env.FRAME_PARTS_SHEET === "1"} />
        </PersonProvider>
      )}
      {children}
    </>
  );
}
