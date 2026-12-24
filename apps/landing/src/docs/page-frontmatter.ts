/** What the remark plugins of a docs page hand to whoever renders it. */
import type { DocsText } from "./exports.ts";

/** `page-text.ts` writes the title and the description, and `page-links.ts` the links. */
export type PageFrontmatter = Pick<DocsText, "title" | "description" | "links">;

/**
 * Reads what the plugins wrote. Astro types it as anything, so this is the one place that says what it is.
 *
 * @throws {Error} When one of the plugins didn't run.
 */
export function pageFrontmatter(frontmatter: Partial<PageFrontmatter>): PageFrontmatter {
  const { title, description, links } = frontmatter;
  if (title === undefined || description === undefined || links === undefined)
    throw new Error("A docs page was rendered without `pageText` or `publishedLinks`.");
  return { title, description, links };
}
