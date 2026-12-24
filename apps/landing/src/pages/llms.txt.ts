/** The docs' index for agents, as llmstxt.org describes it. */
import type { APIRoute } from "astro";
import { readDocs } from "../docs/entries";
import { llmsIndex } from "../docs/exports";

export const GET: APIRoute = async () => new Response(llmsIndex(await readDocs()));
