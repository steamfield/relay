/**
 * Checks a Markdown file the way its author needs, for work inside this repository.
 *
 *   npm run diagrams -- <file.md> [--width <px>] [--out <folder>] [--phone]
 *
 * --out writes every view on one page, index.html, and a PNG of each view beside it. --phone draws
 * them as a phone shows them. Exits 1 when the file has errors. The published command is planned in
 * Plans/agent-tools.md.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { describe, renderSheet, summarize } from "relay-diagrams/author";
import { prepareDocument } from "relay-diagrams/publish";

const USAGE =
  "npm run diagrams -- <file.md> [--width <px>] [--out <folder>] [--phone]";

function valueOf(result) {
  if (!result.ok) throw new Error(result.diagnostics[0].message);
  return result.value;
}

async function photograph(pictures, folder) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const { name, html, width, height } of pictures) {
      await page.setViewportSize({ width, height });
      await page.setContent(html);
      await page.screenshot({ path: join(folder, name) });
    }
  } finally {
    await browser.close();
  }
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    width: { type: "string", default: "1088" },
    out: { type: "string" },
    phone: { type: "boolean", default: false },
  },
});
const [file] = positionals;
if (!file) throw new Error("Name a Markdown file. " + USAGE);
if (values.phone && !values.out)
  throw new Error("--phone needs a folder for its pictures. " + USAGE);

const column = Number(values.width);
const publication = valueOf(
  await prepareDocument(await readFile(file, "utf8"), { width: column }),
);
const summary = summarize(publication);
console.log(describe(file, summary));
if (!summary.valid) process.exitCode = 1;

if (values.out) {
  const sheet = valueOf(
    renderSheet(publication.roots, {
      layout: values.phone ? "compact" : "wide",
      column,
    }),
  );
  await mkdir(values.out, { recursive: true });
  await writeFile(join(values.out, "index.html"), sheet.html);
  await photograph(sheet.pictures, values.out);
  console.log("\n" + values.out);
}
