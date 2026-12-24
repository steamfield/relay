/** The docs as plain text for agents: llms.txt, llms-full.txt and each page as Markdown. */
import type { DocsPage } from "./pages";

export type DocsText = DocsPage & {
  title: string;
  /** The first paragraph as plain text, at most 160 characters. */
  description: string;
  /** The file as it is, title included. */
  markdown: string;
};

/** A page's Markdown with its links made absolute, for `/docs/<id>.md`. */
export function markdownExport(page: DocsText): string {
  throw new Error(`Not implemented: ${page.id}`);
}

/** The index at `/llms.txt`: what Relay is, how to install it, and every page by group. */
export function llmsIndex(pages: readonly DocsText[]): string {
  throw new Error(`Not implemented for ${pages.length} pages`);
}

/** Every page's Markdown in reading order, for `/llms-full.txt`. */
export function llmsFull(pages: readonly DocsText[]): string {
  throw new Error(`Not implemented for ${pages.length} pages`);
}
