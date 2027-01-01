import styles from "./theme-picture.module.css";

/** How high the bars of the picture's chart stand, in percent; every second one is of the quiet series. */
const BARS: readonly number[] = [42, 30, 64, 38, 52, 46, 88, 58];

/**
 * THE DASHBOARD IN A THEME, as small as a stamp: its ground, the menu with the open page in
 * the theme's colour, a card of its glass with two letters in its typeface, a chart and a main
 * button. All of it is drawn with that theme's own tokens, whatever theme the page is in: the
 * element carries the theme's name, and the shared styles work out the glass, the ground and
 * the type for it again (`.fc-theme-picture`, styles/core/glass.css in packages/ui).
 *
 * It is a picture and says nothing to a screen reader: whoever shows it gives it a name.
 */
export function ThemePicture({
  theme,
  className = "",
}: {
  theme: string;
  className?: string;
}) {
  return (
    <span
      className={`fc-theme-picture ${styles.picture} ${className}`}
      aria-hidden="true"
      data-theme={theme}
    >
      <span className={styles.rail}>
        <span className={styles.mark} />
        <span className={`${styles.entry} ${styles.open}`} />
        <span className={styles.entry} />
        <span className={styles.entry} />
      </span>
      <span className={styles.sheet}>
        <span className={styles.top}>
          <span className={styles.letters}>Aa</span>
          <span className={styles.action} />
        </span>
        <span className={styles.bars}>
          {BARS.map((height, index) => (
            <span
              key={index}
              className={
                index % 2 === 0 ? `${styles.bar} ${styles.quiet}` : styles.bar
              }
              style={{ height: `${height}%` }}
            />
          ))}
        </span>
      </span>
    </span>
  );
}
