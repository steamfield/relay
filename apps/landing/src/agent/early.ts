/** What the demo needs before React arrives, or when it doesn't. */
import { watchReaderInput } from "../demo/reader-input";

/**
 * Notes on `host` that the reader has used the demo, so the session doesn't start over their drawing. When
 * the session's code doesn't arrive, logs that once and leaves the finished session as it is.
 */
export function watchEarly(host: HTMLElement): void {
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
