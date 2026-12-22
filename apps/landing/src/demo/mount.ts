/** Turns a published diagram on, and holds its tallest view's height so nothing below it moves. */
import { type Explorer, mountExplorer } from "relay-diagrams/explorer";
import { MAP_HEIGHT, sizeMoments, tallest } from "../diagrams/heights";
import type { StepTimes } from "../diagrams/times";
import { RESIZE_SETTLES_AFTER, watchWidth } from "../dom/width";

export type MountedDiagram = { explorer: Explorer; times: StepTimes };

type Heights = { diagram: number; maps: number[] };

const figuresOf = (root: Element) => [...root.querySelectorAll<HTMLElement>(":scope > figure")];

function holdMaps(root: Element, maps: readonly number[]): void {
  figuresOf(root).forEach((figure, index) => {
    if (maps[index]) figure.style.setProperty(MAP_HEIGHT, `${maps[index]}px`);
    else figure.style.removeProperty(MAP_HEIGHT);
  });
}

/** Goes through every view and step of an unused copy, and returns the tallest each gets. */
function measureViews(copy: HTMLElement, times: StepTimes): Heights {
  const heights: Heights = { diagram: 0, maps: [] };
  for (const [path, steps] of Object.entries(times)) {
    const mounted = mountExplorer(copy, { path });
    if (!mounted.ok) return heights;
    const player = mounted.value.player();
    const open = figuresOf(copy).findIndex((figure) => !figure.hasAttribute("data-relay-away"));
    const map = figuresOf(copy)[open]?.querySelector<HTMLElement>(".relay-map");
    const moments = sizeMoments(steps);
    const seek = (time: number) => player?.seek(time);
    // The drawing first: once its tallest is held, the notes under it add to that.
    heights.maps[open] = tallest(map, moments, seek);
    holdMaps(copy, heights.maps);
    heights.diagram = Math.max(heights.diagram, tallest(copy, moments, seek));
    mounted.value.destroy();
  }
  return heights;
}

/** Holds the tallest height at the current width, and again whenever the width changes. */
function reserve(host: HTMLElement, root: HTMLElement, unused: Node, times: StepTimes): void {
  const hold = () => {
    // Measured on a copy, so the reader's own view and place in the story stay as they are.
    const copy = unused.cloneNode(true) as HTMLElement;
    copy.classList.add("invisible", "absolute", "inset-x-0", "top-0");
    host.append(copy);
    const { diagram, maps } = measureViews(copy, times);
    copy.remove();
    holdMaps(root, maps);
    host.style.minHeight = `${diagram}px`;
  };
  hold();
  watchWidth(host, hold, RESIZE_SETTLES_AFTER);
}

/**
 * Mounts the diagram inside `host`. When Relay refuses the figure, the static drawing stays and
 * this returns null.
 *
 * @param label Names the section in the logged error.
 */
export function mountDiagram(host: HTMLElement, label: string): MountedDiagram | null {
  const root = host.querySelector<HTMLElement>("[data-relay-root]");
  if (!root) throw new Error(`The host for ${label} has no Relay figure inside it.`);
  const times: StepTimes = JSON.parse(host.dataset.times ?? "{}");
  const unused = root.cloneNode(true);
  const mounted = mountExplorer(root);
  if (!mounted.ok) {
    host.dataset.static = "";
    console.error(`The diagram in ${label} stayed static.`, mounted.diagnostics);
    return null;
  }
  reserve(host, root, unused, times);
  return { explorer: mounted.value, times };
}
