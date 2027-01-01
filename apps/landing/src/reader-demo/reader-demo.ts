/** Lets a visitor edit a Markdown document and shows it in Relay's reader as they type. */
import { connectCopy } from "../code/connect-copy";
import { followFile } from "../code/follow-file";
import { find } from "../dom/find";
import { whenNear } from "../dom/in-view";
import { createEditor, type Editor } from "../live/editor";
import { createProblemNote } from "../live/problem-note";
import { createLiveReader } from "./live-reader";
import type { Outcome } from "./outcome";
import { publishedDocument } from "./published-document";

/** How long the visitor must pause before the document is shown again, in milliseconds. */
const PAUSE = 400;

/** A browser remembers that a script didn't arrive, so only a new page can load it. */
const UNLOADED = {
  message: "The reader didn’t load, so your edits aren’t being shown.",
  repair: "Check your connection, then reload the page.",
};

/** Says under the file what became of an update. Code that didn't load is logged the first time only. */
function reporter(demo: HTMLElement, editor: Editor): (outcome: Outcome) => void {
  const note = createProblemNote(find(demo, "[data-note]"));
  let logged = false;
  return (outcome) => {
    // The update that replaced this one says how it went.
    if (outcome.kind === "replaced") return;
    if (outcome.kind === "shown") return note.clear();
    if (outcome.kind === "refused") {
      editor.markError(outcome.problem.line);
      return note.problem(outcome.problem);
    }
    if (!logged) console.error("Relay's reader couldn't run in its guide.", outcome.cause);
    logged = true;
    note.problem(UNLOADED);
  };
}

/** Takes over the markup of `ReaderDemo.astro`. The reader loads once the visitor is near. */
export function startReaderDemo(demo: HTMLElement): void {
  const editor = createEditor(demo);
  const report = reporter(demo, editor);
  const updateLink = followFile(demo, editor.text);
  const container = find(demo, "[data-reader-live]");
  const published = publishedDocument(find(demo, "[data-reader-still]"), container);
  const reader = createLiveReader(container, published.playerStarts);
  let pause: ReturnType<typeof setTimeout> | undefined;
  let edited = false;

  async function show(): Promise<void> {
    const outcome = await reader.show(editor.text());
    report(outcome);
    if (outcome.kind === "shown" && (edited || !published.inUse())) published.giveWay();
  }

  connectCopy(demo, editor);
  editor.allowTyping(true);
  editor.onEdit(() => {
    edited = true;
    updateLink();
    clearTimeout(pause);
    pause = setTimeout(show, PAUSE);
  });
  whenNear(demo).then(show);
  addEventListener("pagehide", ({ persisted }) => {
    // The browser may bring a page it kept back as it was, and the reader has to be there.
    if (persisted) return;
    clearTimeout(pause);
    reader.close();
  });
}
