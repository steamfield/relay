/** Which drawing is on show: the switch, the readable drawing and the listing all follow it. */
import type { Drawing, Morph } from "./morph";
import { requireIn } from "./parts";

export type DrawingSwitch = {
  /** Shows a drawing: with the movement when there is one, otherwise at once. */
  show: (drawing: Drawing, onSettled?: () => void) => void;
  shown: () => Drawing;
  /** Moves the parts from here on, or swaps the drawings at once when given nothing. */
  moveWith: (morph: Morph | undefined) => void;
};

/** Connects the switch in `section`, which shows Relay's drawing until told otherwise. */
export function createSwitch(section: HTMLElement): DrawingSwitch {
  const layers = [...section.querySelectorAll<HTMLElement>("[data-drawn-by]")];
  const choices = [...section.querySelectorAll<HTMLInputElement>("[data-choice]")];
  let morph: Morph | undefined;
  let shown: Drawing = "relay";

  function show(drawing: Drawing, onSettled?: () => void) {
    shown = drawing;
    section.dataset.drawing = drawing;
    // Both drawings are visible during the movement, but only one is there to read.
    for (const layer of layers) layer.inert = layer.dataset.drawnBy !== drawing;
    for (const choice of choices) choice.checked = choice.value === drawing;
    if (morph) morph.moveTo(drawing, onSettled);
    else onSettled?.();
  }

  for (const choice of choices)
    choice.addEventListener("change", () => show(choice.value === "mermaid" ? "mermaid" : "relay"));
  requireIn(section, "[data-switch]").classList.remove("invisible");

  return {
    show,
    shown: () => shown,
    moveWith(next) {
      morph = next;
    },
  };
}
