/** Connects a `Switch` to what it changes. */
import { find } from "./find";

/**
 * Shows the switch and calls `onChoice` with the chosen value, now and after every change. The first
 * value can be one the browser brought back from the reader's last visit.
 *
 * @param name The switch's `name`.
 * @throws {Error} When there is no such switch in `scope`.
 */
export function followSwitch(
  scope: ParentNode,
  name: string,
  onChoice: (value: string) => void,
): void {
  const control = find(scope, `[data-switch="${name}"]`);
  for (const choice of control.querySelectorAll<HTMLInputElement>("[data-choice]")) {
    choice.addEventListener("change", () => onChoice(choice.value));
    if (choice.checked) onChoice(choice.value);
  }
  control.classList.remove("invisible");
}

/** Shows the one element with `data-example` that has this value. The others keep their room. */
export function showExample(scope: ParentNode, value: string): void {
  for (const example of scope.querySelectorAll<HTMLElement>("[data-example]"))
    example.toggleAttribute("data-chosen", example.dataset.example === value);
}
