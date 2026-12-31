import daisyui from "daisyui";
import theme from "daisyui/theme";

/**
 * daisyUI and its `daisyui/theme` as one Tailwind plugin (a block with a `name` is a theme), without the
 * rules that ask the ROOT for something below it, `:root:has(…)`. There are two kinds, and the dashboard
 * uses neither: a theme chosen by a checkbox (`ThemeService` writes `data-theme`), and a lock on the
 * document's scrolling under a modal or a drawer (the document never scrolls, the content column does).
 *
 * They are not free. While one of them is in the sheet, the browser looks through the whole page again
 * every time a node comes or goes and a size is read, and a graph does that dozens of times per drawing.
 */
const ASKS_THE_ROOT = /^\s*(?::where\()?:root:has\(/;

/** `css`, Tailwind's own nested objects, without the selectors above. */
function withoutRootQuestions(css) {
  if (Array.isArray(css)) return css.map(withoutRootQuestions);
  if (css === null || typeof css !== "object") return css;
  const rules = [];
  for (const [selector, body] of Object.entries(css)) {
    const kept = selector
      .split(/,(?![^(]*\))/)
      .filter((part) => !ASKS_THE_ROOT.test(part));
    if (kept.length > 0)
      rules.push([kept.join(","), withoutRootQuestions(body)]);
  }
  return Object.fromEntries(rules);
}

/**
 * `css` without daisyUI's `@scope (&)`, which `.join` alone has: `next dev` cannot read what stands in it
 * and answers every page with a fault. The corners it gives to the ends of a join are in styles/daisyui.css.
 */
function withoutScopes(css) {
  if (Array.isArray(css)) return css.map(withoutScopes);
  if (css === null || typeof css !== "object") return css;
  return Object.fromEntries(
    Object.entries(css)
      .filter(([selector]) => !selector.startsWith("@scope"))
      .map(([selector, body]) => [selector, withoutScopes(body)]),
  );
}

/** The words of a theme that name typefaces (the list of all words: styles/daisyui.css). */
const NAMES_TYPEFACES = /^--theme-(?:font|display|mono)$/;

/** A typeface's name of more than one plain word stands in quotation marks. */
function quoted(name) {
  return /^[a-z-]+$/i.test(name) || name.includes("(")
    ? name
    : JSON.stringify(name);
}

/**
 * The words of a theme as they were written. Tailwind hands a value with commas over as a list, and a
 * typeface's name without its quotation marks; left so, the last part alone would reach the sheet.
 */
function wholeWords(options) {
  const words = Object.entries(options).map(([word, value]) => {
    if (!word.startsWith("--")) return [word, value];
    const parts = Array.isArray(value) ? value : [value];
    return [
      word,
      parts
        .map((part) =>
          NAMES_TYPEFACES.test(word) ? quoted(String(part)) : String(part),
        )
        .join(", "),
    ];
  });
  return Object.fromEntries(words);
}

function daisyuiForTheDashboard(options) {
  const { handler, config } =
    options?.name === undefined ? daisyui(options) : theme(wholeWords(options));
  return {
    config,
    handler: (api) => {
      handler({
        ...api,
        addBase: (css) => api.addBase(withoutRootQuestions(css)),
        addComponents: (css) => api.addComponents(withoutRootQuestions(css)),
        addUtilities: (css) => api.addUtilities(withoutScopes(css)),
      });
    },
  };
}
daisyuiForTheDashboard.__isOptionsFunction = true;

export default daisyuiForTheDashboard;
