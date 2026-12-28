/** The looks a diagram can be drawn in, as the command and the MCP server offer them. */

import type { ThemeName } from "@steamfield/relay/author";

const about: Record<ThemeName, string> = {
  switchboard: "thin outlines and flat color out of register",
  press: "a newspaper graphic with heavy lines and dots",
  blueprint: "a drafting sheet with fine lines on a grid",
  transit: "a metro map with thick links and colored outlines",
  blocks: "solid pieces with a colored side",
};

export const themeNames = Object.keys(about) as ThemeName[];
/** One sentence with what each theme looks like. */
export const themesInWords = `The look: ${Object.entries(about)
  .map(([name, look]) => `${name} is ${look}`)
  .join(", ")}`;
