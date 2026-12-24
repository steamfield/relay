/** Draws one view of a document, with everything a model needs to improve it. */

import { describe, drawView, summarize } from "relay-diagrams/author";
import { prepareDocument } from "relay-diagrams/publish";
import { linkTo, playgroundAt } from "../core/playground";
import type { Shot } from "../platform/chrome";
import { type Answer, accepted } from "./run";

export interface Asked {
  markdown: string;
  view?: string | undefined;
  step?: string | undefined;
  width: number;
  layout: "wide" | "phone";
  theme: "light" | "dark";
}
export interface Painter {
  /** @throws {NoPicture} When there's no browser or it stopped. */
  paint: (shot: Shot) => Promise<Uint8Array>;
  playgroundUrl: string | undefined;
}

/** Why there's no picture, in words for the person. The rest of the answer still stands. */
export class NoPicture extends Error {}

const byHand = "To open it, paste the Markdown into Playground.";

async function linkLine(playgroundUrl: string | undefined, markdown: string): Promise<string> {
  const playground = playgroundAt(playgroundUrl);
  if (!("url" in playground)) return byHand;
  const link = await linkTo(playground.url, markdown);
  if (!link.ok || link.value.long) return byHand;
  return `Open it in Playground. Anyone with this link can read the diagrams: ${link.value.url}`;
}

async function pictureOf(paint: Painter["paint"], shot: Shot) {
  try {
    return { image: await paint(shot) };
  } catch (error) {
    if (!(error instanceof NoPicture)) throw error;
    return { missing: `There is no picture. ${error.message}` };
  }
}

export async function draw(asked: Asked, { paint, playgroundUrl }: Painter): Promise<Answer> {
  const { markdown, view, step, width, theme } = asked;
  const document = accepted(await prepareDocument(markdown, { width }));
  const summary = summarize(document);
  const findings = describe("document", summary);
  const layout = asked.layout === "phone" ? "compact" : "wide";
  const drawing = drawView(document.roots, {
    ...(view !== undefined && { view }),
    ...(step !== undefined && { step }),
    layout,
    theme,
  });
  if (!drawing.ok && !summary.valid) {
    // An error may be why the view or step is missing, so the model needs the findings.
    const missing = "There is no picture, because the document has a problem.";
    return { text: `${findings}\n\n${missing}`, structured: summary };
  }
  const { image, missing } = await pictureOf(paint, accepted(drawing));
  const link = summary.valid ? await linkLine(playgroundUrl, markdown) : byHand;
  const text = [findings, missing, link].filter(Boolean).join("\n\n");
  return { text, structured: summary, ...(image && { image }) };
}
