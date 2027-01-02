"use client";

import { useEffect, useEffectEvent } from "react";

import { DataFault } from "@frame/data/fault.ts";
import { usePerson } from "@frame/data/person/person-provider.ts";
import type { Session } from "@frame/data/person/person.ts";
import { textOf } from "@frame/data/service/error-message.service.ts";
import { isRefusedSignedOut } from "@frame/data/service/sdk-client.service.ts";
import { useToast } from "@frame/ui/service/toast.service.ts";

/** What a person reads of a failure that no code took; null where it is none of theirs. */
export function untoldOf(
  reason: unknown,
  session: Session | null,
): string | null {
  // Anything else is a mistake of the program, which has no words for a person.
  if (!(reason instanceof DataFault)) return null;
  return isRefusedSignedOut(reason, session) ? null : textOf(reason);
}

/** Shows every failed call that no code took as a message. It draws nothing itself. */
export function UntoldFaults(): null {
  const { session } = usePerson();
  const toast = useToast();
  // Nothing here prevents the browser from writing the failure into its console as well.
  const tell = useEffectEvent(({ reason }: PromiseRejectionEvent) => {
    const words = untoldOf(reason, session);
    if (words !== null) toast.error(words);
  });
  useEffect(() => {
    const onUntaken = (event: PromiseRejectionEvent) => tell(event);
    window.addEventListener("unhandledrejection", onUntaken);
    return () => window.removeEventListener("unhandledrejection", onUntaken);
  }, []);
  return null;
}
