/**
 * The file as the reader sees it: a real text box, over a printed copy of the same lines that adds
 * line numbers, color and marks. Both wrap in the same places, so the caret sits on the printed text.
 */
import { find } from "../dom/find";
import { LINE, tokensOf } from "./syntax";

/** The file at one moment, and the lines the latest edit has put in so far, counted from zero. */
export type Draft = { lines: string[]; added: { from: number; to: number } };

type Mark = "added" | "error";

export type Editor = {
  text: () => string;
  /** Selects the whole file. */
  select: () => void;
  focus: () => void;
  /** Scrolls to the first line that reads `line`, or to the last line, and returns its printed row. */
  row: (line: string) => HTMLElement;
  /** Replaces the file and marks what the draft added, with its start or its typed end in view. */
  show: (draft: Draft, options?: { typing: boolean }) => void;
  /** Lets the reader type, or holds the file still while it is typed for them. */
  allowTyping: (allowed: boolean) => void;
  /** Marks a line by its number, or clears the mark. */
  markError: (line: number | undefined) => void;
  /** Scrolls the file, never the page, until the line with the caret shows. */
  keepCaretInView: () => void;
  onFocus: (listener: () => void) => void;
  onEdit: (listener: () => void) => void;
};

function caret(): HTMLElement {
  const mark = document.createElement("span");
  mark.className = "bg-relay-action ml-px inline-block h-[1.1em] w-[0.5ch] align-text-bottom";
  return mark;
}

function printLine(line: string): HTMLElement {
  const row = document.createElement("div");
  row.className = LINE;
  row.dataset.text = line;
  row.append(
    ...tokensOf(line).map(({ text, className }) => {
      const piece = document.createElement("span");
      piece.className = className;
      piece.textContent = text;
      return piece;
    }),
  );
  return row;
}

/** Prints the lines, touching only the ones that changed: this runs on every typed character. */
function printLines(sheet: HTMLElement, lines: readonly string[]): void {
  lines.forEach((line, index) => {
    const printed = sheet.children[index] as HTMLElement | undefined;
    if (!printed) sheet.append(printLine(line));
    else if (printed.dataset.text !== line) printed.replaceWith(printLine(line));
  });
  while (sheet.children.length > lines.length) sheet.lastElementChild?.remove();
}

const rowsOf = (sheet: HTMLElement) => [...sheet.children] as HTMLElement[];

function markRows(sheet: HTMLElement, kind: Mark, wanted: (index: number) => boolean): void {
  rowsOf(sheet).forEach((row, index) => {
    if (wanted(index)) row.dataset.mark = kind;
    else if (row.dataset.mark === kind) delete row.dataset.mark;
  });
}

/** Scrolls as little as it takes to show a line with one more on each side of it. */
function reveal(scroller: HTMLElement, row: HTMLElement | undefined): void {
  if (!row) return;
  const below = row.offsetTop + row.offsetHeight * 2 - scroller.clientHeight;
  const above = row.offsetTop - row.offsetHeight;
  if (scroller.scrollTop < below) scroller.scrollTop = below;
  else if (scroller.scrollTop > above) scroller.scrollTop = above;
}

/** Takes over the text box and its printed copy, which the page already shows filled in. */
export function createEditor(root: HTMLElement): Editor {
  const box = find<HTMLTextAreaElement>(root, "[data-file-text]");
  const sheet = find(root, "[data-file-sheet]");
  const scroller = find(root, "[data-file-scroll]");
  const typed = caret();

  function print(lines: readonly string[]) {
    printLines(sheet, lines);
    markRows(sheet, "added", () => false);
    markRows(sheet, "error", () => false);
  }

  box.addEventListener("input", () => print(box.value.split("\n")));
  return {
    text: () => box.value,
    select() {
      box.focus({ preventScroll: true });
      box.select();
    },
    focus: () => box.focus({ preventScroll: true }),
    row(line) {
      const rows = rowsOf(sheet);
      const found = rows.find((row) => row.dataset.text === line) ?? rows.at(-1);
      reveal(scroller, found);
      return found ?? sheet;
    },
    show({ lines, added }, { typing } = { typing: false }) {
      typed.remove();
      box.value = lines.join("\n");
      print(lines);
      markRows(sheet, "added", (index) => index >= added.from && index < added.to);
      const last = rowsOf(sheet)[added.to - 1];
      if (typing) {
        last?.append(typed);
        reveal(scroller, last);
        return;
      }
      const first = rowsOf(sheet)[added.from];
      if (first) scroller.scrollTop = first.offsetTop - first.offsetHeight;
    },
    allowTyping(allowed) {
      box.readOnly = !allowed;
      if (allowed) typed.remove();
    },
    markError: (line) => markRows(sheet, "error", (index) => index + 1 === line),
    keepCaretInView() {
      const line = box.value.slice(0, box.selectionStart).split("\n").length;
      reveal(scroller, rowsOf(sheet)[line - 1]);
    },
    onFocus: (listener) => box.addEventListener("focus", listener),
    onEdit: (listener) => box.addEventListener("input", listener),
  };
}
