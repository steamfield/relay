import { readFile, writeFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { renderMermaidSVG } from "beautiful-mermaid";
const browser = await chromium.launch({ headless: true });
await mkdir("captures", { recursive: true });
try {
  for (const name of [
    "checkout",
    "rr",
    "foreman",
    "billing",
    "foreman-ordered",
  ]) {
    const source =
      name === "checkout"
        ? (await readFile("../../Product.md", "utf8"))
            .split("```mermaid\n")[1]
            .split("```")[0]
        : await readFile(`${name}.mmd`, "utf8");
    const page = await browser.newPage({
      viewport: { width: 1120, height: 900 },
      deviceScaleFactor: 2,
    });
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><style>body{margin:0;font-family:Arial} #graph{margin:0 auto} svg{max-width:100%;height:auto}</style><div id="graph"></div>',
    );
    await page.addScriptTag({
      path: "node_modules/mermaid/dist/mermaid.min.js",
    });
    const svg = await page.evaluate(async (src) => {
      mermaid.initialize({ startOnLoad: false });
      return (await mermaid.render("diagram", src)).svg;
    }, source);
    await writeFile(`captures/${name}.mermaid.svg`, svg);
    const variants = [["mermaid", svg]];
    if (name !== "foreman-ordered")
      variants.push(["beautiful", renderMermaidSVG(source)]);
    for (const [tool, content] of variants) {
      await writeFile(`captures/${name}.${tool}.svg`, content);
      for (const width of [1120, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.locator("#graph").evaluate(
          (el, x) => {
            el.style.width = `${x.width - 32}px`;
            el.innerHTML = x.content;
          },
          { width, content },
        );
        await page
          .locator("#graph")
          .screenshot({
            path: `captures/${name}.${tool}.${width}.png`,
            animations: "disabled",
          });
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
