/** Renames a part in a document that a model holds. */

import { partsNamed, renamePart } from "@steamfield/relay/author";
import { compileDocument } from "@steamfield/relay/markdown";
import { adviseRename, choosePart } from "../core/choose-part";
import { type Answer, accepted, Refused } from "./run";

export interface Asked {
  markdown: string;
  part: string;
  new_id: string;
  line?: number | undefined;
}

/**
 * Returns the document with one part renamed.
 * @throws {Refused} When the document has an error, no single part matches, or the new ID can’t be used.
 */
export async function rename({ markdown, part, new_id, line }: Asked): Promise<Answer> {
  const document = accepted(compileDocument(markdown, { mode: "warn" }));
  const chosen = choosePart("The document", part, partsNamed(document, part), line);
  if ("part" in chosen)
    return { text: accepted(renamePart(document, chosen.part, new_id)).markdown };
  const { problem, message } = chosen;
  if (problem === "unclear") throw new Refused(`${message} Pass the line of the one you mean.`);
  const advice = await adviseRename(document, part, "Pass line", line);
  if ("error" in advice) return accepted({ ok: false, diagnostics: [advice.error] });
  throw new Refused(`${message} ${advice.repair}`);
}
