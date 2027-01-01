/** Tells a Relay example from other code in the docs, and gives the file it stands for. */
import { mermaidFile } from "../code/mermaid-file.ts";

/** A fence can be backticks or tildes, with a space before its language. */
const DIAGRAM = /^ *(?:`{3,}|~{3,}) *mermaid\b/m;

/**
 * Whether a block of code is a diagram or a Markdown file with one in it.
 *
 * @param language The word after the block's opening fence.
 */
export const isExample = (language: string, text: string): boolean =>
  language === "mermaid" || (language === "markdown" && DIAGRAM.test(text));

/** What the bar over an example says it is. */
export const exampleName = (language: string) => (language === "mermaid" ? "Mermaid" : "Markdown");

/**
 * Turns an example's text into the file it stands for. One diagram's listing has only its own lines. Markdown
 * keeps its fences, so it is a file already.
 */
export const fileOf = (language: string, text: string) =>
  language === "mermaid" ? mermaidFile(text) : { markdown: text, linesBefore: 0 };
