/** Publishes one file per theme so the page needs only its opening drawing and five legend samples. */
import { outDir } from "astro:config/server";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { prepareDocument, type ThemeName } from "@steamfield/relay/publish";
import { renderSvg } from "@steamfield/relay/render";
import { type Palette, palettes } from "../../colors/palettes";
import checkout from "../../diagrams/checkout-colors.md?raw";
import { compileError, paletteError, problemOf } from "../../diagrams/problem";
import { timesOf } from "../../diagrams/times";
import { type SiteTheme, themes } from "../../themes/themes";
import { siteStyle } from "./site-colors";

async function draw(theme: ThemeName, { id, colors }: Palette) {
  const label = `Checkout in ${theme} and ${id}`;
  const prepared = await prepareDocument(checkout, {
    instanceId: "hosts-docs",
    mode: "auto",
    strict: true,
    width: 832,
    theme,
    colors,
  });
  if (!prepared.ok) throw compileError(label, prepared.diagnostics.map(problemOf)[0]);
  const warning = prepared.value.diagnostics.find(
    ({ code }) => code === "W_CONTRAST" || code === "W_COLORS",
  );
  if (warning) throw paletteError(label, warning);
  const [root] = prepared.value.roots;
  if (!root) throw new Error(`${label} has no diagram.`);
  return root;
}

/** The worker mark in Checkout's key, without its caption. */
function worker(html: string) {
  const caption = html.indexOf(">background work</text>");
  const group = html.lastIndexOf("<g transform=", caption);
  if (group < 0) throw new Error("Checkout has no sample for background work.");
  return html.slice(html.indexOf(">", group) + 1, html.lastIndexOf("<text ", caption));
}

async function publishTheme({ id, name }: SiteTheme) {
  const own = await draw(id, palettes.relay);
  const scene = own.views[0]?.scene;
  if (!scene) throw new Error("Checkout has no opening view.");
  const dark = renderSvg(scene, { theme: id, mode: "dark", layout: "wide" });
  if (!dark.ok) throw compileError(name, dark.diagnostics.map(problemOf)[0]);
  const drawings: Record<string, { html: string; style: string }> = {};
  for (const palette of Object.values(palettes)) {
    const { html } = palette.id === "relay" ? own : await draw(id, palette);
    drawings[palette.id] = { html, style: siteStyle(html, own.html) };
  }
  const contents = JSON.stringify(drawings);
  const hash = createHash("sha256").update(contents).digest("hex").slice(0, 12);
  // Vite serves the project folder in development. A build can go to any folder.
  const folder = import.meta.env.DEV ? ".astro-cache" : "_astro";
  const path = import.meta.env.DEV ? folder : fileURLToPath(new URL(folder, outDir));
  const file = `checkout-${id}.${hash}.json`;
  await mkdir(path, { recursive: true });
  await writeFile(`${path}/${file}`, contents);
  const times = Object.fromEntries(own.views.map(({ scene }) => [scene.path, timesOf(scene)]));
  return {
    id,
    name,
    file: `/${folder}/${file}`,
    sample: { light: worker(own.html), dark: worker(dark.value) },
    blue: drawings.blue,
    times,
  };
}

/**
 * Builds the manual and the samples for its picker.
 * @throws {Error} When a drawing fails, loses its key or has colors that are hard to read.
 */
export async function manual() {
  const choices = await Promise.all(Object.values(themes).map(publishTheme));
  const [first] = choices;
  if (!first?.blue) throw new Error("The manual needs an opening drawing in Blue.");
  return { choices, diagram: { ...first.blue, times: first.times } };
}
