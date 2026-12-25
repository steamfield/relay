/** Which theme the page shows, and when the header's button changes it. */
import type { Mode } from "./palettes";

/** Reads the theme that was set before the first paint or by the button since. */
export const pageTheme = (): Mode =>
  document.documentElement.classList.contains("dark") ? "dark" : "light";

/** Calls `onChange` after each change of theme, for the life of the page. */
export function followPageTheme(onChange: () => void): void {
  let last = pageTheme();
  new MutationObserver(() => {
    const theme = pageTheme();
    if (theme === last) return;
    last = theme;
    onChange();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
}
