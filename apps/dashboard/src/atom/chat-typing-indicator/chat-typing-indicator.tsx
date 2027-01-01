import styles from "./chat-typing-indicator.module.css";

const DOT_CLASS = `${styles["fc-dot"]} inline-block size-1 rounded-full bg-current`;

/**
 * The agent "thinking" indicator shown while a turn streams: a blinking sign
 * and three dots that ride a staggered wave. Whoever draws it does so only
 * while the turn is in flight: it moves for as long as it stands there.
 */
export function ChatTypingIndicator({
  "data-testid": testId,
}: {
  "data-testid"?: string;
}) {
  return (
    <div data-testid={testId}>
      <div
        className={`${styles["fc-typing"]} text-base-content/60 flex items-center gap-2`}
      >
        <span className={styles["fc-cursor"]}>▌</span>
        <span className="flex items-end gap-1">
          <span className={DOT_CLASS} />
          <span className={DOT_CLASS} />
          <span className={DOT_CLASS} />
        </span>
      </div>
    </div>
  );
}
