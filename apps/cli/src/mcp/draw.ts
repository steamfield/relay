/** Draws one view of a document, with everything a model needs to improve it. */

import { describe, drawView, summarize, type ThemeName } from "@steamfield/relay/author";
import { prepareDocument } from "@steamfield/relay/publish";
import { linkTo, playgroundAt } from "../core/playground";
import type { Shot } from "../platform/chrome";
import { withThemeFont } from "../platform/theme-font";
import { type Answer, accepted } from "./run";

export interface Asked {
  markdown: string;
  view?: string | undefined;
  step?: string | undefined;
  width: number;
  layout: "wide" | "phone";
  theme: ThemeName;
  mode: "light" | "dark";
}
export interface Painter {
  /** @throws {NoPicture} When there's no browser or it stopped. */
  paint: (shot: Shot, signal: AbortSignal) => Promise<Uint8Array>;
  playgroundUrl: string | undefined;
}

/** Why there's no picture, in words for the person. The rest of the answer still stands. */
export class NoPicture extends Error {}

const byHand = "To open it, paste the Markdown into Playground.";

async function linkLine(
  playgroundUrl: string | undefined,
  markdown: string,
  findings: Parameters<typeof linkTo>[2],
): Promise<string> {
  const playground = playgroundAt(playgroundUrl);
  if (!("url" in playground)) return byHand;
  const link = await linkTo(playground.url, markdown, findings);
  if (!link.ok || link.value.long) return byHand;
  return `Open it in Playground. Anyone with this link can read the diagrams and the comments in them: ${link.value.url}`;
}

async function pictureOf(paint: Painter["paint"], shot: Shot, signal: AbortSignal) {
  try {
    return { image: await paint(shot, signal) };
  } catch (error) {
    if (!(error instanceof NoPicture)) throw error;
    return { missing: `There is no picture. ${error.message}` };
  }
}

/** @param signal - Aborts when nobody is waiting for the picture any more. */
export async function draw(
  asked: Asked,
  { paint, playgroundUrl }: Painter,
  signal: AbortSignal,
): Promise<Answer> {
  const { markdown, view, step, width, mode } = asked;
  const document = accepted(
    await prepareDocument(markdown, { width, plain: "warn", theme: asked.theme }),
  );
  const summary = summarize(document);
  const findings = describe("document", summary);
  const layout = asked.layout === "phone" ? "compact" : "wide";
  const drawing = drawView(document.roots, {
    ...(view !== undefined && { view }),
    ...(step !== undefined && { step }),
    layout,
    mode,
  });
  if (!drawing.ok && (!summary.valid || !document.roots.length)) {
    // An error may be why the view or step is missing, so the model needs the findings.
    const missing = "There is no picture, because the document has a problem.";
    return { text: [findings, missing, byHand].join("\n\n"), structured: summary };
  }
  const shot = accepted(drawing);
  const html = await withThemeFont(shot.html);
  const { image, missing } = await pictureOf(paint, { ...shot, html }, signal);
  const link = summary.valid ? await linkLine(playgroundUrl, markdown, summary.findings) : byHand;
  const text = [findings, missing, link].filter(Boolean).join("\n\n");
  return { text, structured: summary, ...(image && { image }) };
}
