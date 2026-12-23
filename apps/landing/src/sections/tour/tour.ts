/** Plays the failed charge: timeout, inside Payments, back to the same moment, paid. */
import { mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { storyActions } from "../../demo/story";
import { visit } from "../../demo/visit";
import { find } from "../../dom/find";
import { bringIntoView } from "../../dom/in-view";
import { createMarker } from "../../motion/marker";
import { withMotion } from "../../motion/tools";
import { moments } from "./moments";

const PARENT = "checkout";
const INSIDE = "checkout.payments";
const LAST = moments.length - 1;

/**
 * Starts the section on its last moment. Without motion it stays there until the reader picks another.
 * @throws {Error} When the section or one of its pieces is missing.
 */
export async function startTour(): Promise<void> {
  const section = find(document, "[data-tour]");
  const host = find(section, "[data-tour-diagram]");
  const replay = find<HTMLButtonElement>(section, "[data-replay]");
  const buttons = [...section.querySelectorAll<HTMLButtonElement>("[data-moment]")];
  const mounted = await mountDiagram(host, "the tour");
  if (!mounted) {
    for (const button of buttons) button.disabled = true;
    return;
  }
  const { explorer } = mounted;
  const marker = createMarker(find(section, "[data-marker]"));

  function mark(index: number) {
    buttons.forEach((button, at) => {
      if (at === index) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    marker.moveTo(buttons[index]);
  }

  function goTo(index: number) {
    const moment = moments[index];
    if (!moment) return;
    explorer.open(moment.path);
    explorer.player()?.select(moment.step);
    mark(index);
  }

  const demo = createDemo({
    label: "tour",
    host,
    async script(actions, tools) {
      const story = storyActions(actions, mounted, tools);
      story.open(PARENT);
      story.cueTo("charge");
      mark(-1);
      await story.playThrough("timeout");
      mark(0);
      await story.wait(0.5);
      await visit(story, tools, {
        host,
        from: PARENT,
        at: "timeout",
        into: INSIDE,
        first: "queued",
        last: "queued",
        onOpen: () => mark(1),
        onReturn: () => mark(2),
      });
      await story.playThrough("retry");
      await story.wait(0.3);
      mark(3);
      await story.playThrough("end");
    },
    finish: () => goTo(LAST),
  });

  buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
      demo.stop();
      goTo(index);
      bringIntoView(host);
    });
  });
  replay.addEventListener("click", demo.replay);
  mark(LAST);

  withMotion("the tour", (tools) => {
    const settle = marker.enliven(tools);
    const disable = demo.enable(tools);
    replay.classList.remove("invisible");
    return () => {
      replay.classList.add("invisible");
      disable();
      settle();
    };
  });
}
