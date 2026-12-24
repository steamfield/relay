/** The docs pages, read from the repository this app is in. */

import { defineCollection } from "astro:content";
import type { Loader } from "astro/loaders";
import { glob } from "astro/loaders";
import { docsPages } from "./docs/pages.ts";

const files = glob({
  base: "../..",
  pattern: docsPages.map(({ file }) => file),
  generateId: ({ entry }) => docsPages.find(({ file }) => file === entry)?.id ?? entry,
});

/**
 * Draws every page again in each build. Astro would keep a page until its file changes, and miss a change
 * to Relay or to the plugins that draw it.
 */
const freshFiles: Loader = {
  name: "docs",
  load: async (context) => {
    context.store.clear();
    await files.load(context);
  },
};

export const collections = { docs: defineCollection({ loader: freshFiles }) };
