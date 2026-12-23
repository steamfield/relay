/** Prints the large system in once, and lights what a part connects to while the reader points. */
import { mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { visibleDrawing } from "../../diagrams/drawing";
import { find } from "../../dom/find";
import { press } from "../../motion/press";
import { withMotion } from "../../motion/tools";
import { followPointing } from "./pointing";

/** How long the whole drawing takes to print, in seconds. */
const PRINT_SECONDS = 1.2;

/**
 * Starts the section, once its markup is on the page.
 * @throws {Error} When the section has no diagram in it.
 */
export async function startScale(): Promise<void> {
  const host = find(document, "[data-scale-diagram]");
  const show = () => {
    host.dataset.pressed = "";
  };
  if (!(await mountDiagram(host, "the large system"))) {
    show();
    return;
  }
  followPointing(host);

  const demo = createDemo({
    label: "large system",
    host,
    async script({ animate }, tools) {
      const drawing = visibleDrawing(host);
      if (!drawing) throw new Error("The large system has no drawing on screen to print.");
      const { width, height } = drawing.getBoundingClientRect();
      const printing = press(tools, drawing, width > height ? "left" : "top");
      printing.timeScale(printing.duration() / PRINT_SECONDS);
      show();
      try {
        await animate(printing);
      } finally {
        // The entrance's inline opacity would win over the highlight's.
        printing.revert();
      }
    },
    finish: show,
    // The reader can take over before the drawing has started to print.
    onStatus: (status) => {
      if (status === "done") show();
    },
  });
  withMotion("the large system", demo.enable, show);
}
