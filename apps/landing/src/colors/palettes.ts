/** The ready palettes a reader can put on a diagram, on the landing page and in the colors guide. */
import type { PublishOptions } from "@steamfield/relay/publish";

/** Colors as Relay takes them in its `colors` option, without the named swatches. */
export type Colors = Pick<NonNullable<PublishOptions["colors"]>, "light" | "dark">;
export type Mode = "light" | "dark";
export type Role = keyof NonNullable<Colors["light"]>;

export type Palette = { id: string; name: string; colors: Colors };

/** The palette of the example docs site on the landing page. */
const blue = {
  light: {
    paper: "#e9f1fb",
    ink: "#14264d",
    line: "#5a6d94",
    action: "#a63c06",
    store: "#a9d68a",
    later: "#cbb8ff",
  },
  dark: {
    paper: "#101c3a",
    ink: "#e6eefc",
    line: "#8a9dc8",
    action: "#ffa873",
    store: "#3c6b2a",
    later: "#5c4a9c",
  },
} satisfies Colors;

const sand = {
  light: {
    paper: "#fbf3e4",
    ink: "#3a2a1c",
    line: "#8a6f55",
    action: "#0b5f73",
    store: "#f0c27a",
    later: "#b5cfa4",
  },
  dark: {
    paper: "#241b12",
    ink: "#f5ebdc",
    line: "#b39c82",
    action: "#7fd0df",
    store: "#80581f",
    later: "#4b6a3c",
  },
} satisfies Colors;

const plum = {
  light: {
    paper: "#f8eef6",
    ink: "#35203c",
    line: "#806488",
    action: "#8a2478",
    store: "#b9c4f7",
    later: "#ffc08f",
  },
  dark: {
    paper: "#23182a",
    ink: "#f4e8f7",
    line: "#a992b1",
    action: "#f59be2",
    store: "#4a549c",
    later: "#8f4a24",
  },
} satisfies Colors;

/** Every palette by its id. Relay's own sets nothing, so there is nothing to pass. */
export const palettes = {
  blue: { id: "blue", name: "Blue", colors: blue },
  sand: { id: "sand", name: "Sand", colors: sand },
  plum: { id: "plum", name: "Plum", colors: plum },
  relay: { id: "relay", name: "Relay’s", colors: {} },
} as const satisfies Record<string, Palette>;

/**
 * Finds a palette by the value of its button.
 * @throws {Error} When no palette has that id.
 */
export function paletteOf(id: string): Palette {
  const palette = Object.values(palettes).find((one) => one.id === id);
  if (!palette) throw new Error(`No palette is called "${id}".`);
  return palette;
}
