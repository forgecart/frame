/** Somebody is signed in. The key of the session is not here: the server keeps it, and no script reads it. */
export interface Session {
  readonly id: string;
  readonly emailAddress: string;
}

/** The person who is signed in. */
export interface Person {
  /** The id of the person's membership in this shop, and not a number that names them elsewhere. */
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly emailAddress: string;
}

export interface SignIn {
  /** The session of this browser; null when nobody is signed in. */
  read(): Promise<Session | null>;
}

export interface People {
  /** The person who is signed in. */
  read(): Promise<Person>;
}
