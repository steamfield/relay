/** Plays the failed charge: timeout, inside Payments, back to the same moment, paid. */
import { mountDiagram } from "../../demo/mount";
import { createDemo } from "../../demo/run";
import { storyActions } from "../../demo/story";
import { visit } from "../../demo/visit";
import { createMarker } from "../../motion/marker";
import { withMotion } from "../../motion/tools";
import { moments } from "./moments";

const PARENT = "checkout";
const INSIDE = "checkout.payments";
const LAST = moments.length - 1;

function requireElement<T extends Element>(scope: ParentNode, selector: string): T {
  const found = scope.querySelector<T>(selector);
  if (!found) throw new Error(`The tour has no ${selector}.`);
  return found;
}

export function startTour(): void {
  const section = requireElement<HTMLElement>(document, "[data-tour]");
  const host = requireElement<HTMLElement>(section, "[data-tour-diagram]");
  const replay = requireElement<HTMLButtonElement>(section, "[data-replay]");
  const buttons = [...section.querySelectorAll<HTMLButtonElement>("[data-moment]")];
  const mounted = mountDiagram(host, "the tour");
  if (!mounted) {
    for (const button of buttons) button.disabled = true;
    return;
  }
  const { explorer } = mounted;
  const marker = createMarker(requireElement(section, "[data-marker]"));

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
      await story.wait(0.7);
      await visit(story, tools, {
        host,
        from: PARENT,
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
