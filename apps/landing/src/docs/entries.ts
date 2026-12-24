/** Reads the docs pages, and stops the build when the list, the files and the links disagree. */

import { root as app } from "astro:config/server";
import { type CollectionEntry, getCollection, render } from "astro:content";
import { existsSync, readdirSync } from "node:fs";
import type { MarkdownHeading } from "astro";
import { anchorProblems, listProblems } from "./checks.ts";
import type { DocsText } from "./exports.ts";
import { repositoryTarget } from "./links.ts";
import { type DocsPage, docsPages } from "./pages.ts";

/** A page ready to print: its text, its headings and the component that holds its body. */
export type DocsEntry = DocsText & {
  headings: MarkdownHeading[];
  Content: Awaited<ReturnType<typeof render>>["Content"];
};

const repository = new URL("../../", app);
const inRepository = (path: string) => existsSync(new URL(encodeURI(path), repository));

function failOn(problems: readonly string[]): void {
  if (problems.length > 0) throw new Error(`The docs can't be published.\n${problems.join("\n")}`);
}

/** Every Markdown file in `docs/`, and the listed files that are elsewhere. */
function docsFiles(): string[] {
  const inDocs = readdirSync(new URL("docs/", repository), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".md"))
    .map((name) => `docs/${name.replaceAll("\\", "/")}`);
  const elsewhere = docsPages.map(({ file }) => file).filter((file) => !file.startsWith("docs/"));
  return [...inDocs, ...elsewhere.filter(inRepository)];
}

async function readPage(page: DocsPage, entry: CollectionEntry<"docs">): Promise<DocsEntry> {
  const { Content, headings, remarkPluginFrontmatter } = await render(entry);
  // The remark plugins in `page-text.ts` and `page-links.ts` put these there, or failed the page.
  const { title, description, links } = remarkPluginFrontmatter;
  return { ...page, title, description, links, markdown: entry.body ?? "", headings, Content };
}

/** Links to files of the repository that aren't there. */
function missingFiles({ file, links }: DocsEntry): string[] {
  return links
    .filter(({ href }) => {
      const target = repositoryTarget(href, file);
      return target !== null && !inRepository(target.path);
    })
    .map(({ href }) => `${file} links to ${href}, but there is no such file.`);
}

async function readPages(): Promise<DocsEntry[]> {
  failOn(listProblems(docsPages, docsFiles()));
  const entries = new Map((await getCollection("docs")).map((entry) => [entry.id, entry]));
  const pages = await Promise.all(
    docsPages.map((page) => {
      const entry = entries.get(page.id);
      if (!entry) throw new Error(`The docs collection has no entry for ${page.file}.`);
      return readPage(page, entry);
    }),
  );
  const anchored = pages.map((page) => ({
    ...page,
    anchors: new Set(page.headings.map(({ slug }) => slug)),
  }));
  failOn([...pages.flatMap(missingFiles), ...anchorProblems(anchored)]);
  return pages;
}

let reading: Promise<DocsEntry[]> | undefined;

/**
 * Every docs page in reading order. A build reads them once.
 *
 * @throws {Error} When a listed page has no file, a file in `docs/` isn't listed, or a link leads to a file or
 * heading that doesn't exist. The message names each file.
 */
export function readDocs(): Promise<DocsEntry[]> {
  if (import.meta.env.DEV) return readPages();
  reading ??= readPages();
  return reading;
}
