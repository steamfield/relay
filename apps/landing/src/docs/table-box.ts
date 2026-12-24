/** Gives each table a box of its own to scroll in, so a wide one never widens the page. */
import type { RehypePlugin } from "@astrojs/markdown-remark";
import type { Element } from "hast";
import { SKIP, visit } from "unist-util-visit";

function boxed(table: Element): Element {
  return {
    type: "element",
    tagName: "div",
    // The keyboard can only scroll what it can reach.
    properties: { className: ["docs-table"], role: "group", ariaLabel: "Table", tabIndex: 0 },
    children: [table],
  };
}

/** A rehype plugin that wraps every Markdown table. Tables inside a drawing's text are Relay's own. */
export const tableBoxes: RehypePlugin<[]> = () => (tree) => {
  visit(tree, "element", (node, index, parent) => {
    if (["figure", "section"].includes(node.tagName)) return SKIP;
    if (node.tagName !== "table" || !parent || index === undefined) return;
    parent.children[index] = boxed(node);
    return SKIP;
  });
};
