import { createElement, type ComponentProps } from "react";

import { useToast } from "../../service/toast.service.ts";
import type { PartState } from "../../sheet/part-state.ts";
import { BusyButton } from "./busy-button.tsx";

/** A button that says with a message that it was pressed. */
function Pressed(props: ComponentProps<typeof BusyButton>) {
  const toast = useToast();
  return createElement(BusyButton, {
    type: "button",
    className: "btn btn-primary btn-sm gap-2",
    onClick: () => toast.success("Product saved"),
    ...props,
  });
}

export const states: PartState[] = [
  {
    name: "rest",
    draw: () => createElement(Pressed, { busy: false, label: "Save" }),
  },
  {
    name: "with-icon",
    draw: () =>
      createElement(Pressed, {
        busy: false,
        label: "Add product",
        icon: "lucide--plus",
      }),
  },
  {
    name: "busy",
    draw: () =>
      createElement(Pressed, {
        busy: true,
        label: "Save",
        icon: "lucide--check",
      }),
  },
  {
    name: "disabled",
    draw: () =>
      createElement(Pressed, { busy: false, label: "Save", disabled: true }),
  },
];
