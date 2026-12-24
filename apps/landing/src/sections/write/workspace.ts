/** Keeps the file, its drawing, the note under it and the revision buttons showing the same thing. */
import { reserveDrawings, type StoryDrawing } from "../../demo/reserve";
import { find } from "../../dom/find";
import { createDrawingView, type DrawingView } from "../../live/drawing-view";
import { createEditor, type Editor } from "../../live/editor";
import { compileLive } from "../../live/live-compile";
import { createProblemNote } from "../../live/problem-note";
import type { MotionTools } from "../../motion/tools";
import { createRevisionButtons } from "./revision-buttons";
import { draftAt, revisions } from "./revisions";

const LAST = revisions.length - 1;

export type Workspace = {
  editor: Editor;
  view: DrawingView;
  drawings: readonly StoryDrawing[];
  /** Marks the revision being worked on, or none. */
  mark: (index: number | undefined) => void;
  /** Drops what the reader was in the middle of, before the session takes the file over. */
  tidy: () => void;
  /** Shows a revision's file and drawing. */
  choose: (index: number) => void;
  /** Shows the whole of the revision being worked on, or the last one. */
  complete: () => void;
  /** Shows the last revision, at the end of its story. */
  finish: () => void;
  /** Drawings change with a movement while there are tools to move them, and at once without. */
  moveWith: (tools: MotionTools | undefined) => void;
};

/** Reads the drawings the build made for the three revisions. */
function publishedDrawings(section: ParentNode): StoryDrawing[] {
  return [...section.querySelectorAll<HTMLTemplateElement>("[data-drawing]")].map((template) => ({
    html: template.innerHTML,
    steps: JSON.parse(template.dataset.drawing ?? "[]"),
  }));
}

/** Sets up the section on its last revision, which is what the page was published with. */
export function createWorkspace(section: HTMLElement): Workspace {
  const box = find(section, "[data-write-stage]");
  const showRevision = createRevisionButtons(section);
  const drawings = publishedDrawings(section);
  const editor = createEditor(section);
  const view = createDrawingView(box, drawings[LAST]?.html ?? "");
  const note = createProblemNote(find(section, "[data-note]"));
  let tools: MotionTools | undefined;
  let current: number | undefined = LAST;

  const draw = (html: string) => view.show(html, { tools })?.play();
  const live = compileLive({
    editor,
    note,
    onDrawing: draw,
    id: "write-live",
    label: "the writing section",
  });

  function mark(index: number | undefined) {
    current = index;
    showRevision(index);
  }

  function choose(index: number) {
    live.cancel();
    mark(index);
    const draft = draftAt(index);
    if (editor.text() !== draft.lines.join("\n")) editor.show(draft);
    draw(drawings[index]?.html ?? "");
  }

  editor.onEdit(() => mark(undefined));
  reserveDrawings(box, drawings);
  return {
    editor,
    view,
    drawings,
    mark,
    tidy: live.cancel,
    choose,
    complete: () => choose(current ?? LAST),
    finish() {
      choose(LAST);
      view.player()?.seek(Number.MAX_SAFE_INTEGER);
    },
    moveWith(loaded) {
      tools = loaded;
    },
  };
}
