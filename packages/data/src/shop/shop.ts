/** One shop of the person who is signed in. */
export interface Shop {
  readonly id: string;
  /** The short word that stands for the shop while it has no name. */
  readonly code: string;
  /** Empty while the shop has none. */
  readonly name: string;
  /** Where customers see the shop. */
  readonly siteAddress?: string;
  /** Where the shop can be looked at before customers see it. */
  readonly previewAddress?: string;
}

export interface Shops {
  /** The shops of the person who is signed in, in the order of the engine. */
  list(): Promise<readonly Shop[]>;
  /** Gives the open shop another name, and answers with the shop as it is then. */
  rename(name: string): Promise<Shop>;
  /** What the person may do in the open shop. */
  rights(): Promise<readonly string[]>;
}
