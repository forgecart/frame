# Frame

The storefront and the dashboard of a ForgeCart shop in one open repository, written in React.

- **Storefront:** the shop that customers see.
- **Dashboard:** the place where a merchant runs it.

Take it, change it and run your own version. The ForgeCart command line will make new shops from this repository, and the code of a shop belongs to its merchant from then on.

## Where it stands

**Both apps start, and there is nothing in them yet:** each has one plain page. Frame is built in the open from its first day, step by step.

Until the first stable release:

- Folders, names and the calls to the ForgeCart engine can change at any time.
- The engine is not open to callers from outside, so a copy cannot be connected to it yet.

## Starting it

You need [Node](https://nodejs.org) 24 and, for the browser tests, [Docker](https://docs.docker.com/get-started/get-docker/).

```sh
corepack enable
pnpm install
FRAME_SAMPLE_DATA=1 pnpm dev
```

`pnpm dev` starts both apps and says at which address each of them is.

**The dashboard shows made-up people, and only when you ask for them.** It has no engine to ask yet. With `FRAME_SAMPLE_DATA=1` at the start it opens for a made-up person who is signed in; without it `/dashboard` answers with an error, so that nobody takes made-up data for real. The cookie `frame-sample` names another state: `second-person`, `signed-out`, `refused` (the session has ended), `no-answer` (the engine cannot be reached), `shop-without-name` (the shop goes by its short code) or `without-rights` (the person may do nothing in the shop). Words that begin with `publish-` show a publish; the list of them stands in `packages/data/src/publish/sample.ts`. With `FRAME_HOME_GUIDE=1` at the start as well, a page can ask which first steps of its shop are done: change the storefront, connect a domain, publish. The states that begin with `first-steps-` show how far a new shop is.

**Signing in is no part of this repository.** In a workspace a program of ForgeCart stands in front of the dashboard and answers at `/_forgecart/sign-in` and `/_forgecart/sign-out`. A dashboard on a computer of your own has no real sign-in yet, only the made-up people.

| Command         | What it does                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------ |
| `pnpm dev`      | starts both apps; a change of a file shows at once                                               |
| `pnpm check`    | everything a change has to pass: layout, lint, types, tests, and the pages in a browser          |
| `pnpm build`    | builds both apps; `pnpm start` in the folder of an app then starts its build                     |
| `pnpm format`   | brings every file into the layout that `pnpm check` asks for                                     |
| `pnpm pictures` | takes a picture of every part in every state; `--compare <folder>` puts them beside earlier ones |

The browser tests run in the browser of one container image, so a page looks the same on every computer. The first run fetches that image, about 1 GB.

## What stands where

| Folder            | What                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------- |
| `apps/storefront` | the storefront; it cannot use a file of the dashboard                                                    |
| `apps/dashboard`  | the dashboard; [`src/custom`](apps/dashboard/src/custom/README.md) is the place for pages of your own    |
| `packages/ui`     | the parts of a page that both apps can use, and the light and the dark look                              |
| `packages/data`   | what the apps ask the ForgeCart engine for; only here and in `src/server` of an app is the engine called |

A small part is an `atom`, a part made of atoms a `molecule`, a whole area of a page an `organism`. A part never uses one of a larger kind.

**Every shared part on one page.** Start the dashboard with `FRAME_PARTS_SHEET=1 pnpm dev` and open `/parts`: it lists each part with its states, for example a button that is busy, and draws each of them alone. A part brings its states in a file `<name>.states.ts` beside it. `pnpm check` compares each one with its picture in `packages/ui/browser/pictures`; when you change a look on purpose, `pnpm pictures --keep` takes the new pictures, and they belong to your change.

## Settings

Each app reads its settings from its environment once, when it starts. **An app on a computer of your own needs none of them:** it starts, asks no engine and says so in one line. Where one is missing that is needed, or one is wrong, the app ends and names it. It never writes the value.

A file `.env` in the folder of an app can hold them: Next.js reads it by itself.

| Name                      | What it is                                                                 | Which app reads it | When it may be missing                                                                                            |
| ------------------------- | -------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `FORGECART_PLACE`         | where the app runs: `workspace`, `live` or `own-machine`                   | both               | on a computer of your own; without it the place is `own-machine`                                                  |
| `FORGECART_ENGINE_URL`    | where this app calls the engine                                            | both               | on a computer of your own; the storefront needs it there together with `FORGECART_CREDENTIAL`, or neither of them |
| `FORGECART_CREDENTIAL`    | the key with which the storefront's server reads its shop                  | the storefront     | on a computer of your own, together with `FORGECART_ENGINE_URL`                                                   |
| `FORGECART_PUBLIC_ORIGIN` | the address at which people open this app                                  | both               | on a published site and on a computer of your own                                                                 |
| `FORGECART_DASHBOARD_URL` | the address at which a shop owner signs in                                 | both               | on a computer of your own                                                                                         |
| `FORGECART_DEV_ORIGINS`   | the addresses at which the dev server is opened, with a comma between them | both               | on a computer of your own; a published site does not read it                                                      |
| `FORGECART_ERRORS_URL`    | where an error on the server is told                                       | both               | everywhere but in a workspace, and only there is it read                                                          |

`workspace` is the dev server in a workspace at ForgeCart, `live` a published site and `own-machine` a computer of your own. In the first two an address has to begin with `https://`; one with `http://` is taken there only for the same machine.

## What it sends to others

- **To ForgeCart:** nothing.
- **To [Gravatar](https://gravatar.com):** where a page shows a person who has an e-mail address and no picture of their own, the browser asks there for one. It sends a code made from the e-mail address, its SHA-256, and the address of your dashboard, as with every picture from elsewhere. For a person without a picture there the page draws initials. An `Avatar` that is given no `email` asks nobody.
- **To the makers of [Nx](https://nx.dev),** which runs the tasks of this repository: nothing. Three settings in `nx.json` see to it: it does not count what you do, it cannot be connected to its cloud, and the background process that fetches its newest version does not start. You can also do without Nx: `pnpm build` in the folder of an app builds that app alone.
- **To the makers of [Next.js](https://nextjs.org/telemetry):** `pnpm dev` and `pnpm build` tell them how Next.js is used, without your name. That is how Next.js comes. `NEXT_TELEMETRY_DISABLED=1` in your environment turns it off.

## What you may do with it

Frame is under the [Apache License 2.0](LICENSE). You may use it, change it, host it and sell it. Pass the licence and the [notice](NOTICE) on with it, and mark the files you changed.

The licence does not give you the name ForgeCart or its logo. Please give your own version its own name and its own logo.

## Taking part

- Something is wrong or missing? Open an issue.
- You want to change something? [CONTRIBUTING.md](CONTRIBUTING.md) says how a change gets in.
- You found a security fault? Please report it in private, as [SECURITY.md](SECURITY.md) says.
