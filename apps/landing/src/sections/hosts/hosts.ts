/** Switches between the places one file can be shown, and turns on the two live diagrams. */
import { createTabs } from "@steamfield/ui/tabs";
import { mountDiagram } from "../../demo/mount";
import { find } from "../../dom/find";
import { createMarker } from "../../motion/marker";
import { type MotionTools, withMotion } from "../../motion/tools";
import { printPanel } from "./print";

/** Mounts the live diagrams. Returns the function that pauses whatever the reader left playing. */
function mountLive(section: HTMLElement): () => void {
  const live = [...section.querySelectorAll<HTMLElement>("[data-diagram]")].flatMap(
    (host) => mountDiagram(host, `the ${host.dataset.live} choice`) ?? [],
  );
  return () => {
    for (const { explorer } of live) explorer.player()?.pause();
  };
}

/** Starts the section. Without motion a choice shows at once. */
export function startHosts(): void {
  const section = find(document, "[data-hosts]");
  const panels = [...section.querySelectorAll<HTMLElement>("[data-host]")];
  const marker = createMarker(find(section, "[data-marker]"));
  const pauseAll = mountLive(section);
  let tools: MotionTools | undefined;
  let printing: gsap.core.Timeline | undefined;

  function finishPrinting() {
    printing?.progress(1).kill();
    printing = undefined;
  }

  function choose(id: string) {
    finishPrinting();
    pauseAll();
    for (const panel of panels) panel.toggleAttribute("data-chosen", panel.dataset.host === id);
    marker.moveTo(find(section, `[data-value="${id}"]`));
    const chosen = find(section, "[data-chosen]");
    if (tools) printing = printPanel(tools, chosen);
  }

  createTabs(section, { onValueChange: choose });
  marker.moveTo(find(section, '[role="tab"][aria-selected="true"]'));
  // A reader who starts using a drawing gets all of it at once.
  for (const type of ["pointerdown", "keydown"])
    for (const panel of panels) panel.addEventListener(type, finishPrinting, { capture: true });

  withMotion("the hosts section", (loaded) => {
    tools = loaded;
    const settle = marker.enliven(loaded);
    return () => {
      finishPrinting();
      settle();
      tools = undefined;
    };
  });
}
