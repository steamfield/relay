import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { expect, it } from "vitest";
import { pageText, shortDescription } from "./page-text";

const processor = await createMarkdownProcessor({ remarkPlugins: [pageText] });
const fileURL = new URL("file:///repository/docs/colors.md");

it("takes the title out of the page, because the layout prints it", async () => {
  const { code, metadata } = await processor.render("# Use `your` colors\n\nA *short* text.\n", {
    fileURL,
  });
  expect(code).toBe("<p>A <em>short</em> text.</p>");
  expect(metadata.frontmatter).toEqual({
    title: "Use your colors",
    description: "A short text.",
  });
});

it.each([
  ["has no title", "A paragraph.\n\n## Later\n", /open with one `# Title`/],
  [
    "has no paragraph under its title",
    "# Colors\n\n## First\n",
    /needs a paragraph under its title/,
  ],
  ["is empty", "", /open with one `# Title`/],
])("fails a page that %s, and names the file", async (_problem, markdown, message) => {
  const rendering = processor.render(markdown, { fileURL });
  await expect(rendering).rejects.toThrow(message);
  await expect(rendering).rejects.toThrow("/repository/docs/colors.md");
});

const filler = "word ".repeat(30).trim();

it.each([
  ["keeps 160 characters", "a".repeat(160), "a".repeat(160)],
  [
    "ends after the last whole sentence that fits",
    `One. Two v1.2 here. ${filler}.`,
    "One. Two v1.2 here.",
  ],
  [
    "ends after a whole word when no sentence fits",
    `${filler} and more words`,
    `${filler} and more…`,
  ],
])("%s", (_rule, paragraph, description) => {
  expect(shortDescription(paragraph)).toBe(description);
});
