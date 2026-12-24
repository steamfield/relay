/** A docs page as Markdown, for agents. */
import type { APIRoute } from "astro";
import { readDocs } from "../../docs/entries";
import { markdownExport } from "../../docs/exports";

export async function getStaticPaths() {
  const pages = await readDocs();
  return pages.map((page) => ({
    params: { id: page.id },
    props: { markdown: markdownExport(page) },
  }));
}

export const GET: APIRoute<{ markdown: string }> = ({ props }) =>
  new Response(props.markdown, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
