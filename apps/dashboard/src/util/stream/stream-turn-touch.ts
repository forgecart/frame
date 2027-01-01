/**
 * DID THE MERCHANT JUST EDIT A CONTROL OF THE PAGE? — what makes a turn's page
 * worth keeping drawn (`touch` of the store): an `input` or `change` event he
 * caused himself, on a field, a choice or an editable region.
 *
 * Only a TRUSTED event counts: a page that dispatches the event itself, as it
 * seeds a control, typed nothing.
 */
export function isMerchantEdit(event: Event): boolean {
  if (!event.isTrusted) return false;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

/** The kinds of `<input>` a person writes into. All others have a `value` nobody wrote. */
const WRITTEN_INTO = new Set([
  "text",
  "search",
  "url",
  "tel",
  "email",
  "password",
  "number",
]);

/**
 * Whether a text box holds other words than it was drawn with. The server draws
 * the first page, and a person can write into it before the code of the page has
 * come: no event tells of these words, but the box still has them.
 */
export function isFilledIn(box: Element): boolean {
  const isText =
    box instanceof HTMLTextAreaElement ||
    (box instanceof HTMLInputElement && WRITTEN_INTO.has(box.type));
  return isText && box.value !== box.defaultValue;
}
