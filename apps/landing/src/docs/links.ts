/** Turns a link between two files of the repository into an address on the site or on GitHub. */

/**
 * @param href The link as the file has it.
 * @param from The file it's in, from the repository root.
 * @returns `/docs/<id>/#anchor` for a docs page, a GitHub address for any other file of the repository,
 * and `href` itself when it has a scheme or is only an anchor.
 * @throws {Error} When it leaves the repository, or names a docs file that isn't published.
 */
export function siteLink(href: string, from: string): string {
  throw new Error(`Not implemented: ${href} in ${from}`);
}
