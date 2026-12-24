/** Turns a link between two files of the repository into an address on the site or on GitHub. */
import { posix } from "node:path";
import { site } from "../site.ts";
import { docsPages, unpublishedFiles } from "./pages.ts";

/** Where in the repository a link leads. */
export type RepositoryTarget = {
  /** From the repository root. A folder ends with `/`, and the root itself is empty. */
  path: string;
  /** With its `#`, or empty. */
  anchor: string;
};

const HAS_SCHEME = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

/**
 * The file or folder a link names, or `null` when it leads to another site or stays on its own page.
 *
 * @param href The link as the file has it. One that starts with `/` starts at the repository root, as on GitHub.
 * @param from The file it's in, from the repository root.
 * @throws {Error} When it leaves the repository.
 */
export function repositoryTarget(href: string, from: string): RepositoryTarget | null {
  if (HAS_SCHEME.test(href) || href.startsWith("#")) return null;
  const [name = "", fragment] = href.split("#", 2);
  const written = decodeURI(name);
  const path = written.startsWith("/")
    ? posix.normalize(written).slice(1)
    : posix.join(posix.dirname(from), written);
  if (path === ".." || path.startsWith("../"))
    throw new Error(`${from} links to ${href}, which is outside the repository.`);
  const anchor = fragment ? `#${fragment}` : "";
  return { path: path.replace(/^\.?\/?$/, ""), anchor };
}

function githubAddress({ path, anchor }: RepositoryTarget): string {
  const isFolder = path === "" || path.endsWith("/");
  const view = isFolder ? "tree" : "blob";
  return `${site.repo}/${view}/main/${encodeURI(path)}`.replace(/\/$/, "") + anchor;
}

/**
 * The address a link gets when its file is published.
 *
 * @param href The link as the file has it.
 * @param from The file it's in, from the repository root.
 * @returns `/docs/<id>/#anchor` for a docs page, a GitHub address for any other file of the repository,
 * and `href` itself when it has a scheme or is only an anchor.
 * @throws {Error} When it leaves the repository, or names a docs file that isn't published.
 */
export function siteLink(href: string, from: string): string {
  const target = repositoryTarget(href, from);
  if (!target) return href;
  const page = docsPages.find(({ file }) => file === target.path);
  if (page) return `${site.docs}${page.id}/${target.anchor}`;
  const isDocsFile = target.path.startsWith("docs/") && !target.path.endsWith("/");
  if (isDocsFile && !unpublishedFiles.includes(target.path))
    throw new Error(
      `${from} links to ${href}, but ${target.path} isn't published. Add it to src/docs/pages.ts or change the link.`,
    );
  return githubAddress(target);
}
