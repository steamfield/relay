/** The drawing beside the transcript. It replaces the published one and follows the session. */
import { reserveDrawings, type StoryDrawing } from "../demo/reserve";
import { find } from "../dom/find";
import { createDrawingView, type DrawingView } from "../live/drawing-view";
import { type MotionTools, withMotion } from "../motion/tools";

export type Stage = {
  /**
   * Shows one of the session's drawings, moving into it while motion is allowed.
   * @throws {Error} When the page was published without a drawing of that name.
   */
  show: (name: string) => void;
};

function publishedDrawings(box: ParentNode): Map<string, StoryDrawing> {
  const templates = box.querySelectorAll<HTMLTemplateElement>("[data-agent-drawing]");
  return new Map(
    [...templates].map(({ innerHTML, dataset }) => [
      dataset.agentDrawing ?? "",
      { html: innerHTML, steps: JSON.parse(dataset.steps ?? "[]") },
    ]),
  );
}

/**
 * Prepares the drawings in `box`.
 *
 * @param first The drawing the page was published with, which stays until another one is asked for.
 * @param keepPublished Leaves the published drawing in place for now, for a reader who is using it.
 * @throws {Error} When the published markup is incomplete.
 */
export function createStage(box: HTMLElement, first: string, keepPublished: boolean): Stage {
  const published = find(box, "[data-relay-block] > :is(figure, [data-relay-root])");
  const live = find(box, "[data-agent-live]");
  const drawings = publishedDrawings(box);
  let tools: MotionTools | undefined;
  let view: DrawingView | undefined;

  function drawing(name: string): string {
    const found = drawings.get(name);
    if (!found) throw new Error(`The agent's session has no drawing called "${name}".`);
    return found.html;
  }

  /** Puts the live copy where the published drawing was. */
  function takeOver(): DrawingView {
    const html = drawing(first);
    live.innerHTML = html;
    published.hidden = true;
    live.hidden = false;
    const opened = createDrawingView(live, html);
    reserveDrawings(live, [...drawings.values()]);
    return opened;
  }

  if (!keepPublished) view = takeOver();
  withMotion("the agent's session", (loaded) => {
    tools = loaded;
    return () => {
      tools = undefined;
    };
  });
  return {
    show(name) {
      if (!view && name === first) return;
      view ??= takeOver();
      view.show(drawing(name), { tools })?.play();
    },
  };
}
