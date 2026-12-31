/** Somebody is signed in. The key of the session is not here: the server keeps it, and no script reads it. */
export interface Session {
  readonly id: string;
  readonly emailAddress: string;
}

/** The person who is signed in. */
export interface Person {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly emailAddress: string;
}

/**
 * What became of a link that was opened: it signed the person in, or, in another
 * browser than the one that asked for it, the person has to confirm it first.
 */
export type LinkOutcome =
  | { readonly step: "confirm"; readonly address: string }
  | { readonly step: "signed-in"; readonly returnTo: string };

export interface SignIn {
  /** Has a link to sign in sent to `address`. The answer is the same for every address. */
  askForLink(address: string, returnTo: string): Promise<void>;
  /** `secret` is what the link carries, `confirmed` that the person confirmed it. */
  openLink(secret: string, confirmed: boolean): Promise<LinkOutcome>;
  /** The session of this browser; null when nobody is signed in. */
  read(): Promise<Session | null>;
  signOut(): Promise<void>;
}

export interface People {
  /** The person who is signed in. */
  read(): Promise<Person>;
  rename(names: Pick<Person, "firstName" | "lastName">): Promise<Person>;
}
