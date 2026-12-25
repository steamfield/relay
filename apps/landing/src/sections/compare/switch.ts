/**
 * Which example and which drawing of it are on show. The switches, the readable drawing and the listing
 * all follow. Only the flowchart moves between its drawings. The sequence's stylesheet swaps them.
 */
import { find } from "../../dom/find";
import { followSwitch, showExample } from "../../dom/follow-switch";
import type { Drawing, Morph } from "./morph";

export type DrawingSwitch = {
  /** Shows a drawing: with the movement when there is one, otherwise at once. */
  show: (drawing: Drawing, onSettled?: () => void) => void;
  shown: () => Drawing;
  /** Moves the parts from here on, or swaps the drawings at once when given nothing. */
  moveWith: (morph: Morph | undefined) => void;
};

/**
 * Connects the switches in `section`, which shows Relay's drawing until told otherwise. The section gets
 * `data-taken` when the reader uses either switch.
 *
 * @param onExample Called with the example on show, at once and after every change.
 */
export function createSwitch(
  section: HTMLElement,
  onExample: (example: string) => void,
): DrawingSwitch {
  const layers = [...section.querySelectorAll<HTMLElement>("[data-drawn-by]")];
  const control = find(section, '[data-switch="drawn-by"]');
  const choices = [...control.querySelectorAll<HTMLInputElement>("[data-choice]")];
  let example = "flowchart";
  let morph: Morph | undefined;
  let shown: Drawing = "relay";

  function show(drawing: Drawing, onSettled?: () => void) {
    shown = drawing;
    section.dataset.drawing = drawing;
    // Both drawings are visible during the movement, but only one is there to read.
    for (const layer of layers) layer.inert = layer.dataset.drawnBy !== drawing;
    for (const choice of choices) choice.checked = choice.value === drawing;
    if (morph && example === "flowchart") {
      morph.moveTo(drawing, onSettled);
      return;
    }
    morph?.jumpTo(drawing);
    onSettled?.();
  }

  for (const choice of choices)
    choice.addEventListener("change", () => show(choice.value === "mermaid" ? "mermaid" : "relay"));
  section.addEventListener("change", () => section.toggleAttribute("data-taken", true));
  control.classList.remove("invisible");
  followSwitch(section, "compare-example", (value) => {
    example = value;
    // The flowchart's parts would be left halfway, with nobody to see them arrive.
    morph?.jumpTo(shown);
    showExample(section, value);
    onExample(value);
  });

  return {
    show,
    shown: () => shown,
    moveWith(next) {
      morph = next;
    },
  };
}
