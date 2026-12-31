"use client";

import { useEffect } from "react";

import {
  useToasts,
  type Toast as Message,
} from "../../service/toast.service.ts";

const ALERT_CLASSES: Record<Message["type"], string> = {
  success: "alert-success",
  error: "alert-error",
  info: "alert-info",
  warning: "alert-warning",
};

const ICON_CLASSES: Record<Message["type"], string> = {
  success: "lucide--check-circle",
  error: "lucide--x-circle",
  info: "lucide--info",
  warning: "lucide--alert-triangle",
};

/** The one place of a page where its short messages appear. */
export function Toast() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="toast toast-top toast-end z-[9999]">
      {toasts.map((toast) => (
        <Shown key={toast.id} toast={toast} dismiss={dismiss} />
      ))}
    </div>
  );
}

/** A message until its time is over or its button is pressed. */
function Shown({
  toast: { id, type, message, duration },
  dismiss,
}: {
  toast: Message;
  dismiss: (id: string) => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, dismiss]);

  return (
    <div
      className={`alert shadow-lg motion-preset-slide-left motion-duration-300 ${ALERT_CLASSES[type]}`}
    >
      <span className={`iconify size-5 ${ICON_CLASSES[type]}`} />
      <span className="text-sm">{message}</span>
      <button
        className="btn btn-ghost btn-xs text-inherit"
        onClick={() => dismiss(id)}
      >
        <span className="iconify lucide--x size-4" />
      </button>
    </div>
  );
}
