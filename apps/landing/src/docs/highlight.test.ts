/** Highlights fences the way a docs page does and reads the colors back. */
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { expect, it } from "vitest";
import { relayCommands } from "./highlight";

const processor = await createMarkdownProcessor({
  shikiConfig: { theme: "css-variables", transformers: [relayCommands] },
});

/** The color and text of each piece of a one-line fence. */
async function colors(language: string, line: string) {
  const { code } = await processor.render(`\`\`\`${language}\n${line}\n\`\`\`\n`);
  const pieces = code.matchAll(/<span style="color:([^"]+)">([^<]*)<\/span>/g);
  return [...pieces].map(([, color, text]) => [color, text]);
}

it.each(["mermaid", "markdown"])(
  "gives a command its own color in a %s listing",
  async (language) => {
    expect(await colors(language, '%%@step pay "Charge"')).toEqual([
      ["var(--docs-code-command)", "%%@step"],
      ["var(--astro-code-foreground)", ' pay "Charge"'],
    ]);
  },
);

it("gives the rest of a diagram the color of ordinary code", async () => {
  expect(await colors("mermaid", "shop[Shop]")).toEqual([
    ["var(--astro-code-foreground)", "shop[Shop]"],
  ]);
});

it("leaves other languages to the highlighter", async () => {
  expect(await colors("js", "// %%@step pay")).toEqual([
    ["var(--astro-code-token-comment)", "// %%@step pay"],
  ]);
});
