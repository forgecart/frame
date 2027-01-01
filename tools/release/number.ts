// The number of a release: <major>.<UTC time of the commit as yyyymmddhhmmss>.0, for example 1.20270112093005.0.
// The time is the committer's, in seconds, as `git show -s --format=%ct <commit>` gives it.

const FORM = /^([1-9]\d*)\.(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\.0$/;

/** The number as a text, also for a time that has no such number. */
function textOf(major: number, commitSeconds: number): string {
  const time = new Date(commitSeconds * 1000)
    .toISOString()
    .replace(/\.\d+Z$/, "")
    .replace(/\D/g, "");
  return `${major}.${time}.0`;
}

export function numberOf(major: number, commitSeconds: number): string {
  if (!Number.isSafeInteger(major) || major < 1)
    throw new Error(`The first figure is a whole number from 1 on: ${major}`);
  if (!Number.isSafeInteger(commitSeconds))
    throw new Error(`The time is a whole number of seconds: ${commitSeconds}`);
  const number = textOf(major, commitSeconds);
  if (!FORM.test(number))
    throw new Error(`The year of the time has four figures: ${commitSeconds}`);
  return number;
}

/** Both parts of a number. It refuses a text of another form, and a day or an hour that does not exist. */
function partsOf(number: string): { major: number; seconds: number } {
  const match = FORM.exec(number);
  if (match !== null) {
    const [major, year, month, day, hour, minute, second] = match
      .slice(1)
      .map(Number);
    const seconds = Date.UTC(year, month - 1, day, hour, minute, second) / 1000;
    // `Date.UTC` counts a day that does not exist on into the next month, so the number made anew is another one.
    if (textOf(major, seconds) === number) return { major, seconds };
  }
  throw new Error(`This is no number of a release: ${JSON.stringify(number)}`);
}

/** The seconds of the commit that a number was made from. */
export function timeOf(number: string): number {
  return partsOf(number).seconds;
}

/** The first figure of a number. */
export function majorOf(number: string): number {
  return partsOf(number).major;
}

/** Below 0 when a comes before b, 0 when they are the same, above 0 when a comes after b. */
export function compare(a: string, b: string): number {
  const [one, other] = [partsOf(a), partsOf(b)];
  // As numbers: as a text 10 comes before 9.
  return one.major - other.major || one.seconds - other.seconds;
}
