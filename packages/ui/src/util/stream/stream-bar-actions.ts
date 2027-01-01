/**
 * A PAGE'S OWN BUTTONS RIDE ITS TITLE BAR.
 *
 * While a title bar stands in for the header of a page that is scrolled away,
 * the page-level actions — Export, New…, Save… — are in the bar. They are the
 * page's OWN nodes, never a copy: a button drawn twice is two buttons to keep in
 * step (its busy state, its disabled reason, its open menu), and the page's
 * listeners, its form and its component are bound to the first. So the element
 * that WRAPS them is moved into the bar's seat as a live DOM node and moved back
 * to its exact place:
 *
 * - a REST BOX is left where the wrapper stood, the wrapper's classes and its
 *   last measured size, drawing nothing — the anchor it returns before, and the
 *   reason its header does not reflow while it is away;
 * - the move is `ParentNode.moveBefore` where the browser has it, which keeps
 *   the keyboard on a focused button, a menu open and a transition running;
 *   `insertBefore` otherwise, with the keyboard put back by hand;
 * - a control that answered to a form by standing inside it is given that
 *   form's id for the stay, and loses it on the way back.
 *
 * THE CONTRACT IS ONE ATTRIBUTE, {@link STREAM_BAR_ACTIONS}, on the element
 * that wraps a page's page-level actions. The shared page header sets it on the
 * wrapper of its own `actions` (`molecule/page-header`); a page with a heading
 * of its own sets it by hand, on an element that generates a box — a
 * `display: contents` wrapper has no size for the rest box to keep — and that is
 * drawn from first to last, with no element beside it that comes or goes: React
 * inserts an element BEFORE the next one it has drawn under the same parent, and
 * a node standing in the seat is not there to insert before.
 *
 * React is not told: what it later draws into the wrapper — a late button, a
 * busy label — lands in it wherever it stands. What React cannot do is fetch the
 * wrapper out of the seat when the component that drew it goes, which is why
 * whoever owns it calls {@link returnBarActionsUnder} on its way out, in the
 * cleanup of a layout effect.
 *
 * A LAYER A RIDING CONTROL OPENS — its menu, its picker — STANDS IN THE TOP
 * LAYER (a `popover`, a modal `<dialog>`), where it is drawn over the page
 * whatever box holds the control. A seat short of room scrolls its buttons
 * sideways, and a box that scrolls cuts off every layer drawn in place inside
 * it; so a wrapper that carries one drawn in place ({@link holdsClippedLayer})
 * is never put in a seat that scrolls — it keeps its header.
 *
 * Without a bar nothing reads the mark and nothing is ever moved: it is an inert
 * attribute there.
 */

/** The mark on the element that wraps a page's page-level actions. */
export const STREAM_BAR_ACTIONS = "data-stream-bar-actions";

/** The mark on the box that keeps the actions' place while they are in the bar. */
export const STREAM_BAR_ACTIONS_REST = "data-stream-bar-actions-rest";

/**
 * What a bar watches its page and its own row for: the page's marked buttons
 * drawn, emptied or replaced, and the mark set or dropped — the records
 * {@link movesBarActions} reads.
 */
export const BAR_ACTIONS_CHANGES: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: [STREAM_BAR_ACTIONS],
};

/** Either end of a move: the wrapper, or the box standing in its place. */
const MARKED = `[${STREAM_BAR_ACTIONS}], [${STREAM_BAR_ACTIONS_REST}]`;

/** The shared page header — the owner of the wrapper it marks. */
const HEADER = '[data-testid="page-header"]';

/** Where the shared page header says which heading it draws. */
const HEADER_LEVEL = "data-level";

/** The level of a header that opens a page INSIDE a shell — the shell owns the `h1`. */
const SECTION = "section";

/** The controls a form owns by ancestry alone. */
const CONTROLS = "button, input, select, textarea";

/**
 * A layer drawn IN PLACE, inside its ancestors' clips: a daisyUI focus menu
 * (`dropdown-content`), or a dialog that is neither a `popover` nor a
 * `<dialog>` element.
 */
