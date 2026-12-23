/** Prints the checkout diagram in, then plays its story once, going inside Payments and back. */
import { mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { storyActions } from "../../demo/story";
import { visit } from "../../demo/visit";
import { visibleDrawing } from "../../diagrams/drawing";
import { find } from "../../dom/find";
import { press } from "../../motion/press";
import { withMotion } from "../../motion/tools";

const PARENT = "checkout";

/** Relay's buttons that play a finished story again. */
const REPLAY = ".relay-play, .relay-restart";

/**
 * Starts the first screen. A diagram Relay refuses stays a drawing.
 * @throws {Error} When the hero or its diagram is missing.
 */
export async function startHero(): Promise<void> {
  const host = find(document, "[data-hero]");
  const show = () => {
    host.dataset.pressed = "";
  };
  const mounted = await mountDiagram(host, "the hero");
  if (!mounted) {
    show();
    return;
  }
  const { explorer } = mounted;
  let printing: gsap.core.Timeline | undefined;

  const demo = createDemo({
    label: "hero",
    host,
    async script(actions, tools) {
      const story = storyActions(actions, mounted, tools);
      await story.wait(printing ? printing.duration() - printing.time() + 0.2 : 0);
      story.open(PARENT);
      story.cueTo("order");
      await story.playThrough("timeout");
      await story.wait(0.5);
      await visit(story, tools, {
        host,
        from: PARENT,
        at: "timeout",
        into: "checkout.payments",
        first: "queued",
        last: "end",
      });
      await story.playThrough("end");
    },
    finish() {
      explorer.open(PARENT);
      explorer.player()?.select("paid");
    },
  });

  /** Relay's own Replay knows only the checkout's story. Here it plays the whole demonstration. */
  function replayAll(event: MouseEvent) {
    if (!(event.target instanceof Element) || !event.target.closest(REPLAY)) return;
    if (explorer.current() !== PARENT || !explorer.player()?.snapshot().complete) return;
    event.stopPropagation();
    demo.replay();
  }

  withMotion(
    "the hero",
    (tools) => {
      const drawing = visibleDrawing(host);
      // The drawing prints as the page opens. Only the story waits until enough of it is in view.
      if (drawing && demo.status() === "waiting") printing = press(tools, drawing).play();
      show();
      const disable = demo.enable(tools);
      host.addEventListener("click", replayAll, { capture: true });
      return () => {
        host.removeEventListener("click", replayAll, { capture: true });
        printing?.progress(1).kill();
        printing = undefined;
        disable();
      };
    },
    show,
  );
}
