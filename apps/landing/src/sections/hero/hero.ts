/** Prints the checkout diagram in, then plays its story once, going inside Payments and back. */
import { mountDiagram } from "../../demo/mount";
import { createPointer } from "../../demo/pointer";
import { createDemo } from "../../demo/run";
import { visit } from "../../demo/visit";
import { press } from "../../motion/press";
import { withMotion } from "../../motion/tools";

export function startHero(): void {
  const host = document.querySelector<HTMLElement>("[data-hero]");
  if (!host) return;
  const show = () => {
    host.dataset.pressed = "";
  };
  const mounted = mountDiagram(host);
  if (!mounted) {
    show();
    return;
  }
  const { explorer, times } = mounted;

  withMotion(
    "the hero",
    (tools) => {
      const drawing = host.querySelector<SVGSVGElement>(".relay-map > svg");
      const printing = drawing ? press(tools, drawing) : tools.gsap.timeline();
      // The drawing prints as the page opens. Only the story waits until enough of it is in view.
      show();
      printing.play();
      const pointer = createPointer(tools, host);
      const demo = createDemo({
        label: "hero",
        host,
        explorer,
        times,
        tools,
        async script(actions) {
          const { wait, cueTo, playThrough } = actions;
          await wait(printing.duration() - printing.time() + 0.7);
          cueTo("order");
          await playThrough("timeout");
          await wait(1.3);
          await visit(actions, {
            host,
            pointer,
            from: "checkout",
            into: "checkout.payments",
            first: "queued",
            last: "end",
          });
          await playThrough("end");
        },
        finish() {
          explorer.open("checkout");
          explorer.player()?.select("paid");
        },
        onStatus(status) {
          if (status === "done") pointer.hide();
        },
      });
      return () => {
        printing.progress(1).kill();
        demo.destroy();
      };
    },
    show,
  );
}
