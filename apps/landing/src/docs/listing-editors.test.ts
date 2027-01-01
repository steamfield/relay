/** Runs the editors after Relay itself, the way the site's build does. */
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { remarkRelay } from "@steamfield/relay/publish";
import { expect, it } from "vitest";
import { codeBars } from "./code-bars";
import { sourceListing } from "./listing";
import { listingEditors } from "./listing-editors";

const processor = await createMarkdownProcessor({
  remarkPlugins: [sourceListing, [remarkRelay, { plain: true }], listingEditors],
  rehypePlugins: [codeBars],
  shikiConfig: { theme: "css-variables" },
});

/** What a page shows, in order: `editor`, `drawing`, `bar` for a block with one, and `code` for any other. */
async function shown(markdown: string): Promise<string[]> {
  const { code } = await processor.render(markdown);
  const parts = code.matchAll(
    /data-docs-editor|data-docs-example|<figure class="relay-figure"|(?<!<\/div>)<pre /g,
  );
  const names: Record<string, string> = {
    "data-docs-editor": "editor",
    "data-docs-example": "bar",
    "<pre ": "code",
  };
  return [...parts].map(([part]) => names[part] ?? "drawing");
}

it("puts an editor over a drawing, a bar over a file to save, and nothing over other code", async () => {
  const diagram = "```mermaid\nflowchart LR\n  a --> b\n```";
  const file = `\`\`\`\`markdown\n# Shop\n\n${diagram}\n\`\`\`\``;
  expect(await shown(`${diagram}\n\n${file}\n\n\`\`\`sh\nnpm ci\n\`\`\``)).toEqual([
    "editor",
    "drawing",
    "bar",
    "code",
  ]);
});

it("keeps every character of the source in the editor", async () => {
  const source = 'flowchart LR\n  a["Say &quot;hi&quot; & <br/> go"] --> b';
  const { code } = await processor.render(`\`\`\`mermaid\n${source}\n\`\`\``);
  const text = /<textarea[^>]*>([\s\S]*?)<\/textarea>/.exec(code)?.[1] ?? "";
  const plain = text
    .replaceAll("&#x3C;", "<")
    .replaceAll("&lt;", "<")
    .replaceAll("&#x26;", "&")
    .replaceAll("&amp;", "&");
  expect(plain).toBe(source);
});
