/**
 * Loads Pagefind and asks it questions. The build writes its code and the index to `/pagefind/`, outside
 * Vite's files, so `astro dev` has no search.
 */
import { type FoundPage, foundPage } from "./found-page";

const FOLDER = "/pagefind/";
/** How long the reader has to stop typing before a search starts, in milliseconds. */
const PAUSE = 120;
/** How many words of a section are shown around the ones found. */
const EXCERPT_WORDS = 18;

/** One section of a page that matched, or the page's opening when its address has no `#`. */
export type PagefindSection = {
  title: string;
  url: string;
  /** Escaped text with the words found in `<mark>`. */
  excerpt: string;
  weighted_locations: readonly { balanced_score: number }[];
};

/** What Pagefind knows about a page that matched. */
export type PagefindPage = {
  url: string;
  meta: { title?: string };
  sub_results: readonly PagefindSection[];
};

/** The parts of Pagefind's own interface used here. It publishes no types for the browser. */
type Pagefind = {
  filters: () => Promise<unknown>;
  debouncedSearch: (query: string, options: object, pause: number) => Promise<Matches | null>;
  search: (query: string) => Promise<Matches>;
};
type Matches = { results: readonly { data: () => Promise<PagefindPage> }[] };
type PagefindModule = {
  createInstance: (options: {
    noWorker: boolean;
    excerptLength: number;
    excerptEllipsis: string;
  }) => Pagefind;
};

/** The search index, loaded. */
export type DocsIndex = {
  /**
   * The pages that match, best first, or `null` when a newer question came before this one was asked.
   * @throws {Error} When a piece of the index doesn't arrive.
   */
  find: (query: string) => Promise<FoundPage[] | null>;
};

let attempts = 0;

/**
 * Loads Pagefind and its index.
 * @throws {Error} When either doesn't arrive.
 */
export async function openDocsIndex(): Promise<DocsIndex> {
  attempts += 1;
  // Some browsers remember that a module failed to load, so another attempt needs another address.
  const again = attempts > 1 ? `?attempt=${attempts}` : "";
  const module: PagefindModule = await import(/* @vite-ignore */ `${FOLDER}pagefind.js${again}`);
  const pagefind = module.createInstance({
    // Twelve pages take no time to search, and a worker is one more file to wait for.
    noWorker: true,
    excerptLength: EXCERPT_WORDS,
    excerptEllipsis: "…",
  });
  // The docs have no filters. The call answers once the index is there, or fails when it can't be.
  await pagefind.filters();
  return { find: (query) => findPages(pagefind, query) };
}

/** Pagefind leaves symbols out of the words it indexes and not out of a query, so `<br/>` would find nothing. */
const wordsIn = (query: string) => query.replace(/\p{S}/gu, " ");

async function findPages(pagefind: Pagefind, text: string): Promise<FoundPage[] | null> {
  const query = wordsIn(text);
  const matches = await pagefind.debouncedSearch(query, {}, PAUSE);
  if (!matches) return null;
  const { results } = matches.results.length > 0 ? matches : await searchAgain(pagefind, query);
  // Each page is read as soon as it arrives, because the next search changes the object Pagefind returned.
  return Promise.all(results.map(async ({ data }) => foundPage(await data())));
}

/**
 * Makes sure that nothing found means nothing is there. When a piece of the index doesn't arrive, Pagefind
 * finds nothing and doesn't say why, and it asks for that piece again in the next search.
 */
async function searchAgain(pagefind: Pagefind, query: string): Promise<Matches> {
  const entry = `${FOLDER}pagefind-entry.json`;
  const { ok, status } = await fetch(entry, { cache: "no-store" });
  if (!ok) throw new Error(`${entry} answered ${status}.`);
  return pagefind.search(query);
}
