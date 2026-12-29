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

const inWords = (diagnostics: Diagnostic[]) =>
  diagnostics.map(({ message, repair }) => `${message} ${repair}`).join("\n");

const byHand = "To open it, paste the Markdown into Playground.";

/** Returns an address for the view and step, or why there isn't one. An invalid document's findings already say. */
async function share(
  playgroundUrl: string | undefined,
  markdown: string,
  summary: Summary,
  view: PreparedView,
  step?: string,
): Promise<{ url?: string; reason?: string }> {
  if (!summary.valid) return {};
  const playground = playgroundAt(playgroundUrl);
  if (!("url" in playground)) return { reason: `${playground.message} ${playground.repair}` };
  const link = await linkTo(playground.url, markdown, summary.findings, { view, step });
  if (!link.ok) return { reason: inWords(link.diagnostics) };
  const { url, long, length } = link.value;
  if (long)
    return { reason: `A link would have ${length} characters, and some chat apps cut long links.` };
  return { url };
}

async function pictureOf(paint: Painter["paint"], shot: Shot, signal: AbortSignal) {
  try {
    return { image: await paint(shot, signal) };
  } catch (error) {
    if (!(error instanceof NoPicture)) throw error;
    return { missing: `There is no picture. ${error.message}` };
  }
}

/** Reports a document without a picture. It's an error, unless the document is only prose with nothing to draw. */
function undrawn(summary: Summary, diagnostics: Diagnostic[]): Answer {
  const prose = !summary.diagrams.length && !summary.findings.length && !summary.skipped.length;
  const missing = "There is no picture, because the document has a problem.";
  return {
    text: [describe("document", summary), prose ? missing : inWords(diagnostics), byHand].join(
      "\n\n",
    ),
    structured: summary,
    ...(!prose && { isError: true }),
  };
}

/** Puts what was drawn, where it is and what check says into one answer. */
function drawn(
  summary: Summary,
  picture: { view: string; line: number; step?: string; layout: Asked["layout"] },
  { image, missing }: { image?: Uint8Array; missing?: string },
  { url, reason }: { url?: string; reason?: string },
): Answer {
  const address = url
    ? `Open it in Playground. Anyone with this link can read the diagrams and the comments in them: ${url}`
    : [reason, byHand].filter(Boolean).join(" ");
  return {
    text: [describe("document", summary), missing, address].filter(Boolean).join("\n\n"),
    structured: {
      ...summary,
      picture: { ...picture, drawn: !!image },
      ...(url && { link: url }),
    },
    ...(image && { image }),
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
  const painted = await pictureOf(paint, { ...shot, html }, signal);
  const link = await share(playgroundUrl, markdown, summary, selected, step);
  const picture = {
    view: selected.scene.path,
    line: selected.range.line,
    ...(step && { step }),
    layout,
  };
  return drawn(summary, picture, painted, link);
}
