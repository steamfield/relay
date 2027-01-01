/** Lets a reader edit the source above a drawing in the docs, and watch the drawing change. */
import { connectCopy } from "../../code/connect-copy";
import { followFile } from "../../code/follow-file";
import { fileOf } from "../../docs/example";
import { find } from "../../dom/find";
import { createDrawingView, type DrawingView } from "../../live/drawing-view";
import { createEditor } from "../../live/editor";
import { compileLive, draw } from "../../live/live-compile";
import { createProblemNote } from "../../live/problem-note";
import { type MotionTools, withMotion } from "../../motion/tools";
import { drawingAfter } from "./drawing-after";

/**
 * Connects the editor in `frame` to the drawing after it. The page keeps the drawing it was published with, and
 * its player, until the first edit. The compiler loads when the reader enters the file.
 *
 * @param played Settles once the page's own drawings play, or never will.
 * @throws {Error} When the editor has no drawing after it, or one of its pieces is missing.
 */
export function startExample(frame: HTMLElement, played: Promise<void>): void {
  const published = drawingAfter(frame);
  if (!published) throw new Error("An example in the docs has no drawing after it.");
  const { language = "" } = frame.dataset;
  const text = find<HTMLTextAreaElement>(frame, "[data-file-text]");
  const reset = find<HTMLButtonElement>(frame, "[data-live-reset]");
  const original = text.defaultValue;
  const source = {
    id: text.id,
    label: "an example in the docs",
    toFile: (edited: string) => fileOf(language, edited),
  };
  const editor = createEditor(frame);
  const updateLink = followFile(frame, () => source.toFile(editor.text()).markdown);
  let tools: MotionTools | undefined;
  let view: Promise<DrawingView> | undefined;

  /** Puts a live copy of the published drawing in its place, for the next one to move out of. */
  async function takeOver(drawing: HTMLElement, next: string): Promise<DrawingView> {
    const first = await draw(original, source);
    // Relay mounts the page's drawings together, and stops at one that is already playing.
    await played;
    const html = first.ok ? first.drawing.html : next;
    const stage = document.createElement("div");
    stage.className = "docs-live-stage";
    stage.innerHTML = html;
    drawing.replaceWith(stage);
    withMotion(source.label, (loaded) => {
      tools = loaded;
      return () => {
        tools = undefined;
      };
    });
    return createDrawingView(stage, html);
  }

  const live = compileLive({
    editor,
    note: createProblemNote(find(frame, "[data-note]")),
    ...source,
    async onDrawing(html) {
      view ??= takeOver(published, html);
      (await view).show(html, { tools })?.play();
    },
  });

  function follow() {
    reset.hidden = editor.text() === original;
    updateLink();
  }

  editor.onEdit(follow);
  reset.addEventListener("click", () => {
    editor.show({ lines: original.split("\n"), added: { from: 0, to: 0 } });
    follow();
    live.draw();
    editor.focus();
  });
  connectCopy(frame, editor);
  editor.allowTyping(true);
}
