/**
 * Switches between the places one file can be shown, going through them once by itself after a change of
 * colors, and turns on the two live diagrams.
 */
import { createTabs } from "@steamfield/ui/tabs";
import { type MountedDiagram, mountDiagram } from "../../demo/mount";
import { createPointer, type Pointer } from "../../demo/pointer";
import { createDemo } from "../../demo/run";
import { find } from "../../dom/find";
import { createMarker } from "../../motion/marker";
import { type MotionTools, withMotion } from "../../motion/tools";
import { hosts } from "./hosts-list";
import { paletteButton, sitePalette, startPalettes } from "./palettes";
import { printPanel } from "./print";
import { playSession } from "./session";

/** Mounts the live diagrams. Returns the function that pauses whatever the reader left playing. */
function mountLive(section: HTMLElement): () => void {
  const live: MountedDiagram[] = [];
  for (const host of section.querySelectorAll<HTMLElement>("[data-diagram]"))
    mountDiagram(host, `the ${host.dataset.live} choice`).then((mounted) => {
      if (mounted) live.push(mounted);
    });
  return () => {
    for (const { explorer } of live) explorer.player()?.pause();
  };
}

/**
 * Starts the section. Without motion a choice shows at once.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export function startHosts(): void {
  const section = find(document, "[data-hosts]");
  const panels = [...section.querySelectorAll<HTMLElement>("[data-host]")];
  const marker = createMarker(find(section, "[data-marker]"));
  const pauseAll = mountLive(section);
  const site = find(section, "[data-docs-site]");
  startPalettes(site);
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
    pauseAll();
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
      return playSession(actions, { site, pointer, goTo });
    },
    finish() {
      paletteButton(site, sitePalette.id).pick();
      if (first) goTo(first.id);
    },
    onStatus: (status) => status === "done" && pointer?.hide(),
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
