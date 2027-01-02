# Contributing

Frame is at its very beginning, so a lot will still move. Thank you for having a look all the same.

## Issues

Say what you did, what you expected and what happened instead. Please never put a key, a password or the data of a real shop or customer into an issue, a change or a picture.

The label `factory` means that one of us has read an issue and lets our own builder, a program, take it: it writes the change and opens a pull request, which a person reads and merges like every other. Without the label it takes no issue.

## Changes

1. Open an issue first and say what you want to change, so that nobody works for nothing.
2. Run the checks before you send the change:

   ```sh
   corepack enable
   pnpm install
   pnpm check
   ```

3. If the change touches a file that a release gives to every project, write [a note](#the-note-of-a-change) for it.
4. One of us reads every change before it is merged.

The message of a commit and the text of a pull request name who made the change: people, and our own builder where it took part (`Co-authored-by: factory-forgecart[bot] <359828196+factory-forgecart[bot]@users.noreply.github.com>`). They name no tool. Some programs write a line of their own into both, such as `Generated with …`: leave it out. `pnpm check` refuses it.

What you send comes under the [Apache License 2.0](LICENSE), as section 5 of the licence says. So send only what is yours to give: no code, picture or typeface whose licence you do not know.

### The note of a change

Every shop has a project: its own copy of the files of a release. So a change says in a few public sentences what it means for a project that exists already. The text of a release is made of these notes alone.

A note is asked for as soon as a change adds, changes, moves or removes a file that a release holds. That is every file that `left_out` in `release/form.json` does not name. A file that the change newly writes into `left_out` counts as removed.

Make a new file `release/changes/<word>.md`, with a word of your own. For a file that was moved it looks like this:

```text
what: The list of orders has its own folder.
why: One file held the list and the page of an order, and both grew.
see: Your project has a file in `apps/dashboard/src/custom` that imports `orders.ts`.
moved: `apps/dashboard/src/orders.ts` -> `apps/dashboard/src/orders/list.ts`
```

- `see` says how somebody sees whether the change matters to their project.
- Each file that was moved has a line `moved: <old path> -> <new path>`, and each one that was removed a line `gone: <path>`. A path stands between backticks.
- Once a release stands, a line `moved` also needs a `major` in `release/form.json` that is above the first figure of the last release.
- If nobody has to know of the change, and no file was moved or removed, one line with the reason is the whole note:

  ```text
  none: Only a comment changed.
  ```

Commit the note with the change, and then ask whether something is missing. The program reads commits alone, and the run on GitHub asks it too, before every other check:

```sh
node tools/release/check-note.ts origin/main
```

A note of an earlier change is never changed or removed. A change that takes an earlier one back keeps the note of that one and brings its own.

`kept` in `release/form.json` names the places of the merchant, which no later release writes. Once a release stands, no change touches them, with or without a note. Only a place that moves as a whole passes: every file with the same bytes and a line `moved`, the new place in `kept` instead of the old one, and a raised `major`.
