"use client";

import { Fragment, useLayoutEffect, useRef, type ReactNode } from "react";

import { Skeleton } from "../../atom/skeleton/skeleton.tsx";
import { groupDigits } from "../../util/number-format.util.ts";
import { returnBarActionsUnder } from "../../util/stream/stream-bar-actions.ts";
import { useWords } from "../../words/words.ts";
import type {
  Breadcrumb,
  PageBackLink,
  PageHeaderDensity,
  PageHeaderLevel,
  PageMeta,
} from "./page-header.types.ts";
import { words } from "./words.ts";

/** Density → the header box. The compact band has no margin and, from `lg`, a hairline. */
const HEADER_CLASSES: Record<PageHeaderDensity, string> = {
  default: "mb-6 flex flex-col gap-2",
  compact:
    "flex min-w-0 flex-col gap-2 lg:shrink-0 lg:gap-1 lg:border-b lg:border-base-content/10 lg:px-6 lg:py-2.5",
};

/**
 * Density → the row holding the title block beside the actions. The default row
 * WRAPS by its own width: the actions sit beside the title block while the row
 * holds that block's 20rem basis, the gap and the actions' own width, and go
 * under it otherwise — never by the window, so a header in a narrow column reads
 * as a header that wide does.
 */
const ROW_CLASSES: Record<PageHeaderDensity, string> = {
  default: "flex flex-wrap items-start justify-between gap-3",
  compact: "flex flex-wrap items-center gap-x-4 gap-y-2",
};

/** Density → the title block. Compact lays the trail, the title and its status on ONE line. */
const LEAD_CLASSES: Record<PageHeaderDensity, string> = {
  default: "min-w-0 grow basis-80",
  compact:
    "flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 lg:flex-nowrap",
};

/** Density → the title line. Compact's contributes no box, so its parts join the line above. */
const TITLE_LINE_CLASSES: Record<PageHeaderDensity, string> = {
  default: "flex flex-wrap items-center gap-2",
  compact: "contents",
};

/** Density × level → the heading. ONE `h1` per document at either density. */
const TITLE_CLASSES: Record<
  PageHeaderDensity,
  Record<PageHeaderLevel, string>
> = {
  default: {
    page: "text-2xl font-semibold tracking-tight",
    section: "text-lg font-semibold",
  },
  compact: {
    page: "min-w-0 text-2xl font-semibold tracking-tight wrap-break-word lg:truncate",
    section: "min-w-0 text-lg font-semibold wrap-break-word lg:truncate",
  },
};

/** The address of a link: a path stays a path, its segments are joined. */
function addressOf({
  route,
  queryParams,
}: Pick<PageBackLink, "route" | "queryParams">): string {
  const path =
    typeof route === "string"
      ? route
      : route
          .map((piece, index) =>
            index === 0 ? piece : encodeURIComponent(piece),
          )
          .join("/");
  const query = new URLSearchParams(queryParams).toString();
  return query === "" ? path : `${path}?${query}`;
}

interface PageHeaderProps {
  /** The title text — the page's `h1`, or a section's `h2` (see `level`). */
  title: string;
  /**
   * `page` draws the document's `h1`; `section` draws an `h2` for a page inside a
   * shell whose own `h1` already names the section around it.
   */
  level?: PageHeaderLevel;
  /** The one-line explanation under the title. Hidden when empty, and at `compact`. */
  subtitle?: string;
  /**
   * The trail. The LAST crumb is this page (`aria-current`); a crumb with a
   * `route` is a link, one without is inert text. At `compact` the title closes
   * the trail, so pass only the pages ABOVE this one. Empty → no breadcrumb nav.
   */
  breadcrumbs?: readonly Breadcrumb[];
  /** The way back to the page above this one, drawn over the trail (default density); `null` draws none. */
  back?: PageBackLink | null;
  /** The back link's `data-testid` — a page that already has its own keeps it. */
  backTestId?: string;
  /** How many rows the page's list holds, a badge beside the title; `null` draws none. */
  count?: number | null;
  /** The identifying ids and stamps of THIS record, one quiet row. Empty → no row. */
  meta?: readonly PageMeta[];
  /** `default` is the header in rows; `compact` is the band over a full-frame canvas. */
  density?: PageHeaderDensity;
  /** The page's own read has not resolved yet: the header draws its skeleton. */
  loading?: boolean;
  /**
   * Whether the `tabs` are drawn. The strip has visible chrome of its own (a top
   * margin and a bottom rule), so an empty one would draw a stray line under
   * every page.
   */
  hasTabs?: boolean;
  /** The record's state pill, inline with the title. Never in `actions`. */
  status?: ReactNode;
  /** The buttons, ordered ghost → outline → primary, each `btn btn-sm gap-2`. The header owns the gap between them. */
  actions?: ReactNode;
  /** `tabs tabs-border`, with `hasTabs`. */
  tabs?: ReactNode;
}