const CLIPPED_LAYERS =
  ".dropdown-content:not([popover]), [role='dialog']:not([popover], dialog)";

/** The id given to a form that has none, so a control outside it can name it. */
const MINTED_FORM_ID = "fc-stream-bar-form-";

let mintedForms = 0;

type FormControl =
  | HTMLButtonElement
  | HTMLInputElement
  | HTMLSelectElement
  | HTMLTextAreaElement;

/** Everything a wrapper's stay in the bar changed — what its way back undoes. */
interface Away {
  /** The box in its place, at its last measured size. */
  readonly rest: HTMLElement;
  /** The seat it was moved into — it is fetched out of this seat only. */
  readonly seat: HTMLElement;
  /** The form it stood in, which its controls still answer to. */
  readonly form: HTMLFormElement | null;
  /** The controls given the form's id for the stay. */
  readonly kept: Set<Element>;
  /** The id minted for a form that brought none — `null` when it had its own. */
  minted: string | null;
}

/** A wrapper in a seat → what it left behind. */
const AWAY = new WeakMap<HTMLElement, Away>();

/** A rest box → the wrapper it stands in for. */
const RESTS = new WeakMap<Element, HTMLElement>();

/**
 * `ParentNode.moveBefore` — the move that keeps a node's state — where the
 * browser has it. Declared here because TypeScript's DOM library has it for a
 * document alone.
 */
interface StateKeepingParent {
  moveBefore(node: Node, child: Node | null): void;
}

/**
 * THE ACTIONS A TURN'S BAR TAKES: the first marked wrapper under `page`, in
 * document order, that DRAWS something — home or already in the seat (it is
 * found through its rest box). A wrapper with nothing rendered in it is passed
 * over, so an empty `actions` slot never travels and the seat stays absent.
 *
 * OWNERSHIP: a wrapper the page header marked rides under the turn's own
 * heading — the header `heading` belongs to — and so does the wrapper of a
 * SECTION header: a page inside a shell that owns the turn's `h1` (a Settings
 * pane under "Settings"), whose buttons are the page's and have no bar but the
 * shell's. Another PAGE header drawn on the same page keeps its buttons. A
 * wrapper marked by hand stands outside every page header and is the page's
 * own.
 *
 * `except` are wrappers the caller will not take again for now, those it sent
 * home.
 */
export function findBarActions(
  page: Element,
  heading: Element,
  except: ReadonlySet<HTMLElement>,
): HTMLElement | null {
  const header = heading.closest(HEADER);
  for (const place of Array.from(page.querySelectorAll(MARKED))) {
    const actions = RESTS.get(place) ?? place;
    if (
      !(actions instanceof HTMLElement) ||
      !actions.hasAttribute(STREAM_BAR_ACTIONS)
    )
      continue;
    if (except.has(actions)) continue;
    if (!rides(place.closest(HEADER), header)) continue;
    if (draws(actions)) return actions;
  }
  return null;
}

/**
 * Moves `actions` into `seat`, leaving its rest box where it stood. Safe to
 * call again for a wrapper that is already there: it then only gives the
 * form's id to the controls drawn into it since. A wrapper its page took back
 * out of the seat meanwhile — a list reordered, a part drawn again —
 * ends that stay first, so its old rest box never outlives it.
 */
export function seatBarActions(actions: HTMLElement, seat: HTMLElement): void {
  if (AWAY.has(actions) && actions.parentNode !== seat)
    returnBarActions(actions);
  const away = AWAY.get(actions) ?? leave(actions, seat);
  if (away !== null) keepForm(actions, away);
}

/**
 * Puts `actions` back before its rest box and undoes what the stay added — the
 * controls' `form`, a minted form id, the rest box. A wrapper that is home is
 * left alone. One that is no longer in its seat was removed by its page, and is
 * not brought back; one whose place is gone has nowhere to return to, and
 * leaves the seat.
 */
