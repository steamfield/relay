/** Puts the palette the reader or the demo picks on the docs site's diagram. */
import { palettes } from "../../colors/palettes";
import { recolor } from "../../colors/variables";
import { find } from "../../dom/find";
import { followSwitch } from "../../dom/follow-switch";

/** The name of the picker in the docs site. */
export const PICKER = "docs-colors";

/** The palette the site itself is in, which its diagram is published with. */
export const sitePalette = palettes.blue;

const choiceOf = (site: ParentNode, id: string) =>
  find<HTMLInputElement>(site, `[data-switch="${PICKER}"] [value="${id}"]`);

/**
 * Connects the picker in `site`. Only variables change, so a story goes on playing, and its controls
 * and an opened part change with the drawing.
 * @throws {Error} When the site has no picker or no diagram.
 */
export function startPalettes(site: HTMLElement): void {
  const diagram = find(site, "[data-relay-root]");
  followSwitch(site, PICKER, (id) => recolor(diagram, choiceOf(site, id).dataset.variables ?? ""));
}

/** Picks a palette without the reader. Its button is what the pointer goes to first. */
export function paletteButton(site: ParentNode, id: string): { button: Element; pick: () => void } {
  const choice = choiceOf(site, id);
  return {
    button: choice.closest("label") ?? choice,
    pick() {
      choice.checked = true;
      // A click from a script brings a trusted `input` event, which the demo would take for the reader's.
      choice.dispatchEvent(new Event("change"));
    },
  };
}
