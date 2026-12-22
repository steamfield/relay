/** Plays the failed charge: timeout, inside Payments, back to the same moment, paid. */
import { mountDiagram } from "../../demo/mount";
import { createPointer, type Pointer } from "../../demo/pointer";
import { type Actions, createDemo, type Demo } from "../../demo/run";
import { visit } from "../../demo/visit";
import { type MotionTools, withMotion } from "../../motion/tools";
import { createMarker } from "./marker";
import { moments } from "./moments";

const PARENT = "checkout";
const INSIDE = "checkout.payments";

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
  const mounted = mountDiagram(host);
  if (!mounted) return;
  const { explorer, times } = mounted;
  const marker = createMarker(requireElement(section, "[data-marker]"));
  let demo: Demo | undefined;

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

  function script(pointer: Pointer) {
    return async (actions: Actions) => {
      const { open, cueTo, playThrough, wait } = actions;
      open(PARENT);
      cueTo("charge");
      mark(-1);
      await playThrough("timeout");
      mark(0);
      await wait(1.3);
      await visit(actions, {
        host,
        pointer,
        from: PARENT,
        into: INSIDE,
        first: "queued",
        last: "queued",
        onOpen: () => mark(1),
        onReturn: () => mark(2),
      });
      await playThrough("retry");
      await wait(0.6);
      mark(3);
      await playThrough("end");
    };
  }

  function play(tools: MotionTools) {
    const pointer = createPointer(tools, host);
    const settle = marker.enliven(tools);
    demo = createDemo({
      label: "tour",
      host,
      explorer,
      times,
      tools,
      script: script(pointer),
      finish: () => goTo(moments.length - 1),
      onStatus(status) {
        replay.classList.toggle("invisible", status !== "done");
        if (status === "done") pointer.hide();
      },
    });
    return () => {
      settle();
      demo?.destroy();
      demo = undefined;
      replay.classList.add("invisible");
    };
  }

  buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
      demo?.stop();
      goTo(index);
    });
  });
  replay.addEventListener("click", () => demo?.replay());
  mark(moments.length - 1);
  withMotion("the tour", play);
}
