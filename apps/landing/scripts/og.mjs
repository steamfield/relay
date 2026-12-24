/**
 * Makes `public/og.png`, the picture a post shows when it links to the site. Run it by hand after
 * changing the headline or how Relay draws: `npm run og`. It needs the library built.
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { compile, renderSvg } from "@steamfield/relay";
import { site } from "../src/site.ts";
import { relayColor } from "../src/styles/relay-colors.ts";

const SIZE = { width: 1200, height: 630 };
const TARGET = fileURLToPath(new URL("../public/og.png", import.meta.url));

/** The page's checkout cut down to the moment it waits, so its words are large in a small preview. */
const DIAGRAM = `flowchart LR
  payments[Payments] ==> bank[Bank]

  %%@relay 1
  %%@kind bank external
  %%@step timeout "The bank doesn’t answer, so the payment waits"
  %%@send payments -> bank "Charge" blocked
  %%@state payments waiting "Retry in 1 min"`;

/** Draws the diagram at its one step. */
async function drawing() {
  const diagram = await compile(DIAGRAM);
  const svg = diagram.ok
    ? renderSvg(diagram.value, { theme: "light", layout: "wide", step: "timeout" })
    : diagram;
  if (svg.ok) return svg.value;
  const { message, repair } = svg.diagnostics[0];
  throw new Error(`The card's diagram can't be drawn. ${message} ${repair}`);
}

async function fontAddress() {
  const file = createRequire(import.meta.url).resolve(
    "@fontsource-variable/commissioner/files/commissioner-latin-wght-normal.woff2",
  );
  return `data:font/woff2;base64,${await readFile(file, "base64")}`;
}

/** The card as a page: the name, the headline, and the drawing under them. */
async function cardPage() {
  const mark = await readFile(new URL("../public/favicon.svg", import.meta.url), "utf8");
  return `<!doctype html>
<style>
  @font-face { font-family: Commissioner; font-weight: 100 900; src: url(${await fontAddress()}); }
  body {
    box-sizing: border-box; height: 100vh; margin: 0;
    padding: 52px 64px; display: flex; flex-direction: column; justify-content: space-between;
    background: ${relayColor("paper").light}; color: ${relayColor("ink").light};
    font-family: Commissioner;
  }
  p { margin: 0; display: flex; align-items: center; gap: 16px; font-size: 40px; font-weight: 700; }
  p svg { width: 48px; }
  h1 { margin: 28px 0 0; font-size: 84px; font-weight: 800; line-height: 1.02; letter-spacing: -0.03em; }
  div svg { display: block; width: 100%; height: auto; }
</style>
<header><p>${mark}${site.name}</p><h1>${site.headline}</h1></header>
<div>${await drawing()}</div>`;
}

/** Leaves out the color key, which is too small to read here, and the room it took. */
function cropToParts(svg) {
  svg.querySelector("[data-legend]")?.remove();
  svg.querySelector(":scope > rect")?.remove();
  const { x, y, width, height } = svg.getBBox();
  svg.setAttribute("viewBox", `${x - 2} ${y - 2} ${width + 4} ${height + 4}`);
  // They would hold the drawing to its old proportions.
  svg.removeAttribute("width");
  svg.removeAttribute("height");
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: SIZE });
  await page.setContent(await cardPage());
  await page.locator("div svg").evaluate(cropToParts);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: TARGET });
} finally {
  await browser.close();
}
