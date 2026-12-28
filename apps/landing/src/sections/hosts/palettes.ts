/** Keeps the manual and its diagram in the same theme and palette. */
import type { MountedDiagram } from "../../demo/mount";
import { find } from "../../dom/find";

const first = { theme: "switchboard", palette: "blue" };
type Choice = typeof first;

function pickerFor(site: HTMLElement, mounted: Promise<MountedDiagram | null>) {
  const opening = { html: find(site, "[data-relay-root]").outerHTML, style: site.style.cssText };
  const status = find(site, '[role="status"]');
  const button = (value: string) => find<HTMLInputElement>(site, `[data-choice][value="${value}"]`);
  let shown = first;
  let turn = 0;

  function check({ theme, palette }: Choice) {
    button(theme).checked = true;
    button(palette).checked = true;
  }

  async function pick(choice: Choice) {
    const current = ++turn;
    status.textContent = "";
    const { theme, palette } = choice;
    if (theme === shown.theme && palette === shown.palette) return true;
    try {
      const { drawing, replace } = await import("./redraw");
      const initial = theme === first.theme && palette === first.palette;
      const file = button(theme).dataset.file;
      if (!file) throw new Error(`No drawing for ${theme}.`);
      const next = await drawing(initial ? "" : file, palette, opening);
      const live = await mounted;
      if (!live || current !== turn) return false;
      replace(live, next.root);
      site.style.cssText = next.style;
      shown = choice;
    } catch {
      if (current !== turn) return false;
      status.textContent = "Couldn’t load that drawing. Try again.";
    }
    check(shown);
    return true;
  }

  return { button, check, pick, cancel: () => turn++, reset: () => pick(first) };
}

/**
 * Connects the two pickers and gives the demo the same choices as the reader.
 * @throws {Error} When the manual is missing its diagram or controls.
 */
export function startPalettes(site: HTMLElement, mounted: Promise<MountedDiagram | null>) {
  const picker = pickerFor(site, mounted);
  picker.check(first);
  for (const group of site.querySelectorAll("[data-switch]")) {
    group.classList.remove("invisible");
    group.addEventListener("change", () => {
      const theme = find<HTMLInputElement>(site, '[name="docs-theme"]:checked').value;
      const palette = group.matches('[data-switch="docs-theme"]')
        ? "relay"
        : find<HTMLInputElement>(group, ":checked").value;
      const choice = { theme, palette };
      picker.check(choice);
      picker.pick(choice);
    });
  }
  return picker;
}
