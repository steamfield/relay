/** The editor a listing in the docs turns into, over a drawing that follows it. It loads when a reader presses Edit. */
import { actionsMarkup, CONTROL } from "../../code/actions-markup";
import { connectCopy } from "../../code/connect-copy";
import { followFile } from "../../code/follow-file";
import { exampleName, fileOf } from "../../docs/example";
import { find } from "../../dom/find";
import { createDrawingView } from "../../live/drawing-view";
import { createEditor } from "../../live/editor";
import { compileLive, draw } from "../../live/live-compile";
import { createProblemNote } from "../../live/problem-note";
import { type MotionTools, withMotion } from "../../motion/tools";
import { drawingAfter } from "./drawing-after";

/** The editor's elements, with its text not yet in it. */
function editorFrame(id: string, { name, link }: { name: string; link: string }): HTMLElement {
  const frame = document.createElement("div");
  frame.className = "docs-live-file";
  frame.innerHTML = `
    <div class="docs-live-bar">
      <label for="${id}"></label>
      <button type="button" data-live-reset disabled class="${CONTROL} disabled:text-relay-muted disabled:cursor-default">Reset</button>
      ${actionsMarkup(link)}
    </div>
    <div data-file-scroll class="docs-live-scroll">
      <div class="docs-live-text">
        <div aria-hidden="true" data-file-sheet></div>
        <textarea id="${id}" data-file-text spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
      </div>
    </div>
    <div role="status">
      <p data-note hidden class="docs-live-note">
        <strong data-note-title></strong> <span data-note-detail></span>
      </p>
    </div>`;
  find(frame, "label").textContent = name;
  return frame;
}

/**
 * Puts the editor in the listing's place, over a drawing that follows it.
 *
 * @returns Whether it could. It can't when Relay's compiler doesn't load, and then the page stays as it was.
 */
export async function openEditor(listing: HTMLElement, id: string): Promise<boolean> {
  const code = find(listing, "pre");
  const original = code.textContent.trimEnd();
  const { language = "" } = code.dataset;
  const source = {
    id,
    label: "an example in the docs",
    toFile: (text: string) => fileOf(language, text),
  };
  const first = await draw(original, source);
  const drawing = drawingAfter(listing);
  if (!first.ok || !drawing) return false;
  const frame = editorFrame(id, {
    name: exampleName(language),
    link: find<HTMLAnchorElement>(listing, "[data-open-playground]").href,
  });
  const editor = createEditor(frame);
  const reset = find<HTMLButtonElement>(frame, "[data-live-reset]");
  const updateLink = followFile(frame, () => source.toFile(editor.text()).markdown);
  const stage = document.createElement("div");
  stage.className = "docs-live-stage";
  stage.innerHTML = first.drawing.html;
  let tools: MotionTools | undefined;

  editor.show({ lines: original.split("\n"), added: { from: 0, to: 0 } });
  listing.replaceWith(frame);
  drawing.replaceWith(stage);
  const view = createDrawingView(stage, first.drawing.html);

  const live = compileLive({
    editor,
    note: createProblemNote(find(frame, "[data-note]")),
    ...source,
    onDrawing: (html) => view.show(html, { tools })?.play(),
  });
  editor.onEdit(() => {
    reset.disabled = editor.text() === original;
    updateLink();
  });
  reset.addEventListener("click", () => {
    editor.show({ lines: original.split("\n"), added: { from: 0, to: 0 } });
    reset.disabled = true;
    live.draw();
    updateLink();
    find(frame, "textarea").focus({ preventScroll: true });
  });
  connectCopy(frame, editor);
  withMotion("an example in the docs", (loaded) => {
    tools = loaded;
    return () => {
      tools = undefined;
    };
  });
  find(frame, "textarea").focus({ preventScroll: true });
  return true;
}
