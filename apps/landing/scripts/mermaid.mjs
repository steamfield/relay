/**
 * Saves Mermaid's own drawing of the checkout example, for the sections that show it. Run it by hand
 * after changing the example: `npm run mermaid`. It uses the Mermaid version the pilot pins.
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const library = at("../../../pilot/tools/node_modules/mermaid/dist/mermaid.min.js");

const markdown = await readFile(at("../src/diagrams/checkout.md"), "utf8");
const source = /```mermaid\n([\s\S]*?)```/.exec(markdown)?.[1];
if (!source) throw new Error("checkout.md has no Mermaid block.");

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ path: library }).catch((cause) => {
    throw new Error("Mermaid isn't installed. Run `npm run pilot:tools` in the repository root.", {
      cause,
    });
  });
  const svg = await page.evaluate(async (text) => {
    const { mermaid } = globalThis;
    mermaid.initialize({ startOnLoad: false });
    return (await mermaid.render("mermaid-checkout", text)).svg;
  }, source);
  await writeFile(at("../src/diagrams/checkout.mermaid.svg"), `${svg}\n`);
} finally {
  await browser.close();
}
