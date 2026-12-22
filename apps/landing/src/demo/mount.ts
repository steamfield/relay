/** Turns a published diagram on, and holds its tallest view's height so nothing below it moves. */
import { type Explorer, mountExplorer } from "relay-diagrams/explorer";
import type { StepTimes } from "./times";

const MAP_HEIGHT = "--tallest-map";

/** Goes through every view and step, and returns the tallest the diagram gets at this width. */
function measure(root: HTMLElement, times: StepTimes): number {
  let height = 0;
  for (const [path, steps] of Object.entries(times)) {
    const mounted = mountExplorer(root, { path });
    if (!mounted.ok) return height;
    const player = mounted.value.player();
    const figure = root.querySelector<HTMLElement>(":scope > figure:not([data-relay-away])");
    const drawing = figure?.querySelector<HTMLElement>(".relay-map");
    // A step can be taller as it starts than once its messages have arrived.
    const moments = steps.flatMap(({ start, settleAt }) => [start + 1, settleAt]);
    const tallest = (element?: HTMLElement | null) =>
      Math.max(
        0,
        ...moments.map((time) => {
          player?.seek(time);
          return element?.offsetHeight ?? 0;
        }),
      );
    // The drawing first: once its tallest is held, the notes under it add to that.
    figure?.style.setProperty(MAP_HEIGHT, `${tallest(drawing)}px`);
    height = Math.max(height, tallest(root));
    mounted.value.destroy();
  }
  return height;
}

/** Holds the tallest height until the width changes, when the host's own minimum takes over. */
function reserve(host: HTMLElement, root: HTMLElement, height: number): void {
  const width = host.clientWidth;
  host.style.minHeight = `${height}px`;
  const observer = new ResizeObserver(() => {
    if (host.clientWidth === width) return;
    observer.disconnect();
    host.style.minHeight = "";
    for (const figure of root.querySelectorAll<HTMLElement>(":scope > figure"))
      figure.style.removeProperty(MAP_HEIGHT);
  });
  observer.observe(host);
}

/**
 * Mounts the diagram inside `host`. When Relay refuses the figure, the static drawing stays and
 * this returns null.
 */
export function mountDiagram(host: HTMLElement): { explorer: Explorer; times: StepTimes } | null {
  const root = host.querySelector<HTMLElement>("[data-relay-root]");
  if (!root) throw new Error("A diagram host has no Relay figure inside it.");
  const times: StepTimes = JSON.parse(host.dataset.times ?? "{}");
  const height = measure(root, times);
  const mounted = mountExplorer(root);
  if (!mounted.ok) {
    host.dataset.static = "";
    console.error("A diagram stayed static.", mounted.diagnostics);
    return null;
  }
  reserve(host, root, height);
  return { explorer: mounted.value, times };
}