/**
 * THE page header — the one way a dashboard page opens. A column: the way back,
 * the trail, the title row (title · count · status on the left, actions on the
 * right), one explanatory subtitle, the identifying meta, and a tab strip.
 *
 * THE RULES IT HOLDS
 * 1. The header never disappears. While `loading`, the trail and the back stay
 *    (they are known before the read resolves) and the title, status, subtitle,
 *    meta and the action row are skeletons of THEIR OWN geometry, so nothing
 *    moves when the record lands — and no Save is pressable over a record that
 *    is not there yet.
 * 2. The trail wraps between whole crumbs and never scrolls sideways.
 * 3. The title row wraps by its own width, never by the window.
 * 4. A list's trail is its sidebar section (inert), then the page; a section
 *    that names the page is dropped. A detail's root crumb is its LIST page,
 *    never "Dashboard".
 * 5. The actions can RIDE A TITLE BAR while the header is scrolled away: their
 *    wrapper carries `data-stream-bar-actions`, and a bar moves it — the live
 *    node, its listeners and its form with it — into its seat and back to this
 *    exact place (`util/stream/stream-bar-actions.ts`). So an action's handler,
 *    state and form association must not depend on WHERE it stands: nothing
 *    styles or finds one through the header around it. A layer an action opens —
 *    a menu, a picker — is a popover, in the top layer: the seat scrolls
 *    sideways where it is short of room, and actions that carry a layer drawn in
 *    place are left in the header there. Without a bar the mark is inert.
 *
 * Pure page chrome: it carries no card surface of its own, since it sits above
 * the content cards.
 *
 * @example A list page
 * <PageHeader
 *   title="Locations" count={total} breadcrumbs={trail}
 *   actions={<a className="btn btn-primary btn-sm gap-2" href="/dashboard/locations/new">New location</a>}
 * />
 * @example A detail page
 * <PageHeader
 *   title={order.code}
 *   back={{ label: "Back to orders", route: "/dashboard/orders" }}
 *   breadcrumbs={[{ label: "Orders", route: "/dashboard/orders" }, { label: order.code }]}
 *   meta={[{ label: "Order id", value: order.id, mono: true }]}
 *   loading={load.skeleton}
 *   actions={<BusyButton type="button" className="btn btn-primary btn-sm gap-2" label="Save" busy={saving} />}
 * />
 */
export function PageHeader({ density = "default", ...props }: PageHeaderProps) {
  const drawn = <Header density={density} {...props} />;
  // The compact band is an item of whatever box its caller draws it in.
  if (density !== "compact") return drawn;
  return <div className="contents">{drawn}</div>;
}

