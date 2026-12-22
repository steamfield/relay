/** The drawing beside the file: shows one, and moves from it to the next. */
import { enhance, type Instance } from "relay-diagrams/bootstrap";
import { press } from "../../motion/press";
import type { MotionTools } from "../../motion/tools";
import { glide, type Placement, placementOf } from "./glide";

type Player = NonNullable<ReturnType<Instance["current"]>["player"]>;

type Change = {
  /** Leave them out to swap at once. */
  tools?: MotionTools;
  /** Opens the story at its beginning. Otherwise it stays at the moment the last drawing was at. */
  fromStart?: boolean;
};

export type Stage = {
  /**
   * Puts a drawing on the stage, unless it is there already.
   *
   * @returns The movement into it, paused at its start, when there is something to move.
   */
  show: (html: string, change?: Change) => gsap.core.Timeline | undefined;
  clear: () => void;
  /** The drawing's story, when it has one. */
  player: () => Player | undefined;
};

/** Only one of a drawing's two layouts shows at a time. */
function visibleDrawing(host: HTMLElement): SVGSVGElement | undefined {
  return [...host.querySelectorAll<SVGSVGElement>(".relay-map > svg")].find(
    (svg) => svg.getClientRects().length > 0,
  );
}

/**
 * Takes over the drawing the page was published with. A drawing Relay refuses to bring to life stays
 * static.
 *
 * @param published The drawing the stage starts with.
 */
export function createStage(host: HTMLElement, published: string): Stage {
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
    console.error("The diagram in the writing section stayed static.", result.diagnostics);
  }

  function clear() {
    movement?.kill();
    movement = undefined;
    mounted?.destroy();
    mounted = undefined;
    shown = undefined;
    host.replaceChildren();
  }

  function replace(html: string, fromStart: boolean): Placement | undefined {
    const old = visibleDrawing(host);
    const placement = old && placementOf(old);
    const before = player()?.snapshot();
    clear();
    host.innerHTML = html;
    shown = html;
    start();
    if (fromStart) player()?.seek(0);
    else if (before && !before.poster) player()?.seek(before.time);
    return placement;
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
      movement = before ? glide(tools, before, svg) : press(tools, svg);
      return movement;
    },
  };
}
