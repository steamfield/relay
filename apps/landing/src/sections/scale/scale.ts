/**
 * Loads the large system when the reader gets near it, prints it in once, and lights what a part
 * connects to while the reader points.
 */
import { mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { visibleDrawing } from "../../diagrams/drawing";
import { find } from "../../dom/find";
import { whenNear } from "../../dom/in-view";
import { press } from "../../motion/press";
import { withMotion } from "../../motion/tools";
import { followPointing } from "./pointing";

/** How long the whole drawing takes to print, in seconds. */
const PRINT_SECONDS = 1.2;

/**
 * Turns the diagram on once the reader is near it. Two of its views need code of their own to play,
 * which a visitor who never gets here doesn't load.
 *
 * @returns Whether it is on. When Relay refuses it, the drawing stays.
 */
async function mountWhenNear(host: HTMLElement): Promise<boolean> {
  host.dataset.waiting = "";
  await whenNear(host);
  delete host.dataset.waiting;
  if (!(await mountDiagram(host, "the large system"))) return false;
  followPointing(host);
  return true;
}

/**
 * Starts the section, once its markup is on the page.
 * @throws {Error} When the section has no diagram in it.
 */
export async function startScale(): Promise<void> {
  const host = find(document, "[data-scale-diagram]");
  const show = () => {
    host.dataset.pressed = "";
  };
  const mounting = mountWhenNear(host);

  const demo = createDemo({
    label: "large system",
    host,
    async script({ animate }, tools) {
      await mounting;
      // The reader took over, or the drawing stays as it is.
      if (demo.status() === "done") return;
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
  if (!(await mounting)) demo.stop();
}
