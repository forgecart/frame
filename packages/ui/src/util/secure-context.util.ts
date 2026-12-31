/**
 * Secure-context fallbacks. `crypto.randomUUID`, `crypto.subtle` and
 * `navigator.clipboard` exist only on secure origins (https / localhost) —
 * the dashboard also serves over plain http, where they are `undefined` and a
 * bare call throws. These helpers keep behavior identical on secure origins
 * and degrade losslessly elsewhere.
 */

/** v4 UUID: native when available, else built from `crypto.getRandomValues` (all contexts). */
export function randomUuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

/** Copy via the async clipboard API, falling back to the legacy execCommand path on http. */
export async function copyText(value: string): Promise<void> {
  // The DOM lib types model secure contexts only — on plain http the
  // clipboard member is genuinely undefined. Omit re-declares it optional
  // (a plain intersection keeps it required, so the guard would be
  // "always truthy" to the checker).
  const clipboard = (
    navigator as Omit<Navigator, "clipboard"> & {
      readonly clipboard?: Clipboard;
    }
  ).clipboard;
  if (clipboard) {
    await clipboard.writeText(value);
    return;
  }
  const holder = document.createElement("textarea");
  holder.value = value;
  holder.setAttribute("readonly", "");
  holder.style.position = "fixed";
  holder.style.opacity = "0";
  document.body.appendChild(holder);
  holder.select();
  // Deprecated, and the only copy path on insecure origins: its replacement is exactly the API that is absent here.
  document.execCommand("copy");
  holder.remove();
}
