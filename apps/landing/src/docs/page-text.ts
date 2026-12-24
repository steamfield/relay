/** Takes what the layout and the exports need to know about a page out of its Markdown. */
import type { RemarkPlugin } from "@astrojs/markdown-remark";
import type { Paragraph, PhrasingContent } from "mdast";
import type { PageFrontmatter } from "./page-frontmatter.ts";

/** The longest a description gets. Search results cut off anything longer. */
const DESCRIPTION_LIMIT = 160;

function plainText(node: PhrasingContent | Paragraph): string {
  if ("children" in node) return node.children.map(plainText).join("");
  if (node.type === "break") return " ";
  return "value" in node ? node.value : "";
}

/** Shortens a paragraph to whole sentences that fit, or to whole words when even the first is too long. */
export function shortDescription(paragraph: string): string {
  const text = paragraph.replace(/\s+/g, " ").trim();
  if (text.length <= DESCRIPTION_LIMIT) return text;
  const start = text.slice(0, DESCRIPTION_LIMIT);
  const sentences = /^.*[.!?](?= )/.exec(start)?.[0];
  return sentences ?? `${start.slice(0, start.lastIndexOf(" "))}…`;
}

/**
 * A remark plugin that takes the page's `# Title` out of the tree, because the layout prints it, and puts
 * `title` and `description` in the frontmatter. The text itself keeps its title: Relay finds each
 * diagram by its place in the text.
 *
 * It fails a page that doesn't open with a title and then a paragraph.
 */
export const pageText: RemarkPlugin<[]> = () => (tree, file) => {
  const [heading, paragraph] = tree.children;
  if (heading?.type !== "heading" || heading.depth !== 1)
    return file.fail("A docs page has to open with one `# Title`.", heading);
  if (paragraph?.type !== "paragraph")
    return file.fail(
      "A docs page needs a paragraph under its title that says what it's for.",
      heading,
    );
  tree.children.shift();
  const known: Omit<PageFrontmatter, "links"> = {
    title: heading.children.map(plainText).join(""),
    description: shortDescription(plainText(paragraph)),
  };
  file.data.astro = {
    ...file.data.astro,
    frontmatter: { ...file.data.astro?.frontmatter, ...known },
  };
};
