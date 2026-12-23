/**
 * Lights the part the reader points at, taps, or focuses the control of. A view change clears it,
 * and the pointer has to move again before anything in the new view lights.
 */
import { find } from "../../dom/find";
import { clearLinks, lightLinks, readLinkEnds } from "./links";

/** Relay lays this button over each part that opens. */
const CONTROL = ".relay-enter";

/** Relay's moving copy of both views, there only while one opens or closes. */
const CAMERA = ".relay-camera";

function contains(box: DOMRect, x: number, y: number): boolean {
  return x > box.left && x < box.right && y > box.top && y < box.bottom;
}

/** The part a control covers, which is the one under its center. */
function partUnder(control: Element): Element | undefined {
  const { left, top, width, height } = control.getBoundingClientRect();
  const parts = control.closest(".relay-map")?.querySelectorAll("[data-node]") ?? [];
  return [...parts].find((part) => {
    const face = part.querySelector(".face");
    return face && contains(face.getBoundingClientRect(), left + width / 2, top + height / 2);
  });
}

function partAt(target: EventTarget | null): Element | undefined {
  if (!(target instanceof Element)) return undefined;
  const control = target.closest(CONTROL);
  return control ? partUnder(control) : (target.closest("[data-node]") ?? undefined);
}

/**
 * Follows the reader's pointer and focus over the diagram in `host`, for the life of the page.
 * @throws {Error} When the diagram has no data to read its links from.
 */
export function followPointing(host: HTMLElement): void {
  const ends = readLinkEnds(find(host, "[data-relay-index]").textContent ?? "");
  let pointed: Element | undefined;
  let focused: Element | undefined;
  let shown: Element | undefined;

  function show() {
    const part = pointed ?? focused;
    if (part === shown) return;
    shown = part;
    const figure = part?.closest("figure");
    const id = part?.getAttribute("data-node");
    if (figure && id) lightLinks(figure, id, ends);
    else clearLinks(host);
  }
  function point(part: Element | undefined) {
    pointed = part;
    show();
  }
  function clear() {
    pointed = undefined;
    focused = undefined;
    show();
  }

  host.addEventListener("pointermove", ({ target, pointerType }) => {
    // A finger that moves is scrolling. Its tap arrives as a click.
    if (pointerType === "touch" || host.querySelector(CAMERA)) return;
    point(partAt(target));
  });
  host.addEventListener("pointerout", () => point(undefined));
  host.addEventListener("focusin", ({ target }) => {
    if (!(target instanceof Element) || !target.matches(`${CONTROL}:focus-visible`)) return;
    focused = partUnder(target);
    show();
  });
  host.addEventListener("focusout", () => {
    focused = undefined;
    show();
  });
  // Before Relay hears the click, so the view that zooms away is copied without its highlight.
  document.addEventListener(
    "click",
    ({ target }) => {
      if (target instanceof Element && target.closest(CONTROL)) clear();
      else point(target instanceof Node && host.contains(target) ? partAt(target) : undefined);
    },
    { capture: true },
  );
  host.addEventListener("relay-view", clear);
}
