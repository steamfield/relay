/** Turns a published diagram on, and holds its tallest view's height so nothing below it moves. */
import { type Explorer, mountExplorer } from "relay-diagrams/explorer";
import { MAP_HEIGHT, sizeMoments, tallest } from "../diagrams/heights";
import type { StepTimes } from "../diagrams/times";
import { RESIZE_SETTLES_AFTER, watchWidth } from "../dom/width";

export type MountedDiagram = { root: HTMLElement; explorer: Explorer; times: StepTimes };

type Heights = { diagram: number; maps: number[] };

/** The tallest drawing among the views that play, so their controls stay put when one opens. */
const VIEW_HEIGHT = "--tallest-view";

const figuresOf = (root: Element) => [...root.querySelectorAll<HTMLElement>(":scope > figure")];

function holdMaps(root: HTMLElement, maps: readonly number[]): void {
  root.style.setProperty(VIEW_HEIGHT, `${Math.max(0, ...maps)}px`);
  figuresOf(root).forEach((figure, index) => {
    if (maps[index]) figure.style.setProperty(MAP_HEIGHT, `${maps[index]}px`);
    else figure.style.removeProperty(MAP_HEIGHT);
  });
}

/** Opens every view of an unused copy in turn, with a way to measure over that view's story. */
function throughViews(
  copy: HTMLElement,
  times: StepTimes,
  look: (figure: number, tallestOf: (element: HTMLElement | null) => number) => void,
): void {
  for (const [path, steps] of Object.entries(times)) {
    const mounted = mountExplorer(copy, { path });
    if (!mounted.ok) return;
    const player = mounted.value.player();
    const open = figuresOf(copy).findIndex((figure) => !figure.hasAttribute("data-relay-away"));
    look(open, (element) =>
      tallest(element, sizeMoments(steps), (time: number) => player?.seek(time)),
    );
    mounted.value.destroy();
  }
}

/** Returns the tallest every drawing gets, and the tallest the whole diagram gets around them. */
function measureViews(copy: HTMLElement, times: StepTimes): Heights {
  const heights: Heights = { diagram: 0, maps: [] };
  throughViews(copy, times, (figure, tallestOf) => {
    const map = figuresOf(copy)[figure]?.querySelector<HTMLElement>(".relay-map") ?? null;
    heights.maps[figure] = tallestOf(map);
  });
  // The drawings first: once their tallest is held, the notes under them add to that.
  holdMaps(copy, heights.maps);
  throughViews(copy, times, (_, tallestOf) => {
    heights.diagram = Math.max(heights.diagram, tallestOf(copy));
  });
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
 * @throws {Error} When `host` has no published diagram in it.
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
  return { root, explorer: mounted.value, times };
}
