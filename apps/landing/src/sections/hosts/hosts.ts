/**
 * Switches between the places one file can be shown, going through them once by itself after a change of
 * theme, and turns on the two live diagrams.
 */
import { createTabs } from "@steamfield/ui/tabs";
import { mountDiagram } from "../../demo/mount";
import { createPointer, type Pointer } from "../../demo/pointer";
import { createDemo } from "../../demo/run";
import { find } from "../../dom/find";
import { createMarker } from "../../motion/marker";
import { type MotionTools, withMotion } from "../../motion/tools";
import { hosts } from "./hosts-list";
import { startPalettes } from "./palettes";
import { printPanel } from "./print";
import { playSession } from "./session";

/**
 * Starts the section. Without motion a choice shows at once.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export function startHosts(): void {
  const section = find(document, "[data-hosts]");
  const panels = [...section.querySelectorAll<HTMLElement>("[data-host]")];
  const marker = createMarker(find(section, "[data-marker]"));
  const site = find(section, "[data-docs-site]");
  const docs = mountDiagram(find(site, "[data-diagram]"), "the docs site choice");
  const editor = mountDiagram(find(section, '[data-live="VS Code"]'), "the VS Code choice");
  const picker = startPalettes(site, docs);
  const tabOf = (id: string) => find(section, `[data-value="${id}"]`);
  let tools: MotionTools | undefined;
  let printing: gsap.core.Timeline | undefined;
  let pointer: Pointer | undefined;
  let byItself = false;

  function finishPrinting() {
    printing?.progress(1).kill();
    printing = undefined;
  }

  /** The reader's choice gets its own height, also when it is the place already on show. */
  function take() {
    if (!byItself) section.dataset.taken = "";
  }

  function choose(id: string) {
    finishPrinting();
    for (const live of [docs, editor]) live.then((diagram) => diagram?.explorer.player()?.pause());
    take();
    for (const panel of panels) panel.toggleAttribute("data-chosen", panel.dataset.host === id);
    marker.moveTo(tabOf(id));
    const chosen = find(section, "[data-chosen]");
    if (tools) printing = printPanel(tools, chosen);
  }

  /** Goes to a place without the reader. */
  function goTo(id: string) {
    byItself = true;
    tabOf(id).click();
    byItself = false;
  }

  createTabs(section, { onValueChange: choose });
  find(section, '[role="tablist"]').addEventListener("click", take);
  marker.moveTo(find(section, '[role="tab"][aria-selected="true"]'));
  // A reader who starts using a drawing gets all of it at once.
  for (const type of ["pointerdown", "keydown"])
    for (const panel of panels) panel.addEventListener(type, finishPrinting, { capture: true });

  const [first] = hosts;
  const demo = createDemo({
    label: "hosts",
    host: section,
    script(actions, loaded) {
      pointer ??= createPointer(loaded, site);
      return playSession(actions, { picker, pointer, goTo });
    },
    finish() {
      picker.reset();
      if (first) goTo(first.id);
    },
    onStatus(status) {
      if (status !== "done") return;
      picker.cancel();
      pointer?.hide();
    },
  });

  withMotion("the hosts section", (loaded) => {
    tools = loaded;
    const settle = marker.enliven(loaded);
    const disable = demo.enable(loaded);
    return () => {
      disable();
      finishPrinting();
      settle();
      tools = undefined;
    };
  });
}
