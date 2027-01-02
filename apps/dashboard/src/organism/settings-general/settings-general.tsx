"use client";

import {
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { useOpenShop } from "@frame/data/person/person-provider.ts";
import { textOf } from "@frame/data/service/error-message.service.ts";
import { BusyButton } from "@frame/ui/atom/busy-button/busy-button.tsx";
import { ErrorState } from "@frame/ui/atom/error-state/error-state.tsx";
import { PageHeader } from "@frame/ui/molecule/page-header/page-header.tsx";
import { PageSkeleton } from "@frame/ui/molecule/page-skeleton/page-skeleton.tsx";
import { useToast } from "@frame/ui/service/toast.service.ts";
import { usePageLoad } from "@frame/ui/util/page-load.util.ts";
import { useWords } from "@frame/ui/words/words.ts";

import { useUnsaved } from "../../directive/unsaved.directive.ts";
import { words } from "./words.ts";

/** Listens to nothing: whether the server drew the page does not change. */
const nothing = () => () => {};

/**
 * A Settings child: a SECTION header under the Settings page's one `h1`, with
 * no trail and no back. The page's Save is the header's busy button; Discard
 * stands beside it exactly while the form differs from what is saved. The root
 * is its own `page` container, so the two-column grid reads the child's column,
 * not the whole Settings frame.
 */
export function SettingsGeneral() {
  const said = useWords(words);
  const toast = useToast();
  const { shop, renameStore, fetchList } = useOpenShop();

  // What the server drew it has read a moment before. Any other opening reads the shop anew.
  const fromServer = useSyncExternalStore(
    nothing,
    () => false,
    () => true,
  );
  const [first] = useState(fromServer && shop !== null ? true : undefined);
  const load = usePageLoad(async () => {
    await fetchList();
    return true;
  }, first);

  /** What a person typed, null while nothing is typed. */
  const [typed, setTyped] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  /** A save runs. The state says so one drawing later, and a second press can come before that. */
  const saveRuns = useRef(false);

  const saved = shop?.name ?? "";
  const shopName = typed ?? saved;
  const isDirty = shop !== null && shopName !== saved;
  const form = useRef<HTMLFormElement>(null);
  useUnsaved(form, isDirty);

  // Whoever typed into the page of the server before this code was there has words in the box
  // that nothing told of, and the next drawing would write the saved name over them.
  const box = useRef<HTMLInputElement>(null);
  const takeEarlyWords = useEffectEvent(() => {
    const early = box.current?.value ?? saved;
    if (early !== saved) setTyped(early);
  });
  useLayoutEffect(() => takeEarlyWords(), []);

  async function save(): Promise<void> {
    if (saveRuns.current) return;
    saveRuns.current = true;
    setIsSaving(true);
    setErrorMessage("");
    try {
      const name = shopName.trim();
      // An empty name is left out of the save, which still ends only after this moment:
      // a second press in the same one is not heard.
      await (name === "" ? Promise.resolve() : renameStore(name));
      toast.success(said.saved);
      setTyped(null);
    } catch (fault) {
      setErrorMessage(textOf(fault));
    }
    saveRuns.current = false;
    setIsSaving(false);
  }

  function discard(): void {
    setTyped(null);
    setErrorMessage("");
  }

  return (
    <div
      className="@container/page flex flex-col"
      data-testid="settings-general"
    >
      <PageHeader
        title={said.title}
        subtitle={said.subtitle}
        level="section"
        loading={load.skeleton}
        actions={
          <div className="contents">
            {load.ready && (
              <>
                {isDirty && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    data-testid="settings-general-discard"
                    disabled={isSaving}
                    onClick={discard}
                  >
                    {said.discard}
                  </button>
                )}
                <BusyButton
                  type="button"
                  className="btn btn-primary btn-sm gap-2"
                  data-testid="settings-general-save"
                  label={said.save}
                  busyLabel={said.saving}
                  busy={isSaving}
                  disabled={!isDirty}
                  onClick={() => void save()}
                />
              </>
            )}
          </div>
        }
      />

      {load.failed && (
        <ErrorState
          variant="card"
          title={said.notLoaded}
          description={said.notLoadedHint}
          onRetry={load.reload}
        />
      )}
      {load.skeleton && (
        <PageSkeleton layout="settings-card" header={false} sections={1} />
      )}
      {load.ready && (
        <div className="flex flex-col gap-6">
          {errorMessage && (
            <ErrorState
              title={said.notSaved}
              description={errorMessage}
              retryLabel={null}
            />
          )}

          {/* A browser sends a form with one field at Enter and loads the page anew. */}
          <form ref={form} onSubmit={(event) => event.preventDefault()}>
            {/* The whole form, one fieldset reset so nothing moves: disabled from
                Save's press until the request lands, so what is saved is what the
                press read. */}
            <fieldset
              className="m-0 flex min-w-0 flex-col gap-6 border-0 p-0"
              disabled={isSaving}
            >
              <section className="card">
                <div className="card-body gap-4 p-4 @xl/page:p-5">
                  <h3 className="text-base font-semibold">
                    {said.shopInformation}
                  </h3>

                  <div className="grid grid-cols-1 gap-4 @2xl/page:grid-cols-2">
                    <fieldset className="fieldset">
                      <legend className="fieldset-legend">
                        {said.shopName}
                      </legend>
                      <input
                        ref={box}
                        type="text"
                        className="input w-full"
                        placeholder={said.shopNameHint}
                        value={shopName}
                        onChange={(event) => setTyped(event.target.value)}
                      />
                    </fieldset>
                  </div>
                </div>
              </section>
            </fieldset>
          </form>
        </div>
      )}
    </div>
  );
}
