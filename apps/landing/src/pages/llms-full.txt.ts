/** All of the docs in one file, for agents. */
import type { APIRoute } from "astro";
import { readDocs } from "../docs/entries";
import { llmsFull } from "../docs/exports";

export const GET: APIRoute = async () => new Response(llmsFull(await readDocs()));
