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

3. One of us reads every change before it is merged.

The message of a commit and the text of a pull request name who made the change: people, and our own builder where it took part (`Co-authored-by: factory-forgecart[bot] <359828196+factory-forgecart[bot]@users.noreply.github.com>`). They name no tool. Some programs write a line of their own into both, such as `Generated with …`: leave it out. `pnpm check` refuses it.

What you send comes under the [Apache License 2.0](LICENSE), as section 5 of the licence says. So send only what is yours to give: no code, picture or typeface whose licence you do not know.
