import { LOAD_AGAIN } from "../../util/stream/stream-load-again.ts";

/** What stands around every page of the dashboard: the script goes before all boxes that are drawn. */
export default function Layout({ children }: LayoutProps<"/dashboard">) {
  return (
    <>
      <script>{LOAD_AGAIN}</script>
      {children}
    </>
  );
}
