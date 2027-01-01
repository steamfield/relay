/** Turns on the editors over a docs page's drawings. Until then, and without scripts, they are source to read. */

/**
 * Loads what the editors in `article` need and connects them. Nothing loads for a page without one. A failure
 * leaves the source readable and is logged.
 *
 * @param played Settles once the page's own drawings play, or never will. None is replaced before that.
 */
export async function editExamples(article: HTMLElement, played: Promise<void>): Promise<void> {
  const editors = article.querySelectorAll<HTMLElement>("[data-docs-editor]");
  if (editors.length === 0) return;
  try {
    const { startExample } = await import("./example-editor");
    for (const editor of editors) startExample(editor, played);
  } catch (error) {
    console.error("The examples on this page can't be edited.", error);
  }
}
