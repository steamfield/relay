/** Prints the large system in once, and lights what a part connects to while the reader points. */
import { mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { withMotion } from "../../motion/tools";
import { followPointing } from "./pointing";
import { print } from "./print";

/** The layout on screen. Relay publishes a wide and a compact one and hides the other. */
function visibleDrawing(host: HTMLElement): SVGSVGElement {
  const drawings = [...host.querySelectorAll<SVGSVGElement>(".relay-map > svg")];
  const visible = drawings.find((svg) => svg.getClientRects().length > 0);
  if (!visible) throw new Error("The large system has no drawing on screen to print.");
  return visible;
}

/**
 * Starts the section, once its markup is on the page.
 * @throws {Error} When the section has no diagram in it.
 */
export function startScale(): void {
  const host = document.querySelector<HTMLElement>("[data-scale-diagram]");
  if (!host) throw new Error("The large systems section has no diagram.");
  const show = () => {
    host.dataset.pressed = "";
  };
  if (!mountDiagram(host, "the large system")) {
    show();
    return;
  }
  followPointing(host);

  const demo = createDemo({
    label: "large system",
    host,
    async script(actions, tools) {
      const printed = print(actions, tools, visibleDrawing(host));
      show();
      await printed;
    },
    finish: show,
    // The reader can take over before the drawing has started to print.
    onStatus: (status) => {
      if (status === "done") show();
    },
  });
  withMotion("the large system", demo.enable, show);
}
