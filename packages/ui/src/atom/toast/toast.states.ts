import { createElement } from "react";

import {
  createToastStore,
  ToastProvider,
  type Toast as Message,
} from "../../service/toast.service.ts";
import type { PartState } from "../../sheet/part-state.ts";
import { Toast } from "./toast.tsx";

/** A page that begins with one message. */
function pageWith(type: Message["type"], message: string) {
  const store = createToastStore();
  store.getState()[type](message);
  const { toasts } = store.getState();
  return createElement(ToastProvider, { toasts }, createElement(Toast));
}

export const states: PartState[] = [
  { name: "success", draw: () => pageWith("success", "Product saved") },
  { name: "error", draw: () => pageWith("error", "The product was not saved") },
  { name: "info", draw: () => pageWith("info", "A new version is ready") },
  {
    name: "warning",
    draw: () => pageWith("warning", "Three products have no price"),
  },
];
