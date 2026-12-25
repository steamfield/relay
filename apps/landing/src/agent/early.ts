/** What the demo needs before React arrives, or when it doesn't. */
import { watchReaderInput } from "../demo/reader-input";
import { find } from "../dom/find";
import { watchWidth } from "../dom/width";

/**
 * Keeps the room of the published drawing, whose steps in words fold away when a player starts. With a wide
 * font or on a narrow phone they can be taller than the room in `agent.css`. Another width needs its own.
 */
function holdRoom(drawing: HTMLElement): void {
  drawing.style.minHeight = `${drawing.getBoundingClientRect().height}px`;
  watchWidth(drawing, () => drawing.style.removeProperty("min-height"));
}

/**
 * Notes on `host` that the reader has used the demo, so the session doesn't start over their drawing. When
 * the session's code doesn't arrive, logs that once and leaves the finished session as it is.
 *
 * @throws {Error} When `host` has no published drawing in it.
 */
export function watchEarly(host: HTMLElement): void {
  holdRoom(find(host, ".agent-drawing"));
  watchReaderInput(host, () => {
    host.dataset.taken = "";
  });
  host.addEventListener("astro:hydration-error", (event) => {
    // Astro logs its own message otherwise, which doesn't say what the reader is left with.
    event.preventDefault();
    const { error } = (event as CustomEvent<{ error: unknown }>).detail;
    console.error("The agent's session can't be played, so it stays finished.", error);
  });
}
