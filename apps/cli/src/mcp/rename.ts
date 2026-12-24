/** Renames a part in a document that a model holds. */

import { partsNamed, renamePart } from "@steamfield/relay/author";
import { compileDocument } from "@steamfield/relay/markdown";
import { choosePart } from "../core/choose-part";
import { type Answer, accepted, Refused } from "./run";

export interface Asked {
  markdown: string;
  part: string;
  new_id: string;
  line?: number | undefined;
}

export async function rename({ markdown, part, new_id, line }: Asked): Promise<Answer> {
  const document = accepted(compileDocument(markdown, { mode: "marker" }));
  const chosen = choosePart("The document", part, partsNamed(document, part), line);
  if ("part" in chosen)
    return { text: accepted(renamePart(document, chosen.part, new_id)).markdown };
  const repair =
    chosen.problem === "missing"
      ? "Write a part as its diagram’s path, a dot and its ID, such as shop.orders."
      : "Pass the line of the one you mean.";
  throw new Refused(`${chosen.message} ${repair}`);
}
