/**
 * Switches between the places one file can be shown, going through them once by itself, and turns on
 * the two live diagrams.
 */
import { createTabs } from "@steamfield/ui/tabs";
import { type MountedDiagram, mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { find } from "../../dom/find";
import { createMarker } from "../../motion/marker";
import { type MotionTools, withMotion } from "../../motion/tools";
import { hosts } from "./hosts-list";
import { startPaletteSwitch } from "./palette-switch";
import { printPanel } from "./print";

/** Seconds to look at each place before the next one shows. */
const LOOK = 1.8;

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
  startPaletteSwitch(find(section, "[data-docs-site]"));
  const tabOf = (id: string) => find(section, `[data-value="${id}"]`);
  let tools: MotionTools | undefined;
  let printing: gsap.core.Timeline | undefined;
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

  const [first, ...others] = hosts.map(({ id }) => id);
  const demo = createDemo({
    label: "hosts",
    host: section,
    async script({ wait }) {
      for (const id of [...others, first]) {
        await wait(LOOK);
        if (id) goTo(id);
      }
    },
    finish: () => first && goTo(first),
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
