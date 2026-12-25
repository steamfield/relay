/** Reads pages with the site's own plugins, so the exports get what a build gives them. */
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { expect, it } from "vitest";
import { type DocsText, llmsFull, llmsIndex, markdownExport } from "./exports";
import { pageFrontmatter } from "./page-frontmatter";
import { publishedLinks } from "./page-links";
import { pageText } from "./page-text";
import type { DocsPage } from "./pages";

const processor = await createMarkdownProcessor({
  remarkPlugins: [pageText, [publishedLinks, { root: "/repository" }]],
  smartypants: false,
});

const render: DocsPage = { id: "render", file: "docs/render.md", label: "Node", group: "Use it" };
const limits: DocsPage = {
  id: "limits",
  file: "docs/limits.md",
  label: "Limits",
  group: "Reference",
};

async function read(page: DocsPage, markdown: string): Promise<DocsText> {
  const { metadata } = await processor.render(markdown, {
    fileURL: new URL(`file:///repository/${page.file}`),
  });
  return { ...page, ...pageFrontmatter(metadata.frontmatter), markdown };
}

it("makes every link of an exported page absolute and changes nothing else", async () => {
  const page = await read(
    render,
    `# Draw an SVG

See [\`publish.md\`](publish.md#a-build "Publish") or [below](#sizes), and <https://example.com/a>.

\`\`\`md
[not a link](publish.md)
\`\`\`

| Where | What |
| --- | --- |
| [Design](../DESIGN.md) | \`[code](limits.md)\` |

[limits]: limits.md
Read [the limits][limits].
`,
  );
  expect(markdownExport(page)).toBe(`# Draw an SVG

See [\`publish.md\`](https://relay.steamfield.io/docs/publish/#a-build "Publish") or [below](https://relay.steamfield.io/docs/render/#sizes), and <https://example.com/a>.

\`\`\`md
[not a link](publish.md)
\`\`\`

| Where | What |
| --- | --- |
| [Design](https://github.com/steamfield/relay/blob/main/DESIGN.md) | \`[code](limits.md)\` |

[limits]: https://relay.steamfield.io/docs/limits/
Read [the limits][limits].
`);
});

it("lists every page by group for agents, with its Markdown address", async () => {
  const pages = [
    await read(render, "# Draw an `SVG`\n\nTurn *one* diagram into a file.\n"),
    await read(limits, "# Limits\n\nHow much one\ndiagram holds.\n"),
  ];
  expect(llmsIndex(pages)).toBe(`# Relay

> Relay makes Mermaid diagrams well designed, interactive and animated. You write them in Markdown, with a few extra lines for the animation.

Install it with \`npm install @steamfield/relay\`. The source is at https://github.com/steamfield/relay.

## Use it

- [Draw an SVG](https://relay.steamfield.io/docs/render.md): Turn one diagram into a file.

## Reference

- [Limits](https://relay.steamfield.io/docs/limits.md): How much one diagram holds.
`);
});

it("puts the pages one after another in the full export", async () => {
  const pages = [
    await read(render, "# Draw\n\nSee [limits](limits.md)."),
    await read(limits, "# Limits\n\nSixty parts.\n"),
  ];
  expect(llmsFull(pages)).toBe(
    "# Draw\n\nSee [limits](https://relay.steamfield.io/docs/limits/).\n\n# Limits\n\nSixty parts.\n",
  );
});

it("changes a link's address and leaves a title that repeats it", async () => {
  const page = await read(render, '# Draw\n\nSee [limits.md](limits.md "See limits.md").');
  expect(markdownExport(page)).toBe(
    '# Draw\n\nSee [limits.md](https://relay.steamfield.io/docs/limits/ "See limits.md").\n',
  );
});
