import type { Data } from "../data.ts";
import { DataFault } from "../fault.ts";
import { sampleAnswers } from "../person/sample.ts";
import type { SampleState } from "../sample-data.ts";
import { COVERS_ALL } from "../service/permission.service.ts";
import type { Shop } from "./shop.ts";

const FIRST: Shop = {
  id: "shop-1",
  code: "blue-cups",
  name: "Blue Cups",
  siteAddress: "https://blue-cups.shop.example",
  previewAddress: "https://preview.blue-cups.shop.example",
};

const SECOND: Shop = {
  id: "shop-2",
  code: "red-plates",
  name: "Red Plates",
  previewAddress: "https://preview.red-plates.shop.example",
};

const WITHOUT_NAME: Shop = { id: FIRST.id, code: FIRST.code, name: "" };

/** What the person may do in a state where that is not everything. */
const RIGHTS: Partial<Record<SampleState, readonly string[]>> = {
  "without-rights": [],
  "publish-read-only": ["workspace.deployment.read"],
  "publish-not-allowed": [],
  "domains-read-only": ["channel.domain.read"],
  "domains-not-allowed": [],
};

function shopIn(state: SampleState): Shop {
  if (state === "second-person") return SECOND;
  return state === "shop-without-name" ? WITHOUT_NAME : FIRST;
}

/** The made-up shop of the person who is signed in, and what they may do there, as `state` says. */
export function sampleShops(state: SampleState): Pick<Data, "shops"> {
  const { reachSignedIn } = sampleAnswers(state);
  const rights = RIGHTS[state] ?? [COVERS_ALL];
  let shop = shopIn(state);

  return {
    shops: {
      async list() {
        await reachSignedIn();
        return [shop];
      },
      async rename(name) {
        await reachSignedIn();
        if (!rights.includes(COVERS_ALL))
          throw new DataFault({ code: "permission_denied", kind: "said-no" });
        shop = { ...shop, name };
        return shop;
      },
      async rights() {
        await reachSignedIn();
        return rights;
      },
    },
  };
}
