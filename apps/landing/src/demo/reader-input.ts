/** Notices the reader's first press, click or key inside a demo, which ends its script. */

/** Marks the page's own demo controls. Pressing one is not taking over. */
const CONTROL = "[data-demo-control]";

const TAKEOVER_EVENTS = ["pointerdown", "click", "keydown"] as const;

/** A touch may be the start of a scroll, so only the click that follows a tap counts. */
function mayScroll(event: Event): boolean {
  return (
    event instanceof PointerEvent &&
    event.type === "pointerdown" &&
    (event.pointerType === "touch" || event.pointerType === "pen")
  );
}

/** Calls `onInput` for each real press or key. Returns the function that stops watching. */
export function watchReaderInput(host: HTMLElement, onInput: () => void): () => void {
  const watching = new AbortController();
  const input = (event: Event) => {
    if (!event.isTrusted || mayScroll(event)) return;
    if (event.target instanceof Element && event.target.closest(CONTROL)) return;
    onInput();
  };
  for (const type of TAKEOVER_EVENTS)
    host.addEventListener(type, input, { capture: true, signal: watching.signal });
  return () => watching.abort();
}
