/** Switches the docs site's diagram between the site's colors and Relay's. */
import { find } from "../../dom/find";

/** Relay publishes a palette as these variables on the diagram, and uses its own colors without them. */
const PALETTE_VARIABLE = /^--relay-(?:light|dark)-/;

/**
 * Connects the switch in `site`. Only variables change, so a story goes on playing, and its controls
 * and an opened part change with the drawing.
 * @throws {Error} When the site has no switch or no diagram.
 */
export function startPaletteSwitch(site: HTMLElement): void {
  const { style } = find(site, "[data-relay-root]");
  const palette = [...style]
    .filter((name) => PALETTE_VARIABLE.test(name))
    .map((name) => [name, style.getPropertyValue(name)] as const);

  function show(colors: string) {
    for (const [name, value] of palette) {
      if (colors === "site") style.setProperty(name, value);
      else style.removeProperty(name);
    }
  }

  const control = find(site, "[data-switch]");
  for (const choice of control.querySelectorAll<HTMLInputElement>("[data-choice]")) {
    choice.addEventListener("change", () => show(choice.value));
    // A reload can bring back the reader's last choice.
    if (choice.checked) show(choice.value);
  }
  control.classList.remove("invisible");
}