export function returnBarActions(actions: HTMLElement): void {
  const away = AWAY.get(actions);
  if (away === undefined) return;
  AWAY.delete(actions);
  RESTS.delete(away.rest);
  for (const control of away.kept) control.removeAttribute("form");
  const form = away.form;
  if (
    form !== null &&
    away.minted !== null &&
    form.getAttribute("id") === away.minted
  )
    form.removeAttribute("id");
  const home = away.rest.parentNode;
  if (actions.parentNode === away.seat) {
    if (home === null) actions.remove();
    else moveTo(home, actions, away.rest);
  }
  away.rest.remove();
}

/**
 * Brings home every wrapper whose place is under `root` — the call of a
 * component that goes while its buttons are in the bar. Without it the
 * wrapper would stay in the seat, showing the buttons of a page that is gone,
 * until the bar next looked.
 */
export function returnBarActionsUnder(root: Element): void {
  for (const rest of Array.from(
    root.querySelectorAll(`[${STREAM_BAR_ACTIONS_REST}]`),
  )) {
    const actions = RESTS.get(rest);
    if (actions !== undefined) returnBarActions(actions);
  }
}

/**
 * Whether a mutation can change which wrapper a bar takes, or whether it draws:
 * the mark set or dropped, something drawn into or out of a marked element, or
 * a subtree holding one added or removed. Reads no layout.
 */
export function movesBarActions(record: MutationRecord): boolean {
  if (record.type === "attributes")
    return record.attributeName === STREAM_BAR_ACTIONS;
  const target = record.target;
  if (target instanceof Element && target.closest(MARKED) !== null) return true;
  return [
    ...Array.from(record.addedNodes),
    ...Array.from(record.removedNodes),
  ].some(
    (node) =>
      node instanceof Element &&
      (node.matches(MARKED) || node.querySelector(MARKED) !== null),
  );
}

/**
 * Whether `actions` carries a layer a box that scrolls would cut off: a menu
 * or a dialog drawn in place, open or not — a closed menu is one press from
 * being a clipped one.
 */
export function holdsClippedLayer(actions: Element): boolean {
  return actions.querySelector(CLIPPED_LAYERS) !== null;
}

/**
 * The width of the widest box drawn under `element` — one control of a page's
 * actions. Read through the children as {@link draws} reads them, so a
 * `display: contents` slot answers with its buttons' boxes, never its own.
 */
export function widestDrawn(element: Element): number {
  let widest = 0;
  for (const child of Array.from(element.children)) {
    const box = child.getBoundingClientRect();
    widest = Math.max(
      widest,
      box.width > 0 && box.height > 0 ? box.width : widestDrawn(child),
    );
  }
  return widest;
}

/** Whether a wrapper whose place is under the header `owner` rides the bar of the turn `header` heads. */
function rides(owner: Element | null, header: Element | null): boolean {
  return (
    owner === null ||
    owner === header ||
    owner.getAttribute(HEADER_LEVEL) === SECTION
  );
}

/**
 * Whether anything under `element` has a box with an area. Read through the
 * children, because the wrapper's own box says nothing: the header may
 * be given a `display: contents` element, which has no box while its buttons
 * do, and an empty slot still has the wrapper's.
 */
function draws(element: Element): boolean {
  return Array.from(element.children).some((child) => {
    const box = child.getBoundingClientRect();
    return (box.width > 0 && box.height > 0) || draws(child);
  });
}

/** The wrapper leaves for the seat: its rest box first, then the move. `null` for a wrapper with no place. */
function leave(actions: HTMLElement, seat: HTMLElement): Away | null {
  const home = actions.parentNode;
  if (home === null) return null;
  const away: Away = {
    rest: restFor(actions),
    seat,
    form: actions.closest("form"),
    kept: new Set<Element>(),
    minted: null,
  };
  home.insertBefore(away.rest, actions);
  moveTo(seat, actions, null);
  AWAY.set(actions, away);
  RESTS.set(away.rest, actions);
  return away;
}

