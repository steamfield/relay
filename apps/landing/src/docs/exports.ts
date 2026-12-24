/** The docs as plain text for agents: llms.txt, llms-full.txt and each page as Markdown. */
import { site } from "../site.ts";
import type { PageLink } from "./page-links.ts";
import type { DocsPage } from "./pages.ts";

export type DocsText = DocsPage & {
  title: string;
  /** The first paragraph as plain text, at most 160 characters. */
  description: string;
  /** The file as it is, title included. */
  markdown: string;
  /** Every link in `markdown`, in reading order. */
  links: readonly PageLink[];
};

/** A link's Markdown with its address made absolute. */
function absoluteLink(page: DocsText, { href, address, start, end }: PageLink): string {
  const written = page.markdown.slice(start, end);
  // The address follows the words, and a title can repeat it.
  const at = written.indexOf(href, Math.max(written.lastIndexOf("]("), written.indexOf("]:")));
  // An address with escapes in it isn't written the way it reads. It stays when it's absolute already.
  if (at < 0) {
    if (address === href) return written;
    throw new Error(
      `Can't find ${href} in "${written}" in ${page.file}. Write the link without escapes.`,
    );
  }
  const absolute = new URL(address, `${site.url}${site.docs}${page.id}/`).href;
  return written.slice(0, at) + absolute + written.slice(at + href.length);
}

/**
 * A page's Markdown with its links made absolute, for `/docs/<id>.md`.
 *
 * @throws {Error} When a link that has to change is written with escapes.
 */
export function markdownExport(page: DocsText): string {
  let output = "";
  let copied = 0;
  for (const link of page.links) {
    if (link.address === link.href && !link.href.startsWith("#")) continue;
    output += page.markdown.slice(copied, link.start) + absoluteLink(page, link);
    copied = link.end;
  }
  return `${(output + page.markdown.slice(copied)).trim()}\n`;
}

function indexLine({ id, title, description }: DocsText): string {
  return `- [${title}](${site.url}${site.docs}${id}.md): ${description}`;
}

/** The index at `/llms.txt`: what Relay is, how to install it, and every page by group. */
export function llmsIndex(pages: readonly DocsText[]): string {
  const groups = Map.groupBy(pages, ({ group }) => group);
  const sections = [...groups].map(
    ([group, members]) => `## ${group}\n\n${members.map(indexLine).join("\n")}`,
  );
  const opening = [
    `# ${site.name}`,
    `> ${site.description}`,
    `Install it with \`${site.install}\`. The source is at ${site.repo}.`,
  ];
  return `${[...opening, ...sections].join("\n\n")}\n`;
}

/**
 * Every page's Markdown in reading order, for `/llms-full.txt`.
 *
 * @throws {Error} When a link that has to change is written with escapes.
 */
export function llmsFull(pages: readonly DocsText[]): string {
  return pages.map(markdownExport).join("\n");
}
