/**
 * A number as the dashboard prints a COUNT: its digits grouped in threes with a
 * comma, `decimals` fraction digits kept. One rule for every place a count is
 * drawn — a page header's badge, a pager's range, a selection bar, a sentence —
 * so 1284 rows read "1,284" everywhere and never "1284" in one place.
 *
 * Deliberately not `Intl.NumberFormat`: a count beside a title is chrome, not
 * merchant data, and must read the same on every machine and in every test.
 * Money and measured values keep their own locale-aware formatters.
 *
 * @example groupDigits(1284) // '1,284'
 * @example groupDigits(-1284.5, 2) // '-1,284.50'
 */
export function groupDigits(value: number, decimals = 0): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const point = fixed.indexOf(".");
  const whole = point === -1 ? fixed : fixed.slice(0, point);
  const fraction = point === -1 ? "" : fixed.slice(point);
  const head = whole.length % 3;
  const groups: string[] = head > 0 ? [whole.slice(0, head)] : [];
  for (let index = head; index < whole.length; index += 3) {
    groups.push(whole.slice(index, index + 3));
  }
  return `${value < 0 ? "-" : ""}${groups.join(",")}${fraction}`;
}
