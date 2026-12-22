/** Keeps the file, its drawing, the note under it and the revision buttons showing the same thing. */
import { find } from "../../dom/find";
import type { MotionTools } from "../../motion/tools";
import type { Drawing } from "./compile";
import { createEditor, type Editor } from "./editor";
import { editLive } from "./live";
import { createNote } from "./note";
import { reserve } from "./reserve";
import { draftAt, revisions } from "./revisions";
import { createStage, type Stage } from "./stage";
import { createSteps } from "./steps";

const LAST = revisions.length - 1;

export type Desk = {
  editor: Editor;
  stage: Stage;
  drawings: readonly Drawing[];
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
function publishedDrawings(section: ParentNode): Drawing[] {
  return [...section.querySelectorAll<HTMLTemplateElement>("[data-drawing]")].map((template) => ({
    html: template.innerHTML,
    steps: JSON.parse(template.dataset.drawing ?? "[]"),
  }));
}

/** Sets up the section on its last revision, which is what the page was published with. */
export function createDesk(section: HTMLElement): Desk {
  const stageBox = find(section, "[data-write-stage]");
  const showStep = createSteps(section);
  const drawings = publishedDrawings(section);
  const editor = createEditor(section);
  const stage = createStage(stageBox, drawings[LAST]?.html ?? "");
  const note = createNote(find(section, "[data-note]"));
  let tools: MotionTools | undefined;
  let current: number | undefined = LAST;

  const draw = (html: string) => stage.show(html, { tools })?.play();
  const live = editLive({ editor, note, onDrawing: draw });

  function mark(index: number | undefined) {
    current = index;
    showStep(index);
  }

  function choose(index: number) {
    live.cancel();
    mark(index);
    const draft = draftAt(index);
    if (editor.text() !== draft.lines.join("\n")) editor.show(draft);
    draw(drawings[index]?.html ?? "");
  }

  editor.onEdit(() => mark(undefined));
  reserve(stageBox, drawings);
  return {
    editor,
    stage,
    drawings,
    mark,
    tidy: live.cancel,
    choose,
    complete: () => choose(current ?? LAST),
    finish() {
      choose(LAST);
      stage.player()?.seek(Number.MAX_SAFE_INTEGER);
    },
    moveWith(loaded) {
      tools = loaded;
    },
  };
}
