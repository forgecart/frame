"use client";

import { useEffect, useRef, useState } from "react";

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Where Gravatar has the picture of an e-mail address, or null on a page that cannot make the code for it. */
async function gravatarOf(email: string): Promise<string | null> {
  // crypto.subtle exists only in secure contexts (the DOM types assume it
  // is always present, hence the optional view): over plain http the code is
  // impossible and a bare call throws. The initials already cover the render.
  const { subtle } = crypto as Omit<Crypto, "subtle"> & {
    readonly subtle?: SubtleCrypto;
  };
  if (!subtle) return null;
  const hash = await sha256(email.trim().toLowerCase());
  return `https://www.gravatar.com/avatar/${hash}?d=404&s=160`;
}

interface AvatarProps {
  /** The person's own picture. An empty address is as none. */
  url?: string | null;
  email?: string | null;
  name?: string;
  /** Rendered square size in pixels. */
  size?: number;
  /** Initials on a grey circle: the full one reads as chosen where chosen entries stand beside it. */
  quiet?: boolean;
}

/**
 * A person, with a graceful fallback chain: their own picture (`url`) → the
 * Gravatar of their e-mail address → the initials of the name on a tinted circle.
 * Gravatar is asked with `d=404`, so an address that has none there simply fails
 * the image load and the initials are drawn.
 *
 * What it sends: only for a person with an address and no picture of their own,
 * the browser asks www.gravatar.com for a code made from the address (its SHA-256).
 *
 * @example
 * <Avatar url={person.avatarUrl} email={person.emailAddress} name={name} size={32} />
 */
export function Avatar(props: AvatarProps) {
  // Another picture or another person begins anew: nothing of the one before is shown.
  const who = JSON.stringify([props.url, props.email]);
  return <Picture key={who} {...props} />;
}

function Picture({
  url,
  email,
  name = "",
  size = 36,
  quiet = false,
}: AvatarProps) {
  const [gravatar, setGravatar] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const picture = useRef<HTMLImageElement>(null);

  useEffect(() => {
    // The server's page asks for `url` before anything here listens: a picture that failed by then sends no more word.
    const { current } = picture;
    if (current?.complete && current.naturalWidth === 0) setFailed(true);
  }, []);

  useEffect(() => {
    // Only reach for Gravatar when there is no picture of their own and we have an address.
    if (url || !email) return;
    void gravatarOf(email).then(setGravatar);
  }, [url, email]);

  // An empty `url` falls through to the same chain: `??` would draw a broken `src=""`.
  const source = failed ? null : url || gravatar;
  if (source)
    return (
      <img
        ref={picture}
        src={source}
        alt={name}
        onError={() => setFailed(true)}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full object-cover"
      />
    );
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-label={name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${
        quiet
          ? "bg-base-300 text-base-content"
          : "bg-primary text-primary-content"
      }`}
    >
      {deriveInitials(name)}
    </span>
  );
}
