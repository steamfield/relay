/**
 * Which guide holds a live example that isn't a Mermaid fence, and where in its text it stands. The guide
 * marks the place with a comment, which GitHub and npm leave out.
 */

/** Each guide's demo, by the page's id. */
const demos = { colors: "colors", themes: "themes", reader: "reader", agents: "agent" } as const;

export type DemoName = (typeof demos)[keyof typeof demos];

const MARK = /<!--\s*demo:\s*([^\s>]*)\s*-->/g;

/** The demo a page holds, if it has one. */
export const demoOf = (page: string): DemoName | undefined =>
  Object.hasOwn(demos, page) ? demos[page as keyof typeof demos] : undefined;

/**
 * Splits a page's HTML at the comment for its demo.
 *
 * @param page The page's id, which the message of an error names.
 * @returns The HTML before and after the demo. A page without one is all before.
 * @throws {Error} When the page has a comment and no demo, a demo and no comment, two comments, or a comment
 * that names another demo.
 */
export function splitAtDemo(html: string, page: string): { before: string; after: string } {
  const marks = [...html.matchAll(MARK)];
  const demo = demoOf(page);
  const [mark] = marks;
  if (!demo && !mark) return { before: html, after: "" };
  if (!demo)
    throw new Error(
      `The "${page}" guide has a comment for a demo, and src/docs/demos.ts lists none.`,
    );
  if (!mark || marks.length > 1)
    throw new Error(
      `The "${page}" guide needs one <!-- demo: ${demo} --> comment, and it has ${marks.length}.`,
    );
  if (mark[1] !== demo)
    throw new Error(`The "${page}" guide asks for the demo "${mark[1]}". Its demo is "${demo}".`);
  return { before: html.slice(0, mark.index), after: html.slice(mark.index + mark[0].length) };
}