/**
 * THE REST BOX: the wrapper's classes — so it is the same item of the same row,
 * with the same margins and bounds — pinned to the size the wrapper was last
 * drawn at, and unseen. Its `display` is the wrapper's computed one, which the
 * classes alone do not say for an element whose tag sets it; a bare inline
 * wrapper keeps its box as `inline-block`, since an inline box takes no size.
 */
function restFor(actions: HTMLElement): HTMLElement {
  const box = actions.getBoundingClientRect();
  const display = getComputedStyle(actions).display;
  const rest = actions.ownerDocument.createElement("div");
  rest.className = actions.className;
  rest.setAttribute(STREAM_BAR_ACTIONS_REST, "");
  rest.setAttribute("aria-hidden", "true");
  rest.style.boxSizing = "border-box";
  rest.style.width = `${String(box.width)}px`;
  rest.style.height = `${String(box.height)}px`;
  rest.style.display = display === "inline" ? "inline-block" : display;
  rest.style.visibility = "hidden";
  return rest;
}

/**
 * FORM ASSOCIATION SURVIVES THE MOVE: a Save that submitted its form by
 * standing inside it would press nothing from the bar. Every control of the
 * wrapper that no form owns now, and that names none itself, is given the id
 * of the form the wrapper stood in — minted when the form has none. A control
 * with a `form` of its own, or inside a form the wrapper carries, is left as
 * it is.
 */
function keepForm(actions: HTMLElement, away: Away): void {
  const form = away.form;
  if (form === null) return;
  const orphans = Array.from(actions.querySelectorAll(CONTROLS)).filter(
    orphaned,
  );
  if (orphans.length === 0) return;
  const id = formIdOf(form, away);
  for (const control of orphans) {
    control.setAttribute("form", id);
    away.kept.add(control);
  }
}

function orphaned(control: Element): boolean {
  return (
    isFormControl(control) &&
    control.form === null &&
    !control.hasAttribute("form")
  );
}

function isFormControl(element: Element): element is FormControl {
  return (
    element instanceof HTMLButtonElement ||
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  );
}

/** The form's id as its attribute has it (never a control named `id`), minted when it has none. */
function formIdOf(form: HTMLFormElement, away: Away): string {
  const own = form.getAttribute("id");
  if (own !== null && own !== "") return own;
  mintedForms += 1;
  const minted = `${MINTED_FORM_ID}${String(mintedForms)}`;
  form.setAttribute("id", minted);
  away.minted = minted;
  return minted;
}

/**
 * `node` into `parent`, before `before`. `moveBefore` keeps the node's state
 * and is allowed only between two places of the one connected document — a
 * wrapper going home into a header that is no longer on the page is
 * inserted the plain way. The plain way drops the keyboard, which is put back
 * on the control that had it, without scrolling to it, and closes every
 * popover the node holds open — a menu, a picker — which is shown again where
 * the node lands.
 */
function moveTo(parent: Node, node: HTMLElement, before: Node | null): void {
  if (keepsState(parent) && parent.isConnected && node.isConnected) {
    parent.moveBefore(node, before);
    return;
  }
  const focused = node.ownerDocument.activeElement;
  const held =
    focused instanceof HTMLElement && node.contains(focused) ? focused : null;
  const shown = shownLayers(node);
  parent.insertBefore(node, before);
  for (const layer of shown) {
    if (layer.isConnected) layer.showPopover();
  }
  if (held?.isConnected === true) held.focus({ preventScroll: true });
}

/** The popovers open under `node` — none where the browser has no popover API to ask. */
function shownLayers(node: HTMLElement): HTMLElement[] {
  if (typeof node.showPopover !== "function") return [];
  return Array.from(node.querySelectorAll<HTMLElement>(":popover-open"));
}

function keepsState(parent: Node): parent is Node & StateKeepingParent {
  return "moveBefore" in parent && typeof parent.moveBefore === "function";
}
