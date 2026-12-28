/** The themes a reader can pick on the landing page and in the themes guide. */
import type { ThemeName } from "@steamfield/relay/publish";

export type SiteTheme = {
  id: ThemeName;
  name: string;
  /** What it looks like, in one sentence. */
  about: string;
};

/** Every theme by its id, in the order they are shown. */
export const themes = {
  switchboard: {
    id: "switchboard",
    name: "Switchboard",
    about: "Relay’s own look, with thin outlines and flat color printed slightly beside them.",
  },
  press: {
    id: "press",
    name: "Press",
    about: "A graphic in a newspaper, with heavy lines, colors made of dots, and serif letters.",
  },
  blueprint: {
    id: "blueprint",
    name: "Blueprint",
    about: "An architect’s drawing, with thin double outlines on squared paper.",
  },
  transit: {
    id: "transit",
    name: "Transit",
    about: "A metro map, with thick links, round corners, and outlines in color.",
  },
  blocks: {
    id: "blocks",
    name: "Blocks",
    about: "Building blocks, with a darker side.",
  },
} as const satisfies { [Name in ThemeName]: SiteTheme & { id: Name } };

/**
 * Finds a theme by the value of its button.
 * @throws {Error} When no theme has that id.
 */
export function themeOf(id: string): SiteTheme {
  const theme = Object.values(themes).find((one) => one.id === id);
  if (!theme) throw new Error(`No theme is called "${id}".`);
  return theme;
}
