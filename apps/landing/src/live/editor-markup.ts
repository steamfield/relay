/**
 * The box a file is edited in, as HTML. `FileEditor` prints it on the site's own pages, and the docs' Markdown
 * gets it from `src/docs/listing-editors.ts`. `createEditor`, `createProblemNote`, `connectCopy` and
 * `followFile` take it over.
 */
import { actionsMarkup } from "../code/actions-markup.ts";
import { LINE, tokensOf } from "./syntax.ts";

/** The look of the box itself: a part with its color slipped out from under it. */
export const FRAME =
  "border-relay-stroke bg-relay-paper rounded-part plate-store has-[textarea:focus-visible]:outline-relay-action flex flex-col border outline-offset-2 has-[textarea:focus-visible]:outline-2";

type File = {
  id: string;
  /** What the file is called above it. */
  name: string;
  lines: readonly string[];
  /** The file's address in Playground. */
  link: string;
  /** More controls, as HTML. They go between the name and Copy. */
  controls?: string;
  /** Holds the text still until a script lets the reader type. */
  readonly?: boolean;
};

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escaped = (text: string) => text.replace(/[&<>"]/g, (found) => ENTITIES[found] ?? found);

const lineMarkup = (line: string) =>
  `<div class="${LINE}" data-text="${escaped(line)}">${tokensOf(line)
    .map(({ text, className }) => `<span class="${className}">${escaped(text)}</span>`)
    .join("")}</div>`;

/** What goes inside an element with the `FRAME` classes. */
export const editorMarkup = ({
  id,
  name,
  lines,
  link,
  controls = "",
  readonly = false,
}: File): string => `
<div data-pagefind-ignore class="flex min-h-11 flex-wrap items-center justify-end pr-1 pl-3 text-sm">
  <label for="${id}" class="text-relay-ink mr-auto pr-2 leading-9 font-semibold">${escaped(name)}</label>
  ${controls}${actionsMarkup(link)}
</div>
<div data-file-scroll class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
  <div class="relative min-h-full font-mono text-code leading-[1.55] wrap-break-word [counter-reset:line]">
    <div aria-hidden="true" data-file-sheet class="pb-3">${lines.map(lineMarkup).join("")}</div>
    <textarea id="${id}" data-file-text data-pagefind-ignore ${readonly ? "readonly " : ""}spellcheck="false" autocapitalize="off" autocomplete="off" class="caret-relay-ink absolute inset-0 block size-full resize-none overflow-hidden bg-transparent pr-3 pb-3 pl-11 text-transparent outline-none">${escaped(lines.join("\n"))}</textarea>
  </div>
</div>
<div role="status" data-pagefind-ignore>
  <p data-note hidden class="bg-relay-waiting text-relay-on-waiting px-3 py-2.5 text-sm leading-snug">
    <strong data-note-title class="block font-semibold"></strong>
    <span data-note-detail></span>
  </p>
</div>`;
