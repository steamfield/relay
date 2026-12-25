/** Keeps the file, its drawing, the note under it and the revision buttons showing the same thing. */
import { reserveDrawings, type StoryDrawing } from "../../demo/reserve";
import { find } from "../../dom/find";
import { createDrawingView } from "../../live/drawing-view";
import { createEditor, type Editor } from "../../live/editor";
import { compileLive } from "../../live/live-compile";
import { createProblemNote } from "../../live/problem-note";
import type { MotionTools } from "../../motion/tools";
import { createRevisionButtons } from "./revision-buttons";
import { draftAt, revisions } from "./revisions";

const LAST = revisions.length - 1;

export type Workspace = {
  editor: Editor;
  /** Shows a revision's file and drawing. */
  choose: (index: number) => void;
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

/** Sets up the file on its last revision, which is what the page was published with. */
export function createWorkspace(section: HTMLElement): Workspace {
  const box = find(section, "[data-write-stage]");
  const showRevision = createRevisionButtons(section);
  const drawings = publishedDrawings(section);
  const editor = createEditor(section);
  const view = createDrawingView(box, drawings[LAST]?.html ?? "");
  const note = createProblemNote(find(section, "[data-note]"));
  let tools: MotionTools | undefined;

  const draw = (html: string) => view.show(html, { tools })?.play();
  const live = compileLive({
    editor,
    note,
    onDrawing: draw,
    id: "write-live",
    label: "the writing section",
  });

  function choose(index: number) {
    live.cancel();
    showRevision(index);
    const draft = draftAt(index);
    if (editor.text() !== draft.lines.join("\n")) editor.show(draft);
    draw(drawings[index]?.html ?? "");
  }

  editor.onEdit(() => showRevision(undefined));
  reserveDrawings(box, drawings);
  return {
    editor,
    choose,
    moveWith(loaded) {
      tools = loaded;
    },
  };
}
