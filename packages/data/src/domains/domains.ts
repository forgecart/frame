/** What a domain is for. */
export type DomainUse = "dashboard" | "storefront";

/** A web address that the shop owner brought. */
export interface OwnDomain {
  readonly id: string;
  /** Without a scheme, in small letters: `shop.example.com`. */
  readonly name: string;
  /** What stands at it. */
  readonly use: DomainUse;
  /** `taken`: another shop has it. */
  readonly proof: "waiting" | "taken" | "proved";
  /** What the last look for the entry found; null while nobody has looked. */
  readonly found: "entry" | "nothing" | "other-shop" | "no-answer" | null;
  readonly lookedAt: Date | null;
  /** When the domain leaves the list by itself, while it is not proved. */
  readonly endsAt: Date | null;
  /** The text to enter, and where it may stand, the nearest place first. */
  readonly entry: { readonly value: string; readonly places: string[] };
  /** How far the name leads to ForgeCart; null while that is not known. `target` is where it has to lead. */
  readonly host: {
    readonly state: "elsewhere" | "certifying" | "live" | "ended";
    readonly faultCode: string | null;
    readonly target: string;
  } | null;
}

/** Where the shop's site stands. `address` has its scheme: `https://shop.example.com`. */
export interface Site {
  readonly address: string | null;
  /** Something was published there. */
  readonly published: boolean;
}

export interface OwnDomains {
  /** In the order of the engine. */
  readonly names: OwnDomain[];
  /** Null where it could not be read. */
  readonly site: Site | null;
  /** The dashboard's address at ForgeCart. */
  readonly dashboardAddress: string | null;
}

/** A call that fails throws a `DataFault`. */
export interface Domains {
  /** `byItself` is true for a reading that no person asked for. */
  read(options: {
    readonly signal: AbortSignal;
    readonly byItself: boolean;
  }): Promise<OwnDomains>;
  enter(name: string, use: DomainUse): Promise<OwnDomain>;
  takeBack(name: string): Promise<void>;
}
