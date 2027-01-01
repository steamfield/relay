/**
 * The two actions every Relay example has: Copy, and Open in Playground. Astro components, the docs'
 * Markdown and the docs' editor all print them from here. `connect-copy.ts` makes Copy work, and
 * `follow-file.ts` keeps the link on a file that changes.
 */

/** The look of a control in the bar over an example. */
export const CONTROL =
  "text-relay-ink hover:text-relay-action rounded-part inline-flex min-h-9 shrink-0 cursor-pointer items-center px-2 text-sm font-medium transition-colors";

/** What a link that leaves the page where it is says to a screen reader. */
export const NEW_TAB = "(opens in a new tab)";

/**
 * Copy needs a script, so it stays out of sight until one has connected it. The link works without.
 *
 * @param link The example's address in Playground, from `playgroundLink`.
 */
export const actionsMarkup = (link: string) =>
  // In one box, so a bar too narrow for its name and both of them moves them down together.
  `<div class="flex items-center gap-x-1">` +
  `<button type="button" data-copy aria-live="polite" class="${CONTROL} invisible hidden min-w-16 justify-center scripted:inline-flex">Copy</button>` +
  `<a data-open-playground href="${link}" target="_blank" class="${CONTROL}">Open in Playground<span class="sr-only"> ${NEW_TAB}</span></a>` +
  `</div>`;
