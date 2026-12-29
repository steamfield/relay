/** Draws one view of a document, with everything a model needs to improve it. */

import type { Diagnostic } from "@steamfield/relay";
import {
  chooseView,
  describe,
  drawView,
  type Summary,
  summarize,
  type ThemeName,
} from "@steamfield/relay/author";
import { type PreparedView, prepareDocument } from "@steamfield/relay/publish";
import { linkTo, playgroundAt } from "../core/playground";
import type { Shot } from "../platform/chrome";
import { withThemeFont } from "../platform/theme-font";
import { type Answer, accepted } from "./run";

/** The diagram, moment and appearance the client requested. */
export interface Asked {
  markdown: string;
  view?: string | undefined;
  step?: string | undefined;
  width: number;
  layout: "wide" | "phone";
  theme: ThemeName;
  mode: "light" | "dark";
}
/** The browser and link settings for a drawing. */
export interface Painter {
  /** @throws {NoPicture} When there's no browser or it stopped. */
  paint: (shot: Shot, signal: AbortSignal) => Promise<Uint8Array>;
  playgroundUrl: string | undefined;
}

/** Why there's no picture, in words for the person. The rest of the answer still stands. */
export class NoPicture extends Error {}

const byHand = "To open it, paste the Markdown into Playground.";

async function share(
  playgroundUrl: string | undefined,
  markdown: string,
  summary: Summary,
  view: PreparedView,
  step?: string,
) {
  if (!summary.valid) return undefined;
  const playground = playgroundAt(playgroundUrl);
  if (!("url" in playground)) return undefined;
  const link = await linkTo(playground.url, markdown, summary.findings, { view, step });
  if (!link.ok || link.value.long) return undefined;
  return link.value.url;
}

async function pictureOf(paint: Painter["paint"], shot: Shot, signal: AbortSignal) {
  try {
    return { image: await paint(shot, signal) };
  } catch (error) {
    if (!(error instanceof NoPicture)) throw error;
    return { missing: `There is no picture. ${error.message}` };
  }
}

function undrawn(summary: Summary, diagnostics: Diagnostic[]): Answer {
  const prose = !summary.diagrams.length && !summary.findings.length && !summary.skipped.length;
  const missing = "There is no picture, because the document has a problem.";
  const reason = diagnostics.map(({ message, repair }) => `${message} ${repair}`).join("\n");
  return {
    text: [describe("document", summary), prose ? missing : reason, byHand].join("\n\n"),
    structured: summary,
    ...(!prose && { isError: true }),
  };
}

/**
 * Draws the selected view and links to the same moment in Playground.
 * @param signal - Aborts when nobody is waiting for the picture any more.
 * @throws {Refused} When the document or the requested view or step cannot be read.
 */
export async function draw(
  asked: Asked,
  { paint, playgroundUrl }: Painter,
  signal: AbortSignal,
): Promise<Answer> {
  const { markdown, view, step, width, mode, layout } = asked;
  const document = accepted(
    await prepareDocument(markdown, { width, plain: "warn", theme: asked.theme }),
  );
  const summary = summarize(document);
  const chosen = chooseView(document.roots, { view, step });
  if (!chosen.ok && (!summary.valid || summary.skipped.length))
    return undrawn(summary, chosen.diagnostics);
  const selected = accepted(chosen);
  const drawing = drawView(document.roots, {
    view,
    step,
    layout: layout === "phone" ? "compact" : "wide",
    mode,
  });
  if (!drawing.ok) return undrawn(summary, drawing.diagnostics);
  const shot = drawing.value;
  const html = await withThemeFont(shot.html);
  const { image, missing } = await pictureOf(paint, { ...shot, html }, signal);
  const link = await share(playgroundUrl, markdown, summary, selected, step);
  const address = link
    ? `Open it in Playground. Anyone with this link can read the diagrams and the comments in them: ${link}`
    : byHand;
  const text = [describe("document", summary), missing, address].filter(Boolean).join("\n\n");
  const picture = {
    view: selected.scene.path,
    line: selected.range.line,
    ...(step && { step }),
    layout,
    drawn: !!image,
  };
  return {
    text,
    structured: { ...summary, picture, ...(link && { link }) },
    ...(image && { image }),
  };
}
