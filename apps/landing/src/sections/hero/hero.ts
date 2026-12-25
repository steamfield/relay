/**
 * Plays the checkout's story once, going inside Payments and back. The drawing is in the page's HTML and
 * shows with the first paint, so a slow connection only delays the story.
 */
import { mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { storyActions } from "../../demo/story";
import { visit } from "../../demo/visit";
import { find } from "../../dom/find";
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
  const mounted = await mountDiagram(host, "the hero");
  if (!mounted) return;
  const { explorer } = mounted;

  const demo = createDemo({
    label: "hero",
    host,
    async script(actions, tools) {
      const story = storyActions(actions, mounted, tools);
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

  withMotion("the hero", (tools) => {
    const disable = demo.enable(tools);
    host.addEventListener("click", replayAll, { capture: true });
    return () => {
      host.removeEventListener("click", replayAll, { capture: true });
      disable();
    };
  });
}
