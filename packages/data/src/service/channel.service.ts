import { createStore, type StoreApi } from "zustand/vanilla";

import type { Shop, Shops } from "../shop/shop.ts";
import { STORE_NAME_STORAGE_KEY } from "../type/channel-switch.types.ts";

/** What was read of the shops of a person; null where it is not read yet. */
export interface ChannelRead {
  readonly shops: readonly Shop[] | null;
  readonly rights: readonly string[] | null;
}

interface ChannelState extends ChannelRead {
  /** The shop that was open last in this browser, and what it was called. */
  readonly kept: { readonly id: string; readonly name: string } | null;
}

/** Where a browser keeps the name of the open shop. */
export type NameStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const NOTHING_READ: ChannelRead = { shops: null, rights: null };

/** What a shop is called: its name, or its code while it has none. */
function channelLabel(shop: Shop): string {
  const name = shop.name.trim();
  return name === "" ? shop.code : name;
}

/** The open shop: the kept one, or the first of the list when the list has no such shop; null while none is loaded. */
export function openShopOf({ shops, kept }: ChannelState): Shop | null {
  return shops?.find(({ id }) => id === kept?.id) ?? shops?.[0] ?? null;
}

/** What the open shop is called. While none is loaded it is the kept name, so a page that is loaded anew has it at once. */
export function storeNameOf(state: ChannelState): string | null {
  const shop = openShopOf(state);
  return shop === null ? (state.kept?.name ?? null) : channelLabel(shop);
}

/**
 * The open shop and the rights of the person in it, for one page or one request.
 * Of all this the browser keeps the id and the name of the open shop alone, in
 * `storage`; a server has none.
 */
export function createChannelService(
  shops: Shops,
  { shops: list, rights }: ChannelRead = NOTHING_READ,
  storage?: NameStorage,
) {
  const store: StoreApi<ChannelState> = createStore<ChannelState>()(() => ({
    shops: list,
    rights,
    kept: null,
  }));
  /** Gone once the person was forgotten: what still arrives after that is not kept. */
  let keptIn = storage;

  function inBrowser<T>(act: (place: NameStorage) => T): T | undefined {
    if (keptIn === undefined) return undefined;
    try {
      return act(keptIn);
    } catch {
      // This browser lets no page keep anything: the name holds as long as the page is open.
      return undefined;
    }
  }

  /** Takes over what changed, and keeps the shop that is open then, when there is one. */
  function takeOver(change: Partial<ChannelState>): void {
    const shop = openShopOf({ ...store.getState(), ...change });
    if (shop === null) {
      store.setState(change);
      return;
    }
    const kept = { id: shop.id, name: channelLabel(shop) };
    store.setState({ ...change, kept });
    inBrowser((place) =>
      place.setItem(STORE_NAME_STORAGE_KEY, `${kept.id} ${kept.name}`),
    );
  }

  async function fetchList(): Promise<void> {
    takeOver({ shops: await shops.list() });
  }

  async function fetchRights(): Promise<void> {
    store.setState({ rights: await shops.rights() });
  }

  return {
    store,
    fetchList,
    fetchRights,

    /** Reads the shops and the rights, also when they were read before, and takes over what came. */
    async fetchShop(): Promise<void> {
      await Promise.all([fetchList(), fetchRights()]);
    },

    /** Gives the open shop another name, which is there at once. While no shop is loaded nothing is asked. */
    async renameStore(name: string): Promise<void> {
      if (openShopOf(store.getState()) === null) return;
      const renamed = await shops.rename(name);
      const loaded = store.getState().shops;
      if (loaded === null) return;
      takeOver({
        shops: loaded.map((shop) => (shop.id === renamed.id ? renamed : shop)),
      });
    },

    /** Reads what this browser kept of the shop that was open last. */
    recallStoreName(): void {
      const text = inBrowser((place) => place.getItem(STORE_NAME_STORAGE_KEY));
      const [, id, name] = /^(\S+) (.+)$/s.exec(text ?? "") ?? [];
      takeOver(id && name ? { kept: { id, name } } : {});
    },

    /** Drops the shops, the rights and the name that this browser kept. */
    forget(): void {
      store.setState({ ...NOTHING_READ, kept: null });
      inBrowser((place) => place.removeItem(STORE_NAME_STORAGE_KEY));
      keptIn = undefined;
    },
  };
}
export type ChannelService = ReturnType<typeof createChannelService>;
