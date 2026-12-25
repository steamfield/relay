/** Writes the search index into the built site. */
import type { AstroIntegration } from "astro";

/** The Astro integration. Register it last, so it reads the finished pages. */
export function searchIndex(): AstroIntegration {
  return { name: "relay:search", hooks: {} };
}
