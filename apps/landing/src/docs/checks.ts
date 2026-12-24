/** Finds what's wrong with the docs as a whole, which no page can see by itself. */
import { site } from "../site.ts";
import type { DocsText } from "./exports.ts";
import { repositoryTarget } from "./links.ts";
import type { DocsPage } from "./pages.ts";

/**
 * Compares the list of pages with the files in `docs/`.
 *
 * @param pages The list.
 * @param files Every Markdown file in `docs/`, and every other listed file that exists, from the repository root.
 * @returns One sentence for each file that is missing or not listed.
 */
export function listProblems(pages: readonly DocsPage[], files: readonly string[]): string[] {
  const listed = pages.map(({ file }) => file);
  const missing = listed.filter((file) => !files.includes(file));
  const unlisted = files.filter((file) => !listed.includes(file));
  return [
    ...missing.map((file) => `src/docs/pages.ts lists ${file}, but there is no such file.`),
    ...unlisted.map((file) => `${file} isn't in src/docs/pages.ts, so nobody could find it.`),
  ];
}

/**
 * Finds links to files of the repository that aren't there.
 *
 * @param exists Says whether a path, counted from the repository root, leads to something.
 * @returns One sentence for each such link.
 */
export function missingFileProblems(
  pages: readonly Pick<DocsText, "file" | "links">[],
  exists: (path: string) => boolean,
): string[] {
  return pages.flatMap(({ file, links }) =>
    links.flatMap(({ href }) => {
      const target = repositoryTarget(href, file);
      if (target === null || exists(target.path)) return [];
      return [`${file} links to ${href}, but there is no such file.`];
    }),
  );
}

/** A page with the anchors its headings have. */
export type AnchoredPage = Pick<DocsText, "id" | "file" | "links"> & {
  anchors: ReadonlySet<string>;
};

/** Returns one sentence for each link to an anchor that its docs page doesn't have. */
export function anchorProblems(pages: readonly AnchoredPage[]): string[] {
  const anchorsAt = new Map(pages.map(({ id, anchors }) => [`${site.docs}${id}/`, anchors]));
  return pages.flatMap(({ id, file, links }) =>
    links.flatMap(({ href, address }) => {
      const { origin, pathname, hash } = new URL(address, `${site.url}${site.docs}${id}/`);
      const anchors = origin === site.url ? anchorsAt.get(pathname) : undefined;
      if (!anchors || !hash || anchors.has(decodeURIComponent(hash.slice(1)))) return [];
      return [`${file} links to ${href}, but that page has no heading for ${hash}.`];
    }),
  );
}
