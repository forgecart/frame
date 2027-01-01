// This file stands in both apps, byte for byte.
// The rules by which an app reads a setting from its environment. Which settings it reads stands in `settings.ts`.

/** Where an app runs: the dev server in a workspace, a published site, or a computer of somebody's own. */
export type Place = "workspace" | "live" | "own-machine";

/** The environment, or what a test gives in its place. */
export type Given = Readonly<Record<string, string | undefined>>;

/** What a place asks of a setting. What is not read is no fault, whatever stands there. */
export type Need = "needed" | "may be missing" | "not read";

/** One setting: its name, what it is in the words of the fault, and what each place asks of it. */
export interface Setting {
  readonly name: string;
  readonly what: string;
  readonly need: Readonly<Record<Place, Need>>;
}

/** Reads one setting each. Null stands for one that is missing or not read, and also for a fault, which is thrown at the end. */
export interface Reader {
  readonly place: Place;
  /** Whether anything but blanks stands there. */
  has(name: string): boolean;
  address(setting: Setting): string | null;
  addressWithoutPath(setting: Setting): string | null;
  listOfAddressesWithoutPath(setting: Setting): readonly string[] | null;
  text(setting: Setting): string | null;
}

/** Everything that is missing or wrong, in the order of the table. No sentence holds the value of a setting. */
export class SettingFaults extends Error {
  override readonly name = "SettingFaults";
  readonly faults: readonly string[];

  constructor(faults: readonly string[]) {
    super(faults.join("\n"));
    this.faults = faults;
  }
}

/** The hosts of the same machine: what is sent to them goes through no network. */
const SAME_MACHINE = ["localhost", "127.0.0.1", "[::1]"];

/** An address as it is written: how it begins, the host with its port, and the path. `URL` takes many other forms for one too. */
const ADDRESS = /^https?:\/\/[^\s\\/?#@]+(?<path>\/[^\s\\?#]*)?$/;

function isPlace(text: string): text is Place {
  return text === "workspace" || text === "live" || text === "own-machine";
}

/** The address in `text` without the slash at its end, or null where it is none that this place takes. */
function addressOf(text: string, place: Place): string | null {
  const address = text.replace(/\/$/, "");
  // `new URL` throws an error that holds the text; this gives null.
  const url = ADDRESS.test(address) ? URL.parse(address) : null;
  if (url === null) return null;
  const isTaken =
    url.protocol === "https:" ||
    place === "own-machine" ||
    SAME_MACHINE.includes(url.hostname);
  return isTaken ? address : null;
}

function addressWithoutPathOf(text: string, place: Place): string | null {
  const address = addressOf(text, place);
  if (address === null) return null;
  return ADDRESS.exec(address)?.groups?.path === undefined ? address : null;
}

function listOf(text: string, place: Place): readonly string[] | null {
  const list: string[] = [];
  for (const part of text.split(",")) {
    const address = addressWithoutPathOf(part.trim(), place);
    if (address === null) return null;
    list.push(address);
  }
  return list;
}

/** Gives what `read` makes of the settings. All faults it meets on the way are thrown together. */
export function readAll<T>(given: Given, read: (from: Reader) => T): T {
  /** A setting without the blanks around it; null where nothing else stands there. */
  const textOf = (name: string) => given[name]?.trim() || null;

  const place = textOf("FORGECART_PLACE") ?? "own-machine";
  // Told alone: nobody knows now which other settings are needed.
  if (!isPlace(place))
    throw new SettingFaults([
      "FORGECART_PLACE is wrong: it has to be workspace, live or own-machine.",
    ]);

  const faults: string[] = [];
  const begin = place === "own-machine" ? "http:// or https://" : "https://";

  const one = <V>(
    { name, what, need }: Setting,
    valueOf: (text: string, place: Place) => V | null,
    form: string,
  ): V | null => {
    if (need[place] === "not read") return null;
    const text = textOf(name);
    if (text === null) {
      if (need[place] === "needed") faults.push(`${name} is missing: ${what}.`);
      return null;
    }
    const value = valueOf(text, place);
    if (value === null) faults.push(`${name} is wrong: it has to be ${form}.`);
    return value;
  };

  const all = read({
    place,
    has: (name) => textOf(name) !== null,
    address: (setting) =>
      one(
        setting,
        addressOf,
        `an address that begins with ${begin}, without a name, a password, ? or #`,
      ),
    addressWithoutPath: (setting) =>
      one(
        setting,
        addressWithoutPathOf,
        `an address that begins with ${begin}, without a path, a name, a password, ? or #`,
      ),
    listOfAddressesWithoutPath: (setting) =>
      one(
        setting,
        listOf,
        `a list of addresses with a comma between them, each one that begins with ${begin}, without a path, a name, a password, ? or #`,
      ),
    text: (setting) => one(setting, (text) => text, "a text"),
  });
  if (faults.length > 0) throw new SettingFaults(faults);
  return all;
}
