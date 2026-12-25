/** Turns what Pagefind knows about a matching page into what the dialog lists: the page, then its best sections. */
import { readMarkedText, splitRuns, type TextRun } from "./marked-text";
import type { PagefindPage, PagefindSection } from "./pagefind";

/** The most sections listed under a page. A common word is in nearly all of them. */
const SECTIONS_PER_PAGE = 3;

/** A place in the docs to go to. The excerpt is empty when only the title says why it matched. */
export type FoundPlace = { href: string; title: TextRun[]; excerpt: TextRun[] };

/** A page that matched, with its best sections first. */
export type FoundPage = FoundPlace & { name: string; sections: FoundPlace[] };

const score = ({ weighted_locations }: PagefindSection) =>
  weighted_locations.reduce((sum, { balanced_score }) => sum + balanced_score, 0);

/** Pagefind starts a section's text with its heading and a period. The title takes those words, marks included. */
function placeOf(section: PagefindSection): FoundPlace {
  const { title, url: href } = section;
  const runs = readMarkedText(section.excerpt);
  const text = runs.map((run) => run.text).join("");
  if (!text.startsWith(title))
    return { href, title: [{ text: title, found: false }], excerpt: runs };
  const [heading, rest] = splitRuns(runs, title.length);
  const start = /^[\s.]*/.exec(text.slice(title.length))?.[0].length ?? 0;
  return { href, title: heading, excerpt: splitRuns(rest, start)[1] };
}

/** The page itself always comes first, also when only its sections matched. */
export function foundPage({ url, meta, sub_results }: PagefindPage): FoundPage {
  const name = meta.title ?? url;
  const itself = sub_results.find((section) => section.url === url);
  const place = itself
    ? placeOf(itself)
    : { href: url, title: [{ text: name, found: false }], excerpt: [] };
  const sections = sub_results
    .filter((section) => section !== itself)
    .sort((a, b) => score(b) - score(a))
    .slice(0, SECTIONS_PER_PAGE)
    .map(placeOf);
  return { ...place, name, sections };
}
