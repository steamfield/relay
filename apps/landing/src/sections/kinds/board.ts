/** Keeps the tabs, the question, the file and its drawing on the same kind of diagram. */
import { encodeLink } from "@steamfield/relay/link";
import { reserveDrawings } from "../../demo/reserve";
import { find } from "../../dom/find";
import { createDrawingView } from "../../live/drawing-view";
import { createEditor, type Editor } from "../../live/editor";
import { compileLive } from "../../live/live-compile";
import { createProblemNote } from "../../live/problem-note";
import type { Marker } from "../../motion/marker";
import type { MotionTools } from "../../motion/tools";
import { site } from "../../site";
import { draftOf, editedDraft, fileOf, type Kind } from "./kinds";

/** The reader or the pointer asked for this drawing, so it prints faster than the page's entrances. */
const PRINT_SPEED = 1.7;

export type Board = {
  editor: Editor;
  tabOf: (kind: Kind) => HTMLElement;
  /** Turns to a kind as it was published. Returns its entrance, paused, when there is one to play. */
  open: (kind: Kind) => gsap.core.Timeline | undefined;
  /** Shows a kind with its edit made. Returns the movement into it, paused, when there is one. */
  edit: (kind: Kind) => gsap.core.Timeline | undefined;
  /** Drawings change with a movement while there are tools to move them, and at once without. */
  moveWith: (tools: MotionTools | undefined) => void;
};

/** Sets up the section on `first`, which is what the page was published with. */
export function createBoard(section: HTMLElement, first: Kind, marker: Marker): Board {
  const stage = find(section, "[data-kinds-stage]");
  const panel = find(section, '[role="tabpanel"]');
  const answers = find(section, "[data-kind-answers]");
  const reset = find<HTMLButtonElement>(section, "[data-kinds-reset]");
  const playground = find<HTMLAnchorElement>(section, "[data-kinds-open]");
  const editor = createEditor(section);
  const drawn = (state: "drawing" | "edited", { id }: Kind) =>
    find(section, `[data-kind-${state}="${id}"]`).innerHTML;
  const view = createDrawingView(stage, drawn("drawing", first));
  const tabOf = ({ id }: Kind) => find(section, `[data-value="${id}"]`);
  let tools: MotionTools | undefined;
  let current = first;

  const live = compileLive({
    editor,
    note: createProblemNote(find(section, "[data-note]")),
    onDrawing: (html) => view.show(html, { tools })?.play(),
    id: "kinds-live",
    label: "the kinds of diagram",
    toFile: fileOf,
  });

  /** The link carries the file as it is now, so it is made again after every change. */
  async function follow() {
    const text = editor.text();
    reset.hidden = text === current.source;
    const link = await encodeLink(fileOf(text).markdown);
    if (link.ok && text === editor.text())
      playground.href = new URL(`#${link.value}`, new URL(site.playground, location.href)).href;
  }

  function open(kind: Kind) {
    live.cancel();
    current = kind;
    const tab = tabOf(kind);
    marker.moveTo(tab);
    panel.setAttribute("aria-labelledby", tab.id);
    answers.textContent = kind.answers;
    editor.show(draftOf(kind));
    follow();
    // Another kind isn't the last drawing changed, so it is printed on an empty sheet.
    view.clear();
    return view.show(drawn("drawing", kind), { tools })?.timeScale(PRINT_SPEED);
  }

  editor.onEdit(follow);
  reset.addEventListener("click", () => {
    live.cancel();
    editor.show(draftOf(current));
    follow();
    view.show(drawn("drawing", current), { tools })?.play();
    editor.focus();
  });
  marker.moveTo(tabOf(first));
  follow();
  reserveDrawings(
    stage,
    [...section.querySelectorAll<HTMLTemplateElement>("template")].map(({ innerHTML }) => ({
      html: innerHTML,
      steps: [],
    })),
  );
  return {
    editor,
    tabOf,
    open,
    edit(kind) {
      editor.show(editedDraft(kind));
      follow();
      return view.show(drawn("edited", kind), { tools });
    },
    moveWith(loaded) {
      tools = loaded;
    },
  };
}
