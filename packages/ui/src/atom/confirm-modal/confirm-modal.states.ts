import { createElement, Fragment, useState, type ComponentProps } from "react";

import { useToast } from "../../service/toast.service.ts";
import type { PartState } from "../../sheet/part-state.ts";
import { ConfirmModal } from "./confirm-modal.tsx";

/** A question that says with a message how it was answered, and a button out of sight that asks it again. */
function Asked(
  props: Omit<
    ComponentProps<typeof ConfirmModal>,
    "onConfirmed" | "onCancelled"
  >,
) {
  const [open, setOpen] = useState(true);
  const toast = useToast();
  return createElement(
    Fragment,
    null,
    createElement(
      "button",
      { type: "button", className: "sr-only", onClick: () => setOpen(true) },
      "Ask again",
    ),
    open &&
      createElement(ConfirmModal, {
        ...props,
        onConfirmed: () => toast.success("Confirmed"),
        onCancelled: () => {
          toast.info("Cancelled");
          setOpen(false);
        },
      }),
  );
}

const stateOf = (
  name: string,
  props: ComponentProps<typeof Asked>,
): PartState => ({ name, draw: () => createElement(Asked, props) });

const deletion = {
  title: "Delete this product?",
  message: "It is removed from your store. This cannot be undone.",
};

export const states: PartState[] = [
  stateOf("delete", deletion),
  stateOf("plain", {
    title: "Leave this page?",
    message: "What you changed here is not saved yet.",
    confirmLabel: "Leave",
    confirmClass: "btn-primary",
  }),
  stateOf("busy", { ...deletion, busy: true }),
];
