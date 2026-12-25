/** Draws the demo's document at build time, for the first paint and for a page without scripts. */
import { renderMarkdown } from "@steamfield/relay/reader";
import { compileError, problemOf } from "../diagrams/problem";
import { readerSettings } from "./settings";

/**
 * Returns the document as HTML, the same as the reader makes of it in the browser.
 *
 * @param name The file's name, which the message of an error starts with.
 * @throws {Error} When Relay refuses the document or has anything to say about its diagram.
 */
export async function publishDocument(markdown: string, name: string): Promise<string> {
  const article = await renderMarkdown(markdown, { ...readerSettings, instanceId: "reader-still" });
  const [finding] = article.ok ? article.value.diagnostics : article.diagnostics;
  if (!article.ok || finding) throw compileError(name, finding && problemOf(finding));
  return article.value.html;
}
