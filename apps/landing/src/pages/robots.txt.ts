/** Lets every crawler in and tells it where the sitemap is. */
import type { APIRoute } from "astro";
import { site } from "../site";

export const GET: APIRoute = () =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap-index.xml\n`);
