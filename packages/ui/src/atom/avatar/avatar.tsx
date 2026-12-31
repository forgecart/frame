function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** A person as the initials of the name on a tinted circle. */
export function Avatar({
  name = "",
  size = 36,
  quiet = false,
}: {
  name?: string;
  /** Rendered square size in pixels. */
  size?: number;
  /** Initials on a grey circle: the full one reads as chosen where chosen entries stand beside it. */
  quiet?: boolean;
}) {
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
