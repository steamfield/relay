/** Makes the source above each drawing in the docs an editor, which `startExample` connects to the drawing. */
import type { Code, Html, Root } from "mdast";
import { visit } from "unist-util-visit";
import { CONTROL } from "../code/actions-markup.ts";
import { publishedLink } from "../code/playground-link.ts";
import { editorMarkup, FRAME } from "../live/editor-markup.ts";
import { exampleName, fileOf } from "./example.ts";

const RESET = `<button type="button" data-live-reset hidden class="${CONTROL}">Reset</button>`;

async function editorOf({ lang, value }: Code, id: string): Promise<Html> {
  const language = lang ?? "";
  const editor = editorMarkup({
    id,
    name: exampleName(language),
    lines: value.split("\n"),
    link: await publishedLink(fileOf(language, value).markdown),
    controls: RESET,
    readonly: true,
  });
  return {
    type: "html",
    value: `<div data-docs-editor data-language="${language}" class="docs-editor ${FRAME}">${editor}</div>`,
  };
}

/**
 * A remark plugin that replaces what `sourceListing` put above each drawing. Only its listings have no
 * `position`. The source of every other block stays as its author wrote it.
 */
export function listingEditors(): (tree: Root) => Promise<void> {
  return async (tree) => {
    const editors: Promise<void>[] = [];
    visit(tree, "code", (node, index, parent) => {
      if (node.position || !parent || index === undefined) return;
      editors.push(
        editorOf(node, `live-${editors.length}`).then((editor) => {
          parent.children[index] = editor;
        }),
      );
    });
    await Promise.all(editors);
  };
}
