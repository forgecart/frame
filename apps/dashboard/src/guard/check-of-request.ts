import { cache } from "react";

import { dataOfRequest } from "../data/data-of-request.ts";
import { mayOpen } from "./auth.guard.ts";

/**
 * Whether whoever sent this request may open the dashboard, with what was read on
 * the way. The layout and the page both ask, and the request is checked once. It
 * knows no address, so the way to sign in is the page's to write.
 */
export const checkOfRequest = cache(async () =>
  mayOpen(await dataOfRequest(), ""),
);
