/** Puts a bar with Copy and Open in Playground over each Relay example in the docs' Markdown. */
import type { RehypePlugin } from "@astrojs/markdown-remark";
import type { Element, ElementContent } from "hast";
import { SKIP, visit } from "unist-util-visit";
import { actionsMarkup } from "../code/actions-markup.ts";
import { publishedLink } from "../code/playground-link.ts";
import { exampleName, fileOf, isExample } from "./example.ts";

const textOf = (node: ElementContent): string => {
  if (node.type === "element") return node.children.map(textOf).join("");
  return node.type === "text" ? node.value : "";
};

function withBar(code: Element, name: string, link: string): Element {
  // Astro parses raw HTML after every plugin. The types of `hast` leave it out.
  const actions = { type: "raw", value: actionsMarkup(link) } as unknown as ElementContent;
  const label: Element = {
    type: "element",
    tagName: "span",
    properties: {},
    children: [{ type: "text", value: name }],
  };
  return {
    type: "element",
    tagName: "div",
    properties: { className: ["docs-code"], dataDocsExample: "" },
    children: [
      {
        type: "element",
        tagName: "div",
        // The search index holds the page's text, and these words are on every example.
        properties: { className: ["docs-code-bar"], dataPagefindIgnore: "" },
        children: [label, actions],
      },
      code,
    ],
  };
}

/**
 * A rehype plugin that gives a bar to every highlighted block that holds a diagram. It runs in the build, so
 * the links are there without scripts. Other code gets its Copy button in the browser.
 */
export const codeBars: RehypePlugin<[]> = () => async (tree) => {
  const bars: Promise<void>[] = [];
  visit(tree, "element", (node, index, parent) => {
    if (node.tagName !== "pre" || !parent || index === undefined) return;
    const language = String(node.properties.dataLanguage);
    const text = textOf(node).trimEnd();
    if (!isExample(language, text)) return SKIP;
    bars.push(
      publishedLink(fileOf(language, text).markdown).then((link) => {
        parent.children[index] = withBar(node, exampleName(language), link);
      }),
    );
    return SKIP;
  });
  await Promise.all(bars);
};
