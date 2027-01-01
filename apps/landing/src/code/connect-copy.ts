/** Makes the Copy button over an example work. */
import { type Copied, offerCopy } from "../components/copy-text";
import { find } from "../dom/find";

/**
 * Connects and shows the Copy button in `example`.
 * @throws {Error} When there is none.
 */
export function connectCopy(example: HTMLElement, copied: Copied): void {
  const button = find<HTMLButtonElement>(example, "[data-copy]");
  offerCopy(button, copied);
  button.classList.remove("invisible");
}
