import { fileURLToPath } from "node:url";
import { unified } from "@astrojs/markdown-remark";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { remarkRelay } from "@steamfield/relay/publish";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { codeBars } from "./src/docs/code-bars.ts";
import { relayCommands } from "./src/docs/highlight.ts";
import { sourceListing } from "./src/docs/listing.ts";
import { listingEditors } from "./src/docs/listing-editors.ts";
import { publishedLinks } from "./src/docs/page-links.ts";
import { pageText } from "./src/docs/page-text.ts";
import { tableBoxes } from "./src/docs/table-box.ts";
import { searchIndex } from "./src/search/search-index.ts";
import { site } from "./src/site.ts";
import { relayTheme } from "./src/styles/relay-theme.ts";

const repo = fileURLToPath(new URL("../..", import.meta.url));

/** The widest the docs' article gets, in pixels. DocsLayout sets it as 48rem. */
const ARTICLE_WIDTH = 768;

export default defineConfig({
  site: site.url,
  output: "static",
  trailingSlash: "always",
  build: { format: "directory" },
  cacheDir: "./.astro-cache",
  integrations: [react(), sitemap(), searchIndex()],
  markdown: {
    // Relay is a remark plugin, and Astro's default processor doesn't run those. Without an `instanceId`
    // Relay names a document's figures after its text, so no two pages share an id.
    processor: unified({
      remarkPlugins: [
        pageText,
        [publishedLinks, { root: repo }],
        sourceListing,
        [remarkRelay, { plain: true, mode: "auto", width: ARTICLE_WIDTH }],
        listingEditors,
      ],
      rehypePlugins: [tableBoxes, codeBars],
      // The pages show what an author types, quotes and dashes included.
      smartypants: false,
    }),
    shikiConfig: { theme: "css-variables", transformers: [relayCommands] },
  },
  vite: {
    cacheDir: "./.vite-cache",
    plugins: [relayTheme(), tailwind()],
    // The library is linked from the repository root, outside this app.
    server: { fs: { allow: [repo] } },
  },
});
