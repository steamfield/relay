/** Holds the room the tallest drawing needs, so nothing on the page moves when the drawing changes. */
import { mount } from "relay-diagrams/player";
import type { Drawing } from "./compile";

/** Read by the drawing's own box, so its controls stay in place while a story plays. */
const MAP_HEIGHT = "--tallest-map";

/** How long a new width must hold before the drawings are measured again, in milliseconds. */
const RESIZE_SETTLES_AFTER = 150;

type Heights = { map: number; whole: number };

/** Goes through a drawing's story in an unused copy. A drawing without one is measured as it is. */
function measure(copy: HTMLElement, { html, moments }: Drawing): Heights {
  copy.innerHTML = html;
  const figure = copy.querySelector<HTMLElement>("figure");
  if (!figure || moments.length === 0) return { map: 0, whole: copy.offsetHeight };
  const mounted = mount(figure);
  if (!mounted.ok) return { map: 0, whole: copy.offsetHeight };
  const map = copy.querySelector<HTMLElement>(".relay-map");
  const tallest = (element: HTMLElement | null) =>
    Math.max(
      ...moments.map((time) => {
        mounted.value.seek(time);
        return element?.offsetHeight ?? 0;
      }),
    );
  // The drawing first: once its tallest is held, the captions under it add to that.
  const height = tallest(map);
  copy.style.setProperty(MAP_HEIGHT, `${height}px`);
  const whole = tallest(copy);
  mounted.value.destroy();
  return { map: height, whole };
}

/** Holds the tallest height at the current width, and again whenever the width changes. */
export function reserve(stage: HTMLElement, drawings: readonly Drawing[]): void {
  let width = 0;
  const hold = () => {
    if (stage.clientWidth === width) return;
    width = stage.clientWidth;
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
  let settling: ReturnType<typeof setTimeout> | undefined;
  new ResizeObserver(() => {
    clearTimeout(settling);
    settling = setTimeout(hold, RESIZE_SETTLES_AFTER);
  }).observe(stage);
}
