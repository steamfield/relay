/** Shows a diagram's source above the drawing Relay makes of it. */
import { compileDocument } from "@steamfield/relay/markdown";
import type { Code, Root } from "mdast";
import { SKIP, visit } from "unist-util-visit";

/**
 * One listing for the fences of one figure. A single diagram shows only its own lines. Connected diagrams
 * keep their fences, because where one ends and the next starts is what joins them.
 */
function listingOf(fences: readonly Code[]): Code {
  const [first] = fences;
  if (fences.length === 1 && first) return { type: "code", lang: "mermaid", value: first.value };
  const value = fences.map((fence) => `\`\`\`mermaid\n${fence.value}\n\`\`\``).join("\n\n");
  return { type: "code", lang: "markdown", value };
}

/**
 * The figures Relay will draw, each as the offsets of its fences. A document it can't read has none, and
 * `remarkRelay` then fails the build with the reason.
 */
function figureFences(markdown: string): number[][] {
  const compiled = compileDocument(markdown, { host: "remark", mode: "plain" });
  if (!compiled.ok) return [];
  return compiled.value.roots.map(({ views }) => [
    ...new Set(views.map(({ fence }) => fence.start)),
  ]);
}

/**
 * A remark plugin that puts one listing above each run of connected `mermaid` fences, holding the
 * source of them all. It runs before `remarkRelay`, which replaces the fences. The listing has no
 * `position`, because that's how `remarkRelay` finds a fence.
 */
export function sourceListing(): (tree: Root, file: { toString(): string }) => void {
  return (tree, file) => {
    const fences = new Map<number, Code>();
    visit(tree, "code", (node) => {
      const start = node.position?.start.offset;
      if (start !== undefined) fences.set(start, node);
    });
    const listings = new Map<Code, Code>();
    for (const starts of figureFences(String(file))) {
      const drawn = starts.flatMap((start) => fences.get(start) ?? []);
      if (drawn[0]) listings.set(drawn[0], listingOf(drawn));
    }
    visit(tree, "code", (node, index, parent) => {
      const listing = listings.get(node);
      if (!listing || !parent || index === undefined) return;
      parent.children.splice(index, 0, listing);
      return [SKIP, index + 2];
    });
  };
}
