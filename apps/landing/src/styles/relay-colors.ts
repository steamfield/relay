/**
 * Relay's own colors, read from the Tailwind stylesheet it generates, for places CSS can't reach. Runs only
 * at build time.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const stylesheet = readFileSync(
  createRequire(import.meta.url).resolve("@steamfield/relay/tailwind.css"),
  "utf8",
);

const DECLARATION = /--color-relay-([\w-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\);/g;

/** One color in both modes, as `#rrggbb`. */
export type ModeColors = { light: string; dark: string };

/** Every color in the stylesheet, by the name its utilities use, such as `store-ground`. */
export const relayColors: ReadonlyMap<string, ModeColors> = new Map(
  [...stylesheet.matchAll(DECLARATION)].map(([, name = "", light = "", dark = ""]) => [
    name,
    { light, dark },
  ]),
);

/**
 * Finds one of Relay's colors.
 * @throws {Error} When Relay has no color of that name.
 */
export function relayColor(name: string): ModeColors {
  const color = relayColors.get(name);
  if (!color) throw new Error(`Relay has no color called "${name}".`);
  return color;
}