function Header({
  title,
  level = "page",
  subtitle = "",
  breadcrumbs = [],
  back = null,
  backTestId = "page-header-back",
  count = null,
  meta = [],
  density,
  loading = false,
  hasTabs = false,
  status,
  actions,
  tabs,
}: PageHeaderProps & { density: PageHeaderDensity }) {
  const said = useWords(words);
  const compact = density === "compact";

  // The header goes while its actions are in a title bar's seat (its page was
  // replaced under the bar): React takes the header off the page, and the
  // wrapper is not in it — so it is brought home first. The cleanup of a layout
  // effect still finds the header on the page, that of `useEffect` does not.
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const root = header.current;
    return () => {
      if (root !== null) returnBarActionsUnder(root);
    };
  }, []);

  /** The title skeleton mirrors the line box of the heading it stands in for. */
  const titleSkeletonHeight = level === "page" ? "1.75rem" : "1.25rem";
  const Title = level === "section" ? "h2" : "h1";
  return (
    <header
      ref={header}
      className={HEADER_CLASSES[density]}
      data-testid="page-header"
      data-level={level}
      data-density={density}
      aria-busy={loading ? "true" : undefined}
    >
      {/* The default density: the way back, then the trail, above the title row.
          Both stay while the header loads. The compact band draws its trail inline
          before the title. */}
      {!compact && back && (
        <a
          className="btn btn-ghost btn-sm -ml-2 w-fit gap-1"
          href={addressOf(back)}
          data-testid={backTestId}
        >
          <span
            className="iconify lucide--arrow-left size-4"
            aria-hidden="true"
          />
          {back.label}
        </a>
      )}

      {/* The trail wraps between WHOLE crumbs and never scrolls sideways. daisyUI
          draws the chevron as the crumb's own `::before`, so it travels with the
          crumb onto a wrapped line; a crumb wider than the trail keeps a line of
          its own and ellipsises inside it. The nav is `overflow-visible`: daisyUI's
          `overflow-x: auto` would cut a focused crumb's ring. Only a routed crumb
          keeps the pointer and the hover underline — the current page and a
          route-less crumb promise no click. */}
      {!compact && breadcrumbs.length > 0 && (
        <nav
          aria-label={said.breadcrumb}
          className="breadcrumbs overflow-visible py-0 text-sm"
          data-testid="page-header-crumbs"
        >
          <ul className="flex-wrap gap-y-1">
            {breadcrumbs.map(({ label, route, queryParams }, index) => (
              <li
                key={index}
                className="max-w-full min-w-0 not-first:before:shrink-0"
              >
                {index === breadcrumbs.length - 1 ? (
                  <span
                    className="block min-w-0 cursor-default truncate hover:no-underline"
                    aria-current="page"
                  >
                    {label}
                  </span>
                ) : route ? (
                  <a
                    className="block min-w-0 truncate"
                    href={addressOf({ route, queryParams })}
                  >
                    {label}
                  </a>
                ) : (
                  <span className="block min-w-0 cursor-default truncate hover:no-underline">
                    {label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className={ROW_CLASSES[density]}>
        <div className={LEAD_CLASSES[density]}>
          {/* The compact trail: the pages above this one, each followed by a
              chevron, and the title closes it — so no crumb is the current page. */}
          {compact && breadcrumbs.length > 0 && (
            <nav
              aria-label={said.breadcrumb}
              className="min-w-0 shrink"
              data-testid="page-header-crumbs"
            >
              <ol className="flex min-w-0 items-center gap-1.5 text-sm text-base-content/70">
                {breadcrumbs.map(({ label, route, queryParams }, index) => (
                  <li key={index} className="flex min-w-0 items-center gap-1.5">
                    {route ? (
                      <a
                        className="link truncate link-hover"
                        href={addressOf({ route, queryParams })}
                      >
                        {label}
                      </a>
                    ) : (
                      <span className="truncate">{label}</span>
                    )}
                    <span
                      className="iconify lucide--chevron-right size-4 shrink-0 text-base-content/40"
                      aria-hidden="true"
                    />
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {loading && compact && (
            <div className="contents" data-testid="page-header-skeleton">
              <Skeleton
                variant="text"
                width="14rem"
                height={titleSkeletonHeight}
              />
            </div>
          )}
          {loading && !compact && (
            <div
              className="flex flex-col gap-2"
              data-testid="page-header-skeleton"
            >
              <div className="flex items-center gap-2">
                <Skeleton
                  variant="text"
                  width="14rem"
                  height={titleSkeletonHeight}
                />
                <Skeleton variant="rect" width="2.5rem" height="1.25rem" />
              </div>
              <Skeleton variant="text" width="20rem" height="0.875rem" />
              <Skeleton variant="text" width="12rem" height="0.75rem" />
            </div>
          )}
          {!loading && (
            <>
              <div className={TITLE_LINE_CLASSES[density]}>
                <Title
                  className={TITLE_CLASSES[density][level]}
                  title={compact ? title : undefined}
                  data-testid="page-header-title"
                >
                  {title}
                </Title>

                {count !== null && (
                  <span
                    className="badge badge-sm bg-base-content/8 border-transparent tabular-nums"
                    data-testid="page-header-count"
                  >
                    {groupDigits(count)}
                  </span>
                )}

                <span className="contents" data-testid="page-header-status">
                  {status}
                </span>
              </div>

              {subtitle && !compact && (
                <p
                  className="mt-1 max-w-2xl text-sm text-base-content/60"
                  data-ground-ink=""
                >
                  {subtitle}
                </p>
              )}

              {meta.length > 0 && !compact && (
                <p
                  className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-base-content/50"
                  data-ground-ink="faint"
                  data-testid="page-header-meta"
                >
                  {meta.map(({ label, value, mono }) => (
                    <span key={label} className="flex items-center gap-1">
                      <span>{label}</span>
                      <span
                        className={
                          mono
                            ? "font-mono text-base-content/70"
                            : "text-base-content/70"
                        }
                        data-ground-ink=""
                      >
                        {value}
                      </span>
                    </span>
                  ))}
                </p>
              )}
            </>
          )}
        </div>

        {/* The actions never run past the row: a set wider than the header wraps
            inside it. While the header loads the seat holds two pills of an action's
            own size, so the row keeps its height and nothing is pressable early.
            Loaded, the wrapper is marked for a title bar, which moves it into its
            own seat while this header is scrolled away and leaves a box of this
            one's size in its place (rule 5). So React must always find the same
            element here: it is drawn under no condition, and nothing beside it
            comes or goes, since React would insert that before an element that is
            not in the row. */}
        <div
          className="flex max-w-full shrink-0 flex-wrap items-center gap-2"
          data-stream-bar-actions={loading ? undefined : ""}
          data-testid="page-header-actions"
        >
          {loading ? (
            <>
              <Skeleton variant="rect" width="5.5rem" height="2rem" />
              <Skeleton variant="rect" width="7rem" height="2rem" />
            </>
          ) : (
            actions
          )}
        </div>
      </div>

      {/* The compact facts: ONE line under the title row — `meta` with a dot
          between entries, the last one truncating first. */}
      {compact && meta.length > 0 && loading && (
        <Skeleton variant="text" width="20rem" height="0.75rem" />
      )}
      {compact && meta.length > 0 && !loading && (
        <p
          className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-base-content/60 lg:flex-nowrap"
          data-ground-ink="faint"
          data-testid="page-header-meta"
        >
          {meta.map(({ label, value, mono }, index) => {
            const last = index === meta.length - 1;
            return (
              <Fragment key={label}>
                <span className={last ? "min-w-0 truncate" : "shrink-0"}>
                  {label}{" "}
                  <span
                    className={
                      mono
                        ? "text-base-content/70 font-mono"
                        : "text-base-content/70"
                    }
                    data-ground-ink=""
                  >
                    {value}
                  </span>
                </span>
                {!last && (
                  <span className="shrink-0" aria-hidden="true">
                    ·
                  </span>
                )}
              </Fragment>
            );
          })}
        </p>
      )}

      {hasTabs && (
        <div
          className="mt-2 border-b border-base-300/60"
          data-testid="page-header-tabs"
        >
          {tabs}
        </div>
      )}
    </header>
  );
}
