# Working on this project

This is about a project that was made from Frame: the dashboard and the storefront of one shop, whose code belongs to the merchant. Whoever changes Frame itself reads `https://github.com/forgecart/frame/blob/main/CONTRIBUTING.md` instead.

## What stands where

- `apps/dashboard`: the app in which the merchant and their people work.
- `apps/storefront`: the public site of the shop.
- `packages/ui`: the parts of a page that both apps can use, and the light and the dark look.
- `packages/data`: what the apps ask the ForgeCart engine for. The engine keeps the data and the rules of the shop; it runs at ForgeCart and is no part of this project.
- The top folder: the settings for all of them, such as `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json` and `.oxlintrc.json`.

## The places of the merchant

No later release of Frame writes into these four. A new page goes into one of them first.

- `SHOP.md` holds the shop's own rules. Read it before any work.
- `apps/storefront/src/app/(custom)/` is for new pages of the storefront; the `README.md` in it shows how one is made.
- `apps/storefront/src/theme.css` is for the look of the storefront: what stands there counts over the look of `packages/ui`.
- `apps/dashboard/src/custom/` is for new pages of the dashboard; the `README.md` in it shows how one is made.

## Every other file

Every other file may be changed too. It is compared with the next release, and the two can differ there. So change a file of Frame only when a place of the merchant does not do.

The first page of the storefront is such a case: it is `apps/storefront/src/app/page.tsx`. A page at `/` below `(custom)` is never shown, and the build says nothing about it.

## Two names that are kept free

Make no folder `functions` and no folder `hooks` in the top folder: both names are kept free for later releases.

## Commands

Run these in the folder of an app, `apps/dashboard` or `apps/storefront`. None of them needs Nx.

- `pnpm dev` starts the app.
- `pnpm types` checks its types.
- `pnpm build` builds it.

## Rules of the code

- The storefront never imports a file of the dashboard.
- Only `packages/data` and the folder `src/server` of an app ask the ForgeCart engine for data.
- No key stands in anything that a browser gets.

## What not to do

- Do not write anything into `frame-release.json`: it says from which release the project came.
- Do not write anything into a file `.env`.
- Do not start a second dev server of an app where one runs.
- Do not change `agentRules` or `agentUpgrade` in the `next.config.ts` of an app.
