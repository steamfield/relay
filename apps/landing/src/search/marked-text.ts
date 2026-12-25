/** Reads the text Pagefind returns, in which only `<mark>` is markup, into plain runs of text. */

/** A run of text, and whether it is one of the words the reader searched for. */
export type TextRun = { text: string; found: boolean };

const MARK = /(<\/?mark>)/;

/** Pagefind escapes these two characters and no others. */
const unescaped = (text: string) => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">");

/** Splits an excerpt at its marks, so a page can show it as text and never as HTML. */
export function readMarkedText(excerpt: string): TextRun[] {
  const runs: TextRun[] = [];
  let found = false;
  for (const piece of excerpt.split(MARK)) {
    if (MARK.test(piece)) found = piece === "<mark>";
    else if (piece) runs.push({ text: unescaped(piece), found });
  }
  return runs;
}

/** The first `length` characters of `runs`, and the rest. */
export function splitRuns(runs: readonly TextRun[], length: number): [TextRun[], TextRun[]] {
  const before: TextRun[] = [];
  const after: TextRun[] = [];
  let left = length;
  for (const { text, found } of runs) {
    if (left > 0) before.push({ text: text.slice(0, left), found });
    if (text.length > left) after.push({ text: text.slice(Math.max(left, 0)), found });
    left -= text.length;
  }
  return [before, after];
}
