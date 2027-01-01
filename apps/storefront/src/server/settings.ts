// The settings of the storefront. Nobody else reads the environment for them.
// No component for the browser may import this file: it holds the key with which the server reads its shop.

import { readAll, type Given, type Place } from "./setting.ts";

/** The settings, checked and ready to use. Null stands for what is missing and may be. */
export interface Settings {
  place: Place;
  /** Where this app calls the engine, and the key with which its server reads its shop. */
  engine: { url: string; credential: string } | null;
  /** The address at which people open this app. */
  publicOrigin: string | null;
  /** The address at which a shop owner signs in. */
  dashboardUrl: string | null;
  /** Where an error on the server is told. */
  errorsUrl: string | null;
}

/** Reads the settings from `given` and throws `SettingFaults` where one is missing or wrong. */
export function readSettings(given: Given): Settings {
  return readAll(given, (from) => {
    // In the order of the table in the README: the faults are told in it.
    // On a computer of somebody's own these two stand together, or neither of them.
    const url = from.address({
      name: "FORGECART_ENGINE_URL",
      what: "where this app calls the engine",
      need: {
        workspace: "needed",
        live: "needed",
        "own-machine": from.has("FORGECART_CREDENTIAL")
          ? "needed"
          : "may be missing",
      },
    });
    const credential = from.text({
      name: "FORGECART_CREDENTIAL",
      what: "the key with which the storefront's server reads its shop",
      need: {
        workspace: "needed",
        live: "needed",
        "own-machine": from.has("FORGECART_ENGINE_URL")
          ? "needed"
          : "may be missing",
      },
    });
    const publicOrigin = from.addressWithoutPath({
      name: "FORGECART_PUBLIC_ORIGIN",
      what: "the address at which people open this app",
      need: {
        workspace: "needed",
        live: "may be missing",
        "own-machine": "may be missing",
      },
    });
    const dashboardUrl = from.address({
      name: "FORGECART_DASHBOARD_URL",
      what: "the address at which a shop owner signs in",
      need: {
        workspace: "needed",
        live: "needed",
        "own-machine": "may be missing",
      },
    });
    // Only checked: nothing in the app uses it.
    from.listOfAddressesWithoutPath({
      name: "FORGECART_DEV_ORIGINS",
      what: "the addresses at which the dev server is opened, with a comma between them",
      need: {
        workspace: "needed",
        live: "not read",
        "own-machine": "may be missing",
      },
    });
    const errorsUrl = from.address({
      name: "FORGECART_ERRORS_URL",
      what: "where an error on the server is told",
      need: {
        workspace: "needed",
        live: "not read",
        "own-machine": "not read",
      },
    });
    return {
      place: from.place,
      engine: url === null || credential === null ? null : { url, credential },
      publicOrigin,
      dashboardUrl,
      errorsUrl,
    };
  });
}

let read: Settings | undefined;

/** The settings of this server. The environment is read at the first call and not when this file is imported, since a build imports it too. */
export function settings(): Settings {
  read ??= readSettings(process.env);
  return read;
}

/** What an app on a computer of somebody's own says when it has no engine to ask; null where it has one. */
export function withoutEngine(): string | null {
  const { place, engine } = settings();
  return place === "own-machine" && engine === null
    ? "No engine is named, so this app asks none. FORGECART_ENGINE_URL and FORGECART_CREDENTIAL name it."
    : null;
}
