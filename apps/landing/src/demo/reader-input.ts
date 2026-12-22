/**
 * Notices the reader's first press, click or key inside a demo, or the Tab that brings them into it.
 * Any of these ends its script.
 */

/** Marks the page's own demo controls. Pressing one is not taking over. */
const CONTROL = "[data-demo-control]";

/** `input` covers the time slider when assistive technology moves it. */
const TAKEOVER_EVENTS = ["pointerdown", "click", "keydown", "input"] as const;

/** Relay's own notice that the reader has started to drag along the story. */
const DRAG = "relay-seek";

/** A touch may be the start of a scroll, so only the click that follows a tap counts. */
function mayScroll(event: Event): boolean {
  return (
    event instanceof PointerEvent &&
    event.type === "pointerdown" &&
    (event.pointerType === "touch" || event.pointerType === "pen")
  );
}

/** Calls `onInput` for each real press or key, for the life of the page. */
export function watchReaderInput(host: HTMLElement, onInput: () => void): void {
  const input = (event: Event) => {
    if (!event.isTrusted || mayScroll(event)) return;
    if (event.target instanceof Element && event.target.closest(CONTROL)) return;
    onInput();
  };
  for (const type of TAKEOVER_EVENTS) host.addEventListener(type, input, { capture: true });
  // Tab goes down on the element it leaves and comes up on the one it reaches.
  host.addEventListener("keyup", (event) => {
    if (event.key === "Tab") input(event);
  });
  host.addEventListener(DRAG, onInput);
}
