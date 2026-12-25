/** The editor a listing in the docs turns into, over a drawing that follows it. It loads when a reader presses Edit. */
import { encodeLink } from "@steamfield/relay/link";
import { find } from "../../dom/find";
import { createDrawingView } from "../../live/drawing-view";
import { createEditor } from "../../live/editor";
import { compileLive, draw } from "../../live/live-compile";
import { offerCopy } from "../../live/offer-copy";
import { createProblemNote } from "../../live/problem-note";
import { type MotionTools, withMotion } from "../../motion/tools";
import { site } from "../../site";
import { drawingAfter } from "./drawing-after";

const FENCE = "```";

/** One diagram's listing has only its own lines. Connected ones keep their fences, so they are a file already. */
function fileOf(language: string | undefined) {
  if (language === "markdown") return (text: string) => ({ markdown: text, linesBefore: 0 });
  return (text: string) => ({
    markdown: `${FENCE}mermaid\n${text}\n${FENCE}`,
    linesBefore: 1,
  });
}

/** The editor's elements, with its text not yet in it. */
function editorFrame(id: string, name: string): HTMLElement {
  const frame = document.createElement("div");
  frame.className = "docs-live-file";
  frame.innerHTML = `
    <div class="docs-live-bar">
      <label for="${id}"></label>
      <span role="status" data-copy-status></span>
      <button type="button" data-live-copy>Copy</button>
      <button type="button" data-live-reset disabled>Reset</button>
      <a data-live-open href="${site.playground}">Open in Playground</a>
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
  const source = { id, label: "an example in the docs", toFile: fileOf(code.dataset.language) };
  const first = await draw(original, source);
  const drawing = drawingAfter(listing);
  if (!first.ok || !drawing) return false;
  const frame = editorFrame(id, code.dataset.language === "markdown" ? "Markdown" : "Mermaid");
  const editor = createEditor(frame);
  const reset = find<HTMLButtonElement>(frame, "[data-live-reset]");
  const open = find<HTMLAnchorElement>(frame, "[data-live-open]");
  const stage = document.createElement("div");
  stage.className = "docs-live-stage";
  stage.innerHTML = first.drawing.html;
  let tools: MotionTools | undefined;

  editor.show({ lines: original.split("\n"), added: { from: 0, to: 0 } });
  listing.replaceWith(frame);
  drawing.replaceWith(stage);
  const view = createDrawingView(stage, first.drawing.html);

  async function linkToPlayground() {
    const text = editor.text();
    const link = await encodeLink(source.toFile(text).markdown);
    if (link.ok && text === editor.text())
      open.href = new URL(`#${link.value}`, new URL(site.playground, location.href)).href;
  }

  const live = compileLive({
    editor,
    note: createProblemNote(find(frame, "[data-note]")),
    ...source,
    onDrawing: (html) => view.show(html, { tools })?.play(),
  });
  editor.onEdit(() => {
    reset.disabled = editor.text() === original;
    linkToPlayground();
  });
  reset.addEventListener("click", () => {
    editor.show({ lines: original.split("\n"), added: { from: 0, to: 0 } });
    reset.disabled = true;
    live.draw();
    linkToPlayground();
    find(frame, "textarea").focus({ preventScroll: true });
  });
  offerCopy(
    find<HTMLButtonElement>(frame, "[data-live-copy]"),
    find(frame, "[data-copy-status]"),
    editor,
  );
  withMotion("an example in the docs", (loaded) => {
    tools = loaded;
    return () => {
      tools = undefined;
    };
  });
  linkToPlayground();
  find(frame, "textarea").focus({ preventScroll: true });
  return true;
}
