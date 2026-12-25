/**
 * Saves Mermaid's own drawings of the examples, in its default and dark themes, for the sections that
 * show them. Run it by hand after changing an example: `npm run mermaid`. The checkout uses the
 * last Mermaid 12, 12.4.1, and the payment 13.0.0. Both come from `npm pack`.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), "relay-mermaid-"));

function packed(version) {
  const folder = join(temporary, version);
  mkdirSync(folder);
  const options = { cwd: folder, encoding: "utf8" };
  const archive = execFileSync("npm", ["pack", `mermaid@${version}`, "--silent"], options).trim();
  execFileSync("tar", ["-xzf", archive], options);
  return join(folder, "package/dist/mermaid.min.js");
}

/**
 * Draws one diagram of an example in both themes. `diagram` is its place in the file, from 0, and
 * `name` starts the names of the two files.
 */
async function save(browser, { example, diagram = 0, name = example, id, library }) {
  const markdown = await readFile(at(`../src/diagrams/${example}.md`), "utf8");
  const source = [...markdown.matchAll(/```mermaid\n([\s\S]*?)```/g)][diagram]?.[1];
  if (!source) throw new Error(`${example}.md has no Mermaid block number ${diagram + 1}.`);
  const page = await browser.newPage();
  await page.addScriptTag({ path: library });
  for (const [suffix, look] of [
    ["", {}],
    [".dark", { theme: "dark" }],
  ]) {
    const svg = await page.evaluate(
      async ({ id, text, look }) => {
        const { mermaid } = globalThis;
        mermaid.initialize({ startOnLoad: false, ...look });
        return (await mermaid.render(id, text)).svg;
      },
      { id, text: source, look },
    );
    await writeFile(at(`../src/diagrams/${name}.mermaid${suffix}.svg`), `${svg}\n`);
  }
  await page.close();
}

const browser = await chromium.launch();
try {
  const library = packed("12.4.1");
  for (const example of ["checkout", "checkout-colors"])
    await save(browser, { example, id: "mermaid-checkout", library });
  await save(browser, {
    example: "checkout-colors",
    diagram: 1,
    name: "checkout-payments",
    id: "mermaid-checkout-payments",
    library,
  });
  await save(browser, { example: "payment", id: "mermaid-payment", library: packed("13.0.0") });
} finally {
  await browser.close();
  await rm(temporary, { recursive: true, force: true });
}
