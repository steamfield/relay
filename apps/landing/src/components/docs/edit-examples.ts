/** Turns on the editors over a docs page's drawings. Until then, and without scripts, they are source to read. */

/**
 * Loads what the editors in `article` need and connects them. Nothing loads for a page without one. A failure
 * leaves the source readable and is logged.
 */
export async function editExamples(article: HTMLElement): Promise<void> {
  const editors = article.querySelectorAll<HTMLElement>("[data-docs-editor]");
  if (editors.length === 0) return;
  try {
    const { startExample } = await import("./example-editor");
    for (const editor of editors) startExample(editor);
  } catch (error) {
    console.error("The examples on this page can't be edited.", error);
  }
}
