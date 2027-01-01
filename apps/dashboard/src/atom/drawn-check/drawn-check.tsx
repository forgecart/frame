import styles from "./drawn-check.module.css";

/**
 * A CHECK MARK THAT DRAWS ITSELF as it comes: a ring closes, and the mark is written into it. It has
 * the size its caller gives it, and says nothing to a screen reader: the words beside it do.
 */
export function DrawnCheck({ className = "" }: { className?: string }) {
  return (
    <span className={`text-success block shrink-0 ${className}`.trim()}>
      <svg className="block size-full" viewBox="0 0 16 16" aria-hidden="true">
        <circle
          className={styles["fc-drawn-ring"]}
          cx="8"
          cy="8"
          r="6.75"
          pathLength="1"
        />
        <path
          className={styles["fc-drawn-tick"]}
          d="M5.1 8.3 7.2 10.3 11 6.1"
          pathLength="1"
        />
      </svg>
    </span>
  );
}
