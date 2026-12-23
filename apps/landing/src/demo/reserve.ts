/**
 * Holds the room a diagram needs at its tallest, so nothing on the page moves while it plays, opens a
 * part, or is replaced by the next drawing. The heights are measured on unused copies, which leaves
 * the reader's own view and place in the story as they are.
 */
import { mountExplorer } from "relay-diagrams/explorer";
import { mount } from "relay-diagrams/player";
import type { StepTime, StepTimes } from "../diagrams/times";
import { RESIZE_SETTLES_AFTER, watchWidth } from "../dom/width";

/** The tallest a map gets over its own story. */
const MAP_HEIGHT = "--tallest-map";

/** The tallest map among the views that open in one place, so the controls under them stay put. */
const VIEW_HEIGHT = "--tallest-view";

/** A diagram without its script, and the steps of its story, if it has one. */
export type StoryDrawing = { html: string; steps: readonly StepTime[] };

type Seek = (time: number) => void;
type ViewHeights = { diagram: number; maps: number[] };
type DrawingHeights = { map: number; whole: number };

const px = (height: number) => `${height}px`;

/**
 * The tallest an element gets over a story, or its height now when there is none. A step can be taller
 * as it starts than once its messages have arrived. A sequence waits on its whole drawing, which on a
 * phone is taller than any step.
 */
function tallest(element: HTMLElement | null, steps: readonly StepTime[], seek: Seek): number {
  const height = () => element?.offsetHeight ?? 0;
  if (steps.length === 0) return height();
  const moments = steps.flatMap(({ start, settleAt }) => [start + 1, settleAt]);
  return Math.max(
    height(),
    ...moments.map((time) => {
      seek(time);
      return height();
    }),
  );
}

/** Lays a copy out at the host's width, out of sight, for as long as `measure` runs. */
function measuredOn<T>(host: HTMLElement, copy: HTMLElement, measure: () => T): T {
  copy.classList.add("invisible", "absolute", "inset-x-0", "top-0");
  host.append(copy);
  const heights = measure();
  copy.remove();
  return heights;
}

/** Holds the room now, and again whenever the width changes. */
function holdAtEveryWidth(host: HTMLElement, hold: () => void): void {
  hold();
  watchWidth(host, hold, RESIZE_SETTLES_AFTER);
}

const figuresOf = (root: Element) => [...root.querySelectorAll<HTMLElement>(":scope > figure")];

function holdOwnMaps(root: HTMLElement, maps: readonly number[]): void {
  figuresOf(root).forEach((figure, index) => {
    if (maps[index]) figure.style.setProperty(MAP_HEIGHT, px(maps[index]));
    else figure.style.removeProperty(MAP_HEIGHT);
  });
}

function holdMaps(root: HTMLElement, maps: readonly number[]): void {
  root.style.setProperty(VIEW_HEIGHT, px(Math.max(0, ...maps)));
  holdOwnMaps(root, maps);
}

/** Opens every view of a copy in turn, with a way to measure over that view's story. */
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
    look(open, (element) => tallest(element, steps, (time) => player?.seek(time)));
    mounted.value.destroy();
  }
}

/** Returns the tallest every map gets, in the order of the figures. */
function measureMaps(copy: HTMLElement, times: StepTimes): number[] {
  const maps: number[] = [];
  throughViews(copy, times, (figure, tallestOf) => {
    const map = figuresOf(copy)[figure]?.querySelector<HTMLElement>(".relay-map") ?? null;
    maps[figure] = tallestOf(map);
  });
  return maps;
}

/** Returns the tallest every map gets, and the tallest the whole diagram gets around them. */
function measureViews(copy: HTMLElement, times: StepTimes): ViewHeights {
  const heights: ViewHeights = { diagram: 0, maps: measureMaps(copy, times) };
  // The maps first: once their tallest is held, the notes under them add to that.
  holdMaps(copy, heights.maps);
  throughViews(copy, times, (_, tallestOf) => {
    heights.diagram = Math.max(heights.diagram, tallestOf(copy));
  });
  return heights;
}

/** A mounted diagram, and a copy of its root from before it was mounted. */
type Mounted = { root: HTMLElement; unused: Node; times: StepTimes };

/** Holds the room for every view of the diagram mounted on `root`. */
export function reserveViews(host: HTMLElement, { root, unused, times }: Mounted): void {
  holdAtEveryWidth(host, () => {
    const copy = unused.cloneNode(true) as HTMLElement;
    const { diagram, maps } = measuredOn(host, copy, () => measureViews(copy, times));
    holdMaps(root, maps);
    host.style.minHeight = px(diagram);
  });
}

/**
 * Holds each story's room in its own view, for a diagram whose views are as tall as they are, so the
 * controls stay put while a story plays.
 */
export function reserveStories(host: HTMLElement, { root, unused, times }: Mounted): void {
  const stories = Object.fromEntries(Object.entries(times).filter(([, steps]) => steps.length > 0));
  if (Object.keys(stories).length === 0) return;
  holdAtEveryWidth(host, () => {
    const copy = unused.cloneNode(true) as HTMLElement;
    holdOwnMaps(
      root,
      measuredOn(host, copy, () => measureMaps(copy, stories)),
    );
  });
}

/** Goes through a drawing's story in a copy. One without a story is measured as it is. */
function measureDrawing(copy: HTMLElement, { html, steps }: StoryDrawing): DrawingHeights {
  copy.innerHTML = html;
  // The host still holds the height for its last width, which the copy would inherit.
  copy.style.setProperty(MAP_HEIGHT, "0px");
  const figure = copy.querySelector<HTMLElement>("figure");
  const mounted = figure && steps.length > 0 ? mount(figure) : undefined;
  if (!mounted?.ok) return { map: 0, whole: copy.offsetHeight };
  const { seek, destroy } = mounted.value;
  // The map first: once its tallest is held, the captions under it add to that.
  const map = tallest(copy.querySelector<HTMLElement>(".relay-map"), steps, seek);
  copy.style.setProperty(MAP_HEIGHT, px(map));
  const whole = tallest(copy, steps, seek);
  destroy();
  return { map, whole };
}

/** Holds the room for whichever of the drawings `host` shows. */
export function reserveDrawings(host: HTMLElement, drawings: readonly StoryDrawing[]): void {
  holdAtEveryWidth(host, () => {
    const heights = drawings.map((drawing) => {
      const copy = document.createElement("div");
      return measuredOn(host, copy, () => measureDrawing(copy, drawing));
    });
    host.style.setProperty(MAP_HEIGHT, px(Math.max(...heights.map(({ map }) => map))));
    host.style.minHeight = px(Math.max(...heights.map(({ whole }) => whole)));
  });
}
