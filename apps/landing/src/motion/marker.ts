/** Slides one highlight between the buttons of a list, or places it at once when nothing should move. */
import type { MotionTools } from "./tools";

export type Marker = {
  moveTo: (button: HTMLElement | undefined) => void;
  /** Lets the marker slide from here on, until the returned function is called. */
  enliven: (tools: MotionTools) => () => void;
};

/** Takes over the highlight, which stays hidden until it is moved to a button. */
export function createMarker(marker: HTMLElement): Marker {
  let tools: MotionTools | undefined;
  let current: HTMLElement | undefined;

  function place(button: HTMLElement) {
    marker.style.width = `${button.offsetWidth}px`;
    marker.style.height = `${button.offsetHeight}px`;
    // GSAP folds the CSS `translate` property into its own transform, so a second move would add up.
    marker.style.left = `${button.offsetLeft}px`;
    marker.style.top = `${button.offsetTop}px`;
    marker.classList.remove("invisible");
  }

  function moveTo(button: HTMLElement | undefined) {
    const from = marker.classList.contains("invisible") ? undefined : tools?.Flip.getState(marker);
    current = button;
    marker.classList.toggle("invisible", !button);
    if (!button) return;
    place(button);
    if (from) tools?.Flip.from(from, { duration: 0.55, ease: "power4.out" });
  }

  new ResizeObserver(() => current && place(current)).observe(marker.offsetParent ?? marker);
  return {
    moveTo,
    enliven(loaded) {
      tools = loaded;
      return () => {
        tools = undefined;
      };
    },
  };
}
