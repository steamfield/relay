/** Points a page's links at the published addresses, and remembers them for the checks and exports. */
import { relative, sep } from "node:path";
import type { RemarkPlugin } from "@astrojs/markdown-remark";
import { visit } from "unist-util-visit";
import { siteLink } from "./links.ts";
import type { PageFrontmatter } from "./page-frontmatter.ts";

/** One link of a page. */
export type PageLink = {
  /** As the file has it. */
  href: string;
  /** Where the published link leads. */
  address: string;
  /** Where the link starts and ends in the file's text, words included. */
  start: number;
  end: number;
};

/**
 * A remark plugin that turns each link into its published address and puts all of them in the frontmatter as
 * `links`, in reading order. It fails a page with a link that can't be published.
 *
 * @param options.root The repository's folder on this machine.
 */
export const publishedLinks: RemarkPlugin<[{ root: string }]> =
  ({ root }) =>
  (tree, file) => {
    const from = relative(root, file.path).split(sep).join("/");
    const links: PageLink[] = [];
    visit(tree, ["link", "definition"], (node) => {
      if (node.type !== "link" && node.type !== "definition") return;
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start === undefined || end === undefined) return;
      const href = node.url;
      node.url = siteLink(href, from);
      links.push({ href, address: node.url, start, end });
    });
    const known: Pick<PageFrontmatter, "links"> = { links };
    file.data.astro = {
      ...file.data.astro,
      frontmatter: { ...file.data.astro?.frontmatter, ...known },
    };
  };
