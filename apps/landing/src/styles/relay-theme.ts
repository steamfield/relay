/**
 * Fits Relay's stylesheets into the page: under its own styles in the cascade, and following its theme.
 *
 * Relay's `auto` figures follow the system preference. This page has a theme button, so each of
 * those rules has to follow `<html class="dark">` as well, and stand down for a reader who chose
 * light on a dark system.
 *
 * Relay also prints light colors into a drawing and reads its variables only in the dark. The docs site
 * example changes those variables, so here a drawing reads them in both themes.
 */
import type { Plugin } from "vite";

const DARK_QUERY = /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{/g;

/** One rule that gives a shape its color from a variable. */
const PAINT_RULE = /^.*\[data-(?:fill|stroke)=\w+\] \{(?:fill|stroke): var\(--relay-[\w-]+\)\}\n/gm;

/** The index just past the brace that closes the block opened before `from`. */
function blockEnd(css: string, from: number): number {
  let depth = 1;
  for (let at = from; at < css.length; at++) {
    if (css[at] === "{") depth++;
    if (css[at] === "}" && --depth === 0) return at + 1;
  }
  throw new Error("Relay's stylesheet has a dark block that never closes.");
}

/** Rewrites every system-dark block to follow the page's `dark` and `light` classes. */
export function followPageTheme(css: string): string {
  let output = "";
  let copied = 0;
  for (const match of css.matchAll(DARK_QUERY)) {
    const start = match.index + match[0].length;
    const end = blockEnd(css, start);
    const rules = css.slice(start, end - 1);
    output += css.slice(copied, match.index);
    output += `@media (prefers-color-scheme: dark) { :root:not(.light) { ${rules} } }\n.dark { ${rules} }`;
    copied = end;
  }
  return output + css.slice(copied);
}

/** Moves the rules that color a drawing's shapes out of the dark block, so they always apply. */
export function paintFromVariables(css: string): string {
  const rules = css.match(PAINT_RULE) ?? [];
  return css.replace(PAINT_RULE, "") + rules.join("");
}

/**
 * Applies both of these to the stylesheets Relay publishes and puts them in the `relay` layer, so
 * the page's own rules and utilities win without outweighing Relay's selectors.
 */
export function relayTheme(): Plugin {
  return {
    name: "relay-theme",
    enforce: "pre",
    transform(code, id) {
      if (!/\/dist\/(render\/figure|player\/interactive)\.css$/.test(id.split("?")[0] ?? ""))
        return;
      return { code: `@layer relay {\n${followPageTheme(paintFromVariables(code))}\n}`, map: null };
    },
  };
}
