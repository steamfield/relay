/** Holds the room the tallest drawing needs, so nothing on the page moves when the drawing changes. */
import { mount } from "relay-diagrams/player";
import { MAP_HEIGHT, sizeMoments, tallest } from "../../diagrams/heights";
import { RESIZE_SETTLES_AFTER, watchWidth } from "../../dom/width";
import type { Drawing } from "./compile";

type Heights = { map: number; whole: number };

/** Goes through a drawing's story in an unused copy. A drawing without one is measured as it is. */
function measure(copy: HTMLElement, { html, steps }: Drawing): Heights {
  copy.innerHTML = html;
  // The stage still holds the height for its last width, which the copy would inherit.
  copy.style.setProperty(MAP_HEIGHT, "0px");
  const figure = copy.querySelector<HTMLElement>("figure");
  if (!figure || steps.length === 0) return { map: 0, whole: copy.offsetHeight };
  const mounted = mount(figure);
  if (!mounted.ok) return { map: 0, whole: copy.offsetHeight };
  const map = copy.querySelector<HTMLElement>(".relay-map");
  const moments = sizeMoments(steps);
  // The drawing first: once its tallest is held, the captions under it add to that.
  const height = tallest(map, moments, mounted.value.seek);
  copy.style.setProperty(MAP_HEIGHT, `${height}px`);
  const whole = tallest(copy, moments, mounted.value.seek);
  mounted.value.destroy();
  return { map: height, whole };
}

/** Holds the tallest height at the current width, and again whenever the width changes. */
export function reserve(stage: HTMLElement, drawings: readonly Drawing[]): void {
  const hold = () => {
    const heights = drawings.map((drawing) => {
      const copy = document.createElement("div");
      copy.className = "invisible absolute inset-x-0 top-0";
      stage.append(copy);
      const measured = measure(copy, drawing);
      copy.remove();
      return measured;
    });
    stage.style.setProperty(MAP_HEIGHT, `${Math.max(...heights.map(({ map }) => map))}px`);
    stage.style.minHeight = `${Math.max(...heights.map(({ whole }) => whole))}px`;
  };
  hold();
  watchWidth(stage, hold, RESIZE_SETTLES_AFTER);
}
