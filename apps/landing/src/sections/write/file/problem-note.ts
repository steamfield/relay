/** The message under the file: why it can't be drawn, or what the reader is waiting for. */

import type { Problem } from "../../../diagrams/problem";
import { find } from "../../../dom/find";

export type ProblemNote = {
  /** Says what is wrong and how to put it right. The drawing keeps its last working version. */
  problem: (problem: Problem) => void;
  say: (message: string) => void;
  clear: () => void;
};

/** Takes over the note's empty box. */
export function createProblemNote(box: HTMLElement): ProblemNote {
  const title = find(box, "[data-note-title]");
  const detail = find(box, "[data-note-detail]");

  function write(first: string, second: string) {
    title.textContent = first;
    detail.textContent = second;
    box.hidden = first === "";
  }

  return {
    problem({ line, message, repair }) {
      const where = line === undefined ? "" : `Line ${line}: `;
      write(`${where}${message}`, `${repair} The drawing shows the last version that worked.`);
    },
    say: (message) => write(message, ""),
    clear: () => write("", ""),
  };
}
