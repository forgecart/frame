/** How long the kit has for an answer, its body included. */
const LONGEST_WAIT_MS = 30_000;

/** A person who is signed in. */
export interface Person {
  readonly id: string;
  readonly address: string;
  /** The secret text by which the engine knows this person. */
  readonly session: string;
}

export interface Shop {
  readonly id: string;
  readonly merchantId: string;
  readonly name: string;
  /** The secret key of this shop. */
  readonly key: string;
  readonly dashboardUrl?: string;
  readonly dashboardSession?: string;
}

export interface Mail {
  readonly id: string;
  /** Whoever has this link can use it, so it is as secret as a key. */
  readonly link: string;
}

export interface Engine {
  readonly url: string;
  readonly commit: string;
  readonly proxy?: string;
  readonly appOrigin?: string;
  readonly appEngineUrl?: string;
  readonly ourUrl?: string;
  readonly cookie?: string;
}

/**
 * The kit: a program of ForgeCart on this computer that starts an engine for tests and makes people and shops in it.
 * A field that the kit cannot fill yet is not there in what it gives.
 */
export interface Kit {
  /** A new person. */
  person(): Promise<Person>;
  /** A new shop of this person. */
  shop(wanted: {
    person: Person;
    name: string;
    language?: string;
  }): Promise<Shop>;
  /** The package of a shop is switched on or off. */
  packageOf(shop: Shop, on: boolean): Promise<void>;
  /** The mails to an address, the newest first. */
  mails(address: string): Promise<readonly Mail[]>;
  /** Says where the app stands that the kit shows as the dashboard of every shop. */
  dashboard(url: string): Promise<void>;
  /** From now on these texts stand at this name for the engine. */
  names(name: string, texts: readonly string[]): Promise<void>;
  engine(): Promise<Engine>;
}

/**
 * A refusal of the kit, or a kit that did not answer. Its text holds the code and the path and nothing else.
 * What the kit wrote, and the error below this one, can hold a secret: neither is taken over.
 */
export class KitFault extends Error {
  override readonly name = "KitFault";
  /** The code of the refusal, or `no_answer` or `answer_of_another_form`. */
  readonly code: string;
  /** The path that was asked, without its query. */
  readonly path: string;

  constructor(code: string, path: string) {
    const bare = path.replace(/\?.*$/s, "");
    super(`${code} at ${bare}`);
    this.code = code;
    this.path = bare;
  }
}

/** The kit at the address in BROWSERKIT_URL. Without one it throws a sentence that says so. */
export function kit(): Kit {
  const address = process.env.BROWSERKIT_URL;
  if (!address)
    throw new Error(
      "BROWSERKIT_URL is not set: it has to hold the address of the kit that makes people and shops for a test.",
    );

  return {
    async person() {
      const path = "/persons";
      const answer = await ask(address, "POST", path, {});
      return textsOf(answer, path, ["id", "address", "session"]);
    },
    async shop({ person, name, language }) {
      const path = "/shops";
      // JSON leaves a field out that is undefined.
      const wanted = { person: person.id, name, language };
      const answer = await ask(address, "POST", path, wanted);
      return textsOf(
        answer,
        path,
        ["id", "merchantId", "name", "key"],
        ["dashboardUrl", "dashboardSession"],
      );
    },
    async packageOf(shop, on) {
      await ask(address, "POST", "/packages", { shop: shop.id, on });
    },
    async mails(to) {
      const path = `/mails?address=${encodeURIComponent(to)}`;
      const { mails } = await ask(address, "GET", path);
      if (!Array.isArray(mails))
        throw new KitFault("answer_of_another_form", path);
      return mails.map((mail: unknown) => textsOf(mail, path, ["id", "link"]));
    },
    async dashboard(url) {
      await ask(address, "PUT", "/dashboard", { url });
    },
    async names(name, texts) {
      await ask(address, "POST", "/names", { name, texts });
    },
    async engine() {
      const path = "/engine";
      const answer = await ask(address, "GET", path);
      return textsOf(
        answer,
        path,
        ["url", "commit"],
        ["proxy", "appOrigin", "appEngineUrl", "ourUrl", "cookie"],
      );
    },
  };
}

/** Asks the kit once and gives the object it answers with. Everything else is a `KitFault`. */
async function ask(
  address: string,
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object,
): Promise<Readonly<Record<string, unknown>>> {
  let status: number;
  let text: string;
  try {
    const response = await fetch(new URL(path, address), {
      method,
      ...(body && {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      redirect: "manual",
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });
    status = response.status;
    text = await response.text();
  } catch {
    throw new KitFault("no_answer", path);
  }

  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    throw new KitFault("answer_of_another_form", path);
  }
  if (status < 200 || status > 299)
    throw new KitFault(textsOf(answer, path, ["code"]).code, path);
  if (!isRecord(answer)) throw new KitFault("answer_of_another_form", path);
  return answer;
}

/** The fields of an answer that are known here: each of `needed`, and those of `possible` that are there. All are texts. */
function textsOf<Needed extends string, Possible extends string = never>(
  answer: unknown,
  path: string,
  needed: readonly Needed[],
  possible: readonly Possible[] = [],
): Record<Needed, string> & Partial<Record<Possible, string>> {
  if (!isRecord(answer)) throw new KitFault("answer_of_another_form", path);
  const names = [
    ...needed,
    ...possible.filter((name) => answer[name] !== undefined),
  ];
  const texts = names.map((name) => {
    const text = answer[name];
    if (typeof text !== "string")
      throw new KitFault("answer_of_another_form", path);
    return [name, text];
  });
  return Object.fromEntries(texts) as Record<Needed, string> &
    Partial<Record<Possible, string>>;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
