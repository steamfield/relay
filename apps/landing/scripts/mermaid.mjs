/**
 * Saves Mermaid's own drawings of the examples, in its default and dark themes, for the sections that
 * show them. Run it by hand after changing an example: `npm run mermaid`. The checkout uses the
 * Mermaid version the pilot pins, and the payment 13.0.0, which it gets with `npm pack`.
 */
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const pinned = at("../../../pilot/tools/node_modules/mermaid/dist/mermaid.min.js");
const temporary = await mkdtemp(join(tmpdir(), "relay-mermaid-"));

function packed(version) {
  const options = { cwd: temporary, encoding: "utf8" };
  const archive = execFileSync("npm", ["pack", `mermaid@${version}`, "--silent"], options).trim();
  execFileSync("tar", ["-xzf", archive], options);
  return join(temporary, "package/dist/mermaid.min.js");
}

/** Draws the first diagram of an example in both themes. */
async function save(browser, { example, id, library }) {
  const markdown = await readFile(at(`../src/diagrams/${example}.md`), "utf8");
  const source = /```mermaid\n([\s\S]*?)```/.exec(markdown)?.[1];
  if (!source) throw new Error(`${example}.md has no Mermaid block.`);
  const page = await browser.newPage();
  await page.addScriptTag({ path: library }).catch((cause) => {
    throw new Error("Mermaid isn't installed. Run `npm run pilot:tools` in the repository root.", {
      cause,
    });
  });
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
    await writeFile(at(`../src/diagrams/${example}.mermaid${suffix}.svg`), `${svg}\n`);
  }
  await page.close();
}

const browser = await chromium.launch();
try {
  for (const example of ["checkout", "checkout-colors"])
    await save(browser, { example, id: "mermaid-checkout", library: pinned });
  await save(browser, { example: "payment", id: "mermaid-payment", library: packed("13.0.0") });
} finally {
  await browser.close();
  await rm(temporary, { recursive: true, force: true });
}
