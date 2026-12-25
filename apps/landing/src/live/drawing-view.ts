/** The drawing beside the file: shows one, and moves from it to the next. */
import { enhance, type Instance } from "@steamfield/relay/bootstrap";
import { visibleDrawing } from "../diagrams/drawing";
import { press } from "../motion/press";
import type { MotionTools } from "../motion/tools";
import { glide, type Placement, placementOf } from "./glide";
import { reshape } from "./reshape";

type Player = NonNullable<ReturnType<Instance["current"]>["player"]>;

type Change = {
  /** Leave them out to swap at once. */
  tools?: MotionTools;
  /** Opens the story at its beginning. Otherwise it stays at the moment the last drawing was at. */
  fromStart?: boolean;
};

/** The drawing that was on screen, and where everything in it was. */
type Before = { svg: SVGSVGElement; placement: Placement };

/** Charts have no links. Their shapes move, or the new chart fades in when its shapes are others. */
function moveInto(tools: MotionTools, { svg: old, placement }: Before, svg: SVGSVGElement) {
  if (svg.querySelector("[data-route]")) return glide(tools, placement, svg);
  return (
    reshape(tools, old, svg) ??
    tools.gsap.timeline({ paused: true }).from(svg, { opacity: 0, duration: 0.35 })
  );
}

export type DrawingView = {
  /**
   * Puts a drawing in the view, unless it is there already.
   *
   * @returns The movement into it, paused at its start, when there is something to move.
   */
  show: (html: string, change?: Change) => gsap.core.Timeline | undefined;
  clear: () => void;
  /** The drawing's story, when it has one. */
  player: () => Player | undefined;
};

/**
 * Takes over the drawing the page was published with. A drawing Relay refuses to bring to life stays
 * static.
 *
 * @param published The drawing the view starts with.
 */
export function createDrawingView(host: HTMLElement, published: string): DrawingView {
  let shown: string | undefined = published;
  let mounted: Instance | undefined;
  let movement: gsap.core.Timeline | undefined;

  const player = () => mounted?.current().player;

  function start() {
    const result = enhance(host, {}, () => {});
    if (result.ok) {
      mounted = result.value;
      return;
    }
    mounted = undefined;
    console.error("A live diagram stayed static.", result.diagnostics);
  }

  function clear() {
    movement?.kill();
    movement = undefined;
    mounted?.destroy();
    mounted = undefined;
    shown = undefined;
    host.replaceChildren();
  }

  function replace(html: string, fromStart: boolean): Before | undefined {
    const svg = visibleDrawing(host);
    const old = svg && { svg, placement: placementOf(svg) };
    const before = player()?.snapshot();
    clear();
    host.innerHTML = html;
    shown = html;
    start();
    if (fromStart) player()?.seek(0);
    else if (before && !before.poster) player()?.seek(before.time);
    return old;
  }

  start();
  return {
    player,
    clear,
    show(html, { tools, fromStart = false } = {}) {
      if (html === shown) return undefined;
      const before = replace(html, fromStart);
      const svg = tools && visibleDrawing(host);
      if (!svg) return undefined;
      movement = before ? moveInto(tools, before, svg) : press(tools, svg);
      return movement;
    },
  };
}
