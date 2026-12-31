/**
 * Why a call failed: the engine does not take the session (`refused`), nobody
 * answered or too late (`no-answer`), or any other answer with a code (`said-no`).
 */
export type FaultKind = "refused" | "no-answer" | "said-no";

/** A call that failed. Every maker of the data throws this and nothing else. */
export class DataFault extends Error {
  override readonly name = "DataFault";
  readonly code: string;
  readonly kind: FaultKind;
  /** What the answer said in words for a person; empty when it said none. */
  readonly text: string;

  constructor(fault: { code: string; kind: FaultKind; text?: string }) {
    super(fault.text || fault.code);
    this.code = fault.code;
    this.kind = fault.kind;
    this.text = fault.text ?? "";
  }
}
