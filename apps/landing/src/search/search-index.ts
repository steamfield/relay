/** Writes the search index into the built site, from the docs articles and nothing else. */
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import * as pagefind from "pagefind";

/** The built docs pages. The docs home only lists them, so it isn't one. */
const DOCS_PAGES = "docs/*/index.html";

/**
 * What Markdown turns into: text, headings, lists, listings and tables. Everything else in an article is a
 * drawing, whose words are in the source above it, or a guide's demo, whose controls and editor aren't part
 * of the guide.
 */
const WRITTEN = [
  "p",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "blockquote",
  "pre",
  ".docs-code",
  ".docs-editor",
  ".docs-table",
];
const NOT_WRITTEN = `[data-docs-article] > ${WRITTEN.map((part) => `:not(${part})`).join("")}`;

/** Thrown when the search index can't be made, which stops the build. */
export class SearchIndexError extends Error {}

/**
 * Indexes the docs in a built site.
 *
 * @param site The folder with the finished pages. The index goes to `pagefind/` in it.
 * @returns How many pages the index covers.
 * @throws {SearchIndexError} When Pagefind reports an error or stops, or when there are no docs pages.
 */
export async function writeSearchIndex(site: string): Promise<number> {
  const output = `${site}/pagefind`;
  const failed = (problems: string, cause?: unknown) =>
    new SearchIndexError(`The search index ${output} couldn't be written: ${problems}`, { cause });
  const check = ({ errors }: { errors: string[] }) => {
    if (errors.length > 0) throw failed(errors.join("; "));
  };
  try {
    const created = await pagefind.createIndex({ excludeSelectors: [NOT_WRITTEN] });
    check(created);
    if (!created.index) throw failed("Pagefind made no index and gave no reason.");
    const pages = await created.index.addDirectory({ path: site, glob: DOCS_PAGES });
    check(pages);
    if (pages.page_count === 0) throw failed(`no page matches ${site}/${DOCS_PAGES}.`);
    check(await created.index.writeFiles({ outputPath: output }));
    return pages.page_count;
  } catch (error) {
    if (error instanceof SearchIndexError) throw error;
    throw failed("Pagefind stopped.", error);
  } finally {
    await pagefind.close();
  }
}

/** The Astro integration. Register it last, so it reads the finished pages. */
export function searchIndex(): AstroIntegration {
  return {
    name: "relay:search",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const pages = await writeSearchIndex(fileURLToPath(dir).replace(/\/$/, ""));
        logger.info(`${pages} docs pages are in the search index`);
      },
    },
  };
}
